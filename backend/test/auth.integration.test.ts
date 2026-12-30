import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { after, before, beforeEach, test } from 'node:test';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';

const frontendUrl = 'http://localhost:4200';
process.env.NODE_ENV = 'test';
process.env.PORT = '3000';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/estatehub_auth_test';
process.env.MONGODB_TEST_URI =
  process.env.MONGODB_TEST_URI ?? 'mongodb://127.0.0.1:27017/estatehub_auth_test';
process.env.JWT_SECRET = 'test-only-jwt-secret-with-more-than-32-characters';
process.env.CSRF_SECRET = 'test-only-csrf-secret-with-more-than-32-characters';
process.env.FRONTEND_URL = frontendUrl;
process.env.SMTP_HOST = 'smtp.invalid.test';
process.env.SMTP_PORT = '587';
process.env.SMTP_SECURE = 'false';
process.env.SMTP_USER = 'test-user';
process.env.SMTP_PASSWORD = 'test-password';
process.env.EMAIL_FROM = 'EstateHub Test <test@example.invalid>';

const testMongoUri = process.env.MONGODB_TEST_URI;
if (!testMongoUri || !new URL(testMongoUri).pathname.endsWith('_test')) {
  throw new Error('MONGODB_TEST_URI must point to a database ending in _test.');
}

const [{ createApp }, { UserModel }, { AUTH_COOKIE_NAME }, { EmailDeliveryError }] =
  await Promise.all([
    import('../src/app.js'),
    import('../src/models/user.model.js'),
    import('../src/security/cookies.js'),
    import('../src/services/email.service.js'),
  ]);

const defaultRegistration = {
  name: 'Taylor Homeowner',
  email: 'taylor@example.com',
  phone: '9876543210',
  password: 'StrongPass9!',
  confirmPassword: 'StrongPass9!',
  acceptTerms: true,
};

let testApp = createApp();
let lastResetUrl: string | null = null;
let mailFailure = false;

function createTestApp() {
  return createApp({
    passwordResetMailer: async (_email, resetUrl) => {
      if (mailFailure) throw new EmailDeliveryError();
      lastResetUrl = resetUrl;
    },
  });
}

async function createClient() {
  const agent = request.agent(testApp);
  const csrfResponse = await agent
    .get('/api/auth/csrf')
    .set('Origin', frontendUrl)
    .expect(200);
  const csrfCookie = (csrfResponse.headers['set-cookie'] as string[]).find((cookie) =>
    cookie.startsWith('estatehub_csrf='),
  );
  assert.ok(csrfCookie, 'CSRF endpoint should issue a cookie.');
  const csrfToken = decodeURIComponent(csrfCookie.split(';', 1)[0].split('=').slice(1).join('='));
  return { agent, csrfToken };
}

function postWithCsrf(
  agent: ReturnType<typeof request.agent>,
  csrfToken: string,
  path: string,
  body?: unknown,
) {
  return agent
    .post(path)
    .set('Origin', frontendUrl)
    .set('X-CSRF-Token', csrfToken)
    .send(body ?? {});
}

async function register(client: Awaited<ReturnType<typeof createClient>>, data: unknown = defaultRegistration) {
  return postWithCsrf(client.agent, client.csrfToken, '/api/auth/register', data);
}

before(async () => {
  await mongoose.connect(testMongoUri, { serverSelectionTimeoutMS: 5000 });
  if (!mongoose.connection.name.endsWith('_test')) {
    await mongoose.disconnect();
    throw new Error('Refusing to run auth tests against a database without a _test suffix.');
  }
  await UserModel.syncIndexes();
});

beforeEach(async () => {
  await UserModel.deleteMany({});
  lastResetUrl = null;
  mailFailure = false;
  process.env.SMTP_HOST = 'smtp.invalid.test';
  testApp = createTestApp();
});

test('registers a user with a bcrypt hash and a forced user role', async () => {
  const client = await createClient();
  const response = await register(client);

  assert.equal(response.status, 201);
  assert.equal(response.body.user.email, defaultRegistration.email);
  assert.equal(response.body.user.role, 'buyer');
  assert.equal('password' in response.body.user, false);

  const user = await UserModel.findOne({ email: defaultRegistration.email }).select('+password');
  assert.ok(user);
  assert.notEqual(user.password, defaultRegistration.password);
  assert.equal(await bcrypt.compare(defaultRegistration.password, user.password), true);
  assert.equal(user.phone, '+919876543210');
});

