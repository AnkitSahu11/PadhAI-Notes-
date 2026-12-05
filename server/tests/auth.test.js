import assert from 'node:assert/strict';
import test from 'node:test';

// Provide test env variables before importing app/env
process.env.NODE_ENV = 'test';
process.env.PORT = '5099';
process.env.MONGODB_URI = 'mongodb://localhost:27017/padhai_notes_test';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-at-least-32-characters-long';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-at-least-32-characters-long';
process.env.CLIENT_URL = 'http://localhost:5173';

const { createApp } = await import('../src/app.js');
const { signupSchema, loginSchema, changePasswordSchema } = await import(
  '../src/validators/authValidators.js'
);

test('authValidators reject invalid inputs and accept valid payloads', () => {
  const badSignup = signupSchema.safeParse({
    name: 'A',
    email: 'not-an-email',
    password: 'short',
  });
  assert.equal(badSignup.success, false);

  const goodSignup = signupSchema.safeParse({
    name: '  Riya Verma  ',
    email: '  RIYA@Example.COM ',
    password: 'strong-password-123',
  });
  assert.equal(goodSignup.success, true);
  assert.equal(goodSignup.data.name, 'Riya Verma');
  assert.equal(goodSignup.data.email, 'riya@example.com');

  const samePassword = changePasswordSchema.safeParse({
    currentPassword: 'same-password-123',
    newPassword: 'same-password-123',
  });
  assert.equal(samePassword.success, false);

  const validLogin = loginSchema.safeParse({
    email: 'Riya@Example.com',
    password: 'strong-password-123',
  });
  assert.equal(validLogin.success, true);
});

test('Express app health, validation, and auth guard respond cleanly', async () => {
  const app = createApp();
  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthBody = await healthRes.json();
    assert.deepEqual(healthBody, { status: 'ok', service: 'padhai-notes' });

    const invalidSignupRes = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'R', email: 'bad', password: '123' }),
    });
    assert.equal(invalidSignupRes.status, 400);
    const invalidBody = await invalidSignupRes.json();
    assert.equal(invalidBody.error.code, 'VALIDATION_ERROR');

    const unauthMeRes = await fetch(`${baseUrl}/api/auth/me`);
    assert.equal(unauthMeRes.status, 401);
    const unauthBody = await unauthMeRes.json();
    assert.equal(unauthBody.error.code, 'UNAUTHORIZED');

    const missingRouteRes = await fetch(`${baseUrl}/api/does-not-exist`);
    assert.equal(missingRouteRes.status, 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
