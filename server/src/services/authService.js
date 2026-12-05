import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { RefreshToken } from '../models/RefreshToken.js';
import { AppError } from '../utils/AppError.js';

const BCRYPT_ROUNDS = 12;
const ACCESS_TOKEN_EXPIRY = '15m';
const REFRESH_TOKEN_EXPIRY = '7d';
export const ACCESS_COOKIE_MAX_AGE_MS = 15 * 60 * 1000;
export const REFRESH_COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function signAccessToken(userId) {
  return jwt.sign({ sub: userId.toString(), type: 'access' }, env.JWT_ACCESS_SECRET, {
    expiresIn: ACCESS_TOKEN_EXPIRY,
  });
}

function signRefreshToken(userId, familyId) {
  return jwt.sign(
    {
      sub: userId.toString(),
      familyId,
      jti: crypto.randomUUID(),
      type: 'refresh',
    },
    env.JWT_REFRESH_SECRET,
    { expiresIn: REFRESH_TOKEN_EXPIRY }
  );
}

async function issueSessionTokens(userId, familyId = crypto.randomUUID()) {
  const accessToken = signAccessToken(userId);
  const refreshToken = signRefreshToken(userId, familyId);
  const tokenHash = hashToken(refreshToken);

  await RefreshToken.create({
    userId,
    tokenHash,
    familyId,
    expiresAt: new Date(Date.now() + REFRESH_COOKIE_MAX_AGE_MS),
  });

  return { accessToken, refreshToken, tokenHash };
}

export function getCookieOptions(maxAge, path = '/') {
  const isProd = env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    maxAge,
    path,
  };
}

export async function signupUser({ name, email, password }) {
  const existing = await User.findOne({ email });
  if (existing) {
    throw new AppError('An account with this email already exists.', 409, 'EMAIL_IN_USE');
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const user = await User.create({ name, email, passwordHash });
  const tokens = await issueSessionTokens(user._id);

  return {
    user: user.toSafeObject(),
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
  };
}

export async function loginUser({ email, password }) {
  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user) {
    throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  const isMatch = await bcrypt.compare(password, user.passwordHash);
  if (!isMatch) {
    throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  const tokens = await issueSessionTokens(user._id);

  return {
    user: user.toSafeObject(),
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
  };
}

export async function rotateRefreshSession(rawRefreshToken) {
  if (!rawRefreshToken) {
    throw new AppError('Refresh token missing.', 401, 'NO_REFRESH_TOKEN');
  }

  let payload;
  try {
    payload = jwt.verify(rawRefreshToken, env.JWT_REFRESH_SECRET);
  } catch {
    throw new AppError('Session expired. Please sign in again.', 401, 'INVALID_REFRESH_TOKEN');
  }

  if (payload.type !== 'refresh' || !payload.sub || !payload.familyId) {
    throw new AppError('Invalid refresh token.', 401, 'INVALID_REFRESH_TOKEN');
  }

  const tokenHash = hashToken(rawRefreshToken);
  const stored = await RefreshToken.findOne({ tokenHash });

  if (!stored) {
    throw new AppError('Session no longer valid. Please sign in again.', 401, 'INVALID_REFRESH_TOKEN');
  }

  // Reuse detection: if an already-rotated token is presented again, revoke its entire family
  if (stored.revokedAt) {
    await RefreshToken.updateMany(
      { familyId: stored.familyId, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
    throw new AppError(
      'Session invalidated for security. Please sign in again.',
      401,
      'TOKEN_REUSE_DETECTED'
    );
  }

  if (stored.expiresAt <= new Date()) {
    throw new AppError('Session expired. Please sign in again.', 401, 'REFRESH_EXPIRED');
  }

  const user = await User.findById(stored.userId);
  if (!user) {
    throw new AppError('Account not found.', 401, 'UNAUTHORIZED');
  }

  const nextTokens = await issueSessionTokens(user._id, stored.familyId);
  stored.revokedAt = new Date();
  stored.replacedByHash = nextTokens.tokenHash;
  await stored.save();

  return {
    user: user.toSafeObject(),
    accessToken: nextTokens.accessToken,
    refreshToken: nextTokens.refreshToken,
  };
}

export async function revokeRefreshSession(rawRefreshToken) {
  if (!rawRefreshToken) return;
  const tokenHash = hashToken(rawRefreshToken);
  await RefreshToken.updateOne(
    { tokenHash, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );
}

export async function changeUserPassword(userId, { currentPassword, newPassword }) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) {
    throw new AppError('Account not found.', 404, 'USER_NOT_FOUND');
  }

  const isMatch = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!isMatch) {
    throw new AppError('Current password is incorrect.', 400, 'WRONG_PASSWORD');
  }

  user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  await user.save();

  // Revoke all previous refresh tokens and issue a fresh pair for the active session
  await RefreshToken.updateMany(
    { userId: user._id, revokedAt: null },
    { $set: { revokedAt: new Date() } }
  );

  const tokens = await issueSessionTokens(user._id);
  return {
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
  };
}

export async function deleteUserAccount(userId, { password }) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) {
    throw new AppError('Account not found.', 404, 'USER_NOT_FOUND');
  }

  const isMatch = await bcrypt.compare(password, user.passwordHash);
  if (!isMatch) {
    throw new AppError('Password is incorrect.', 400, 'WRONG_PASSWORD');
  }

  // Delete all user-owned resources across registered models
  const ownedModels = ['RefreshToken', 'Message', 'Conversation', 'Chunk', 'Document'];
  for (const modelName of ownedModels) {
    if (mongoose.models[modelName]) {
      await mongoose.models[modelName].deleteMany({ userId: user._id });
    }
  }

  await User.deleteOne({ _id: user._id });
}
