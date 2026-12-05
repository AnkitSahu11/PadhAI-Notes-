import {
  ACCESS_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
} from '../middleware/auth.js';
import {
  ACCESS_COOKIE_MAX_AGE_MS,
  REFRESH_COOKIE_MAX_AGE_MS,
  changeUserPassword,
  deleteUserAccount,
  getCookieOptions,
  loginUser,
  revokeRefreshSession,
  rotateRefreshSession,
  signupUser,
} from '../services/authService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

function setAuthCookies(res, { accessToken, refreshToken }) {
  res.cookie(ACCESS_COOKIE_NAME, accessToken, getCookieOptions(ACCESS_COOKIE_MAX_AGE_MS, '/'));
  res.cookie(
    REFRESH_COOKIE_NAME,
    refreshToken,
    getCookieOptions(REFRESH_COOKIE_MAX_AGE_MS, '/api/auth')
  );
}

function clearAuthCookies(res) {
  res.clearCookie(ACCESS_COOKIE_NAME, getCookieOptions(0, '/'));
  res.clearCookie(REFRESH_COOKIE_NAME, getCookieOptions(0, '/api/auth'));
}

export const signup = asyncHandler(async (req, res) => {
  const result = await signupUser(req.body);
  setAuthCookies(res, result);
  res.status(201).json({ user: result.user });
});

export const login = asyncHandler(async (req, res) => {
  const result = await loginUser(req.body);
  setAuthCookies(res, result);
  res.status(200).json({ user: result.user });
});

export const refresh = asyncHandler(async (req, res) => {
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
  try {
    const result = await rotateRefreshSession(rawToken);
    setAuthCookies(res, result);
    res.status(200).json({ user: result.user });
  } catch (err) {
    clearAuthCookies(res);
    throw err;
  }
});

export const logout = asyncHandler(async (req, res) => {
  const rawToken = req.cookies?.[REFRESH_COOKIE_NAME];
  await revokeRefreshSession(rawToken);
  clearAuthCookies(res);
  res.status(200).json({ ok: true });
});

export const getMe = asyncHandler(async (req, res) => {
  res.status(200).json({ user: req.user.toSafeObject() });
});

export const updatePassword = asyncHandler(async (req, res) => {
  const tokens = await changeUserPassword(req.userId, req.body);
  setAuthCookies(res, tokens);
  res.status(200).json({ ok: true, message: 'Password updated.' });
});

export const deleteAccount = asyncHandler(async (req, res) => {
  await deleteUserAccount(req.userId, req.body);
  clearAuthCookies(res);
  res.status(200).json({ ok: true, message: 'Account and all associated data deleted.' });
});
