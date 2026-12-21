// These tests exercise validation, auth guards and error handling.
// None of them reach the database, so no MongoDB is needed.
process.env.NODE_ENV = 'test';
const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const config = require('../src/config');

describe('health and 404', () => {
  test('GET /api/health', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  test('unknown route returns JSON 404', async () => {
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body.error.message).toMatch(/Route not found/);
  });

  test('malformed JSON returns 400, not 500', async () => {
    const res = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{bad json');
    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe('Malformed JSON body');
  });
});

describe('auth guard', () => {
  test.each(['/api/decks', '/api/stats', '/api/review/queue'])('%s requires a token', async (path) => {
    const res = await request(app).get(path);
    expect(res.status).toBe(401);
  });

  test('garbage token is rejected', async () => {
    const res = await request(app).get('/api/decks').set('Authorization', 'Bearer not-a-jwt');
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe('Invalid or expired token');
  });

  test('token signed with the wrong secret is rejected', async () => {
    const forged = jwt.sign({ sub: '64b7f0c2a1b2c3d4e5f60718' }, 'some-other-secret');
    const res = await request(app).get('/api/decks').set('Authorization', `Bearer ${forged}`);
    expect(res.status).toBe(401);
  });

  test('expired token is rejected', async () => {
    const expired = jwt.sign({ sub: '64b7f0c2a1b2c3d4e5f60718' }, config.jwtSecret, { expiresIn: -10 });
    const res = await request(app).get('/api/decks').set('Authorization', `Bearer ${expired}`);
    expect(res.status).toBe(401);
  });
});

describe('register validation', () => {
  const valid = { name: 'Asha', email: 'asha@example.com', password: 'Passw0rd123' };
  const fieldsOf = (res) => res.body.error.details.map((d) => d.field);

  test('rejects empty body with field-level errors', async () => {
    const res = await request(app).post('/api/auth/register').send({});
    expect(res.status).toBe(400);
    expect(fieldsOf(res)).toEqual(expect.arrayContaining(['name', 'email', 'password']));
  });

  test.each([
    ['short password', { password: 'a1' }, 'password'],
    ['password without a number', { password: 'onlyletters' }, 'password'],
    ['password without a letter', { password: '12345678' }, 'password'],
    ['password over 72 bytes', { password: `${'é'.repeat(36)}a1` }, 'password'],
    ['bad email', { email: 'not-an-email' }, 'email'],
    ['blank name', { name: '   ' }, 'name'],
  ])('rejects %s', async (_label, override, field) => {
    const res = await request(app).post('/api/auth/register').send({ ...valid, ...override });
    expect(res.status).toBe(400);
    expect(fieldsOf(res)).toContain(field);
  });
});

describe('login validation', () => {
  test('requires email and password', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'x' });
    expect(res.status).toBe(400);
  });
});