test('rejects invalid registration data, duplicate email, and duplicate phone', async () => {
  const client = await createClient();
  const invalidCases: unknown[] = [
    { ...defaultRegistration, email: 'not-an-email' },
    { ...defaultRegistration, phone: '1234567890' },
    { ...defaultRegistration, password: 'weak', confirmPassword: 'weak' },
    { ...defaultRegistration, confirmPassword: 'DifferentPass9!' },
    { ...defaultRegistration, acceptTerms: false },
    { ...defaultRegistration, role: 'admin' },
  ];

  for (const invalidData of invalidCases) {
    const response = await register(client, invalidData);
    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, 'VALIDATION_ERROR');
  }

  assert.equal((await register(client)).status, 201);
  assert.equal(
    (await register(client, { ...defaultRegistration, phone: '9123456789' })).status,
    409,
  );
  assert.equal(
    (await register(client, { ...defaultRegistration, email: 'other@example.com' })).status,
    409,
  );
});

test('logs in, restores the session, and invalidates the HttpOnly cookie on logout', async () => {
  const client = await createClient();
  assert.equal((await register(client)).status, 201);

  const invalidLogin = await postWithCsrf(client.agent, client.csrfToken, '/api/auth/login', {
    email: defaultRegistration.email,
    password: 'WrongPass9!',
    rememberMe: false,
  });
  assert.equal(invalidLogin.status, 401);

  const login = await postWithCsrf(client.agent, client.csrfToken, '/api/auth/login', {
    email: defaultRegistration.email,
    password: defaultRegistration.password,
    rememberMe: false,
  });
  assert.equal(login.status, 200);
  const authCookie = (login.headers['set-cookie'] as string[]).find((cookie) =>
    cookie.startsWith(`${AUTH_COOKIE_NAME}=`),
  );
  assert.ok(authCookie);
  assert.match(authCookie, /HttpOnly/i);
  assert.match(authCookie, /SameSite=Lax/i);
  const rawAuthCookie = authCookie.split(';', 1)[0];

  const session = await client.agent.get('/api/auth/me').expect(200);
  assert.equal(session.body.user.email, defaultRegistration.email);
  assert.equal('password' in session.body.user, false);

  await postWithCsrf(client.agent, client.csrfToken, '/api/auth/logout').expect(200);
  await client.agent.get('/api/auth/me').expect(401);
  await request(testApp).get('/api/auth/me').set('Cookie', rawAuthCookie).expect(401);
});

test('rejects missing CSRF tokens, expired sessions, and non-admin access', async () => {
  const client = await createClient();
  const csrfFailure = await client.agent.post('/api/auth/register').send(defaultRegistration);
  assert.equal(csrfFailure.status, 403);

  assert.equal((await register(client)).status, 201);
  const user = await UserModel.findOne({ email: defaultRegistration.email }).select('+sessionVersion');
  assert.ok(user);
  const expiredToken = jwt.sign(
    { sub: user._id.toString(), ver: user.sessionVersion },
    process.env.JWT_SECRET!,
    { expiresIn: -1 },
  );
  const expiredSession = await request(testApp)
    .get('/api/auth/me')
    .set('Cookie', `${AUTH_COOKIE_NAME}=${expiredToken}`);
  assert.equal(expiredSession.status, 401);
  assert.equal(expiredSession.body.error.code, 'SESSION_EXPIRED');

  const login = await postWithCsrf(client.agent, client.csrfToken, '/api/auth/login', {
    email: defaultRegistration.email,
    password: defaultRegistration.password,
    rememberMe: false,
  });
  assert.equal(login.status, 200);
  const adminFailure = await client.agent.get('/api/admin/session');
  assert.equal(adminFailure.status, 403);
});

test('allows an admin role only when it is assigned in the database', async () => {
  const password = 'AdminPass9!';
  await UserModel.create({
    name: 'Test Admin',
    email: 'admin@example.com',
    phone: '+919123456789',
    password: await bcrypt.hash(password, 12),
    role: 'admin',
  });
  const client = await createClient();
  const login = await postWithCsrf(client.agent, client.csrfToken, '/api/auth/login', {
    email: 'admin@example.com',
    password,
    rememberMe: false,
  });
  assert.equal(login.status, 200);
  await client.agent.get('/api/admin/session').expect(200, { authorized: true });
});

test('issues hashed, expiring reset tokens and invalidates them after a password reset', async () => {
  const client = await createClient();
  assert.equal((await register(client)).status, 201);

  const forgotResponse = await postWithCsrf(
    client.agent,
    client.csrfToken,
    '/api/auth/forgot-password',
    { email: defaultRegistration.email },
  );
  assert.equal(forgotResponse.status, 200);
  assert.ok(lastResetUrl);
  assert.equal(JSON.stringify(forgotResponse.body).includes(new URL(lastResetUrl).searchParams.get('token')!), false);

  const resetToken = new URL(lastResetUrl).searchParams.get('token');
  assert.ok(resetToken);
  const user = await UserModel.findOne({ email: defaultRegistration.email }).select(
    '+passwordResetTokenHash +passwordResetExpires',
  );
  assert.ok(user);
  assert.equal(
    user.passwordResetTokenHash,
    createHash('sha256').update(resetToken).digest('hex'),
  );
  assert.notEqual(user.passwordResetTokenHash, resetToken);
  assert.ok(user.passwordResetExpires && user.passwordResetExpires > new Date());

  const newPassword = 'NewSecurePass8!';
  await postWithCsrf(client.agent, client.csrfToken, '/api/auth/reset-password', {
    token: resetToken,
    password: newPassword,
  }).expect(200);
  await postWithCsrf(client.agent, client.csrfToken, '/api/auth/reset-password', {
    token: resetToken,
    password: newPassword,
  }).expect(400);

  const oldPasswordLogin = await postWithCsrf(client.agent, client.csrfToken, '/api/auth/login', {
    email: defaultRegistration.email,
    password: defaultRegistration.password,
    rememberMe: false,
  });
  assert.equal(oldPasswordLogin.status, 401);
  const newPasswordLogin = await postWithCsrf(client.agent, client.csrfToken, '/api/auth/login', {
    email: defaultRegistration.email,
    password: newPassword,
    rememberMe: false,
  });
  assert.equal(newPasswordLogin.status, 200);
});

test('does not claim email delivery when SMTP is missing or fails', async () => {
  const client = await createClient();
  assert.equal((await register(client)).status, 201);

  process.env.SMTP_HOST = '';
  testApp = createApp();
  const unconfiguredClient = await createClient();
  const unconfigured = await postWithCsrf(
    unconfiguredClient.agent,
    unconfiguredClient.csrfToken,
    '/api/auth/forgot-password',
    { email: defaultRegistration.email },
  );
  assert.equal(unconfigured.status, 503);
  assert.equal(unconfigured.body.error.code, 'EMAIL_NOT_CONFIGURED');

  process.env.SMTP_HOST = 'smtp.invalid.test';
  mailFailure = true;
  testApp = createTestApp();
  const failingClient = await createClient();
  const deliveryFailure = await postWithCsrf(
    failingClient.agent,
    failingClient.csrfToken,
    '/api/auth/forgot-password',
    { email: defaultRegistration.email },
  );
  assert.equal(deliveryFailure.status, 503);
  assert.equal(deliveryFailure.body.error.code, 'EMAIL_DELIVERY_FAILED');
  const user = await UserModel.findOne({ email: defaultRegistration.email }).select(
    '+passwordResetTokenHash',
  );
  assert.equal(user?.passwordResetTokenHash, undefined);
});

test('rate limits repeated login attempts', async () => {
  const client = await createClient();
  let finalResponse;
  for (let attempt = 0; attempt < 6; attempt += 1) {
    finalResponse = await postWithCsrf(client.agent, client.csrfToken, '/api/auth/login', {
      email: 'missing@example.com',
      password: 'WrongPass9!',
      rememberMe: false,
    });
  }
  assert.equal(finalResponse?.status, 429);
});

after(async () => {
  await UserModel.deleteMany({});
  await mongoose.disconnect();
});
