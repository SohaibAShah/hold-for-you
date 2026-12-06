import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/server.js';
import { configProblems } from '../src/config.js';

const good = {
  PUBLIC_URL: 'https://app.example.com',
  TWILIO_ACCOUNT_SID: 'AC' + 'a'.repeat(32),
  TWILIO_AUTH_TOKEN: 'x'.repeat(32),
  TWILIO_NUMBER: '+14155550123',
  DEMO_TOKEN: 'a-long-random-token-1234',
  ALLOWED_TARGETS: '+14155550199',
  GEMINI_API_KEY: 'k',
};

test('a complete config has no problems', () => {
  assert.deepEqual(configProblems(good), []);
});

test('config check names each problem', () => {
  const p = configProblems({ ...good, PUBLIC_URL: 'http://x', DEMO_TOKEN: 'change-me', ALLOWED_TARGETS: '', GEMINI_API_KEY: '' });
  assert.equal(p.length, 4);
  assert.ok(p.some((m) => m.includes('PUBLIC_URL')));
  assert.ok(p.some((m) => m.includes('DEMO_TOKEN')));
});

test('healthz responds and rate limit stops the sixth request', async () => {
  const { server } = createApp({ PUBLIC_URL: 'http://localhost', DEMO_TOKEN: 'secret', ALLOWED_TARGETS: '+15550000001' });
  await new Promise((r) => server.listen(0, r));
  const base = `http://localhost:${server.address().port}`;
  assert.equal((await fetch(`${base}/healthz`)).status, 200);
  const statuses = [];
  for (let i = 0; i < 6; i++) {
    const res = await fetch(`${base}/api/hold`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token: 'bad', target: '+15550000001', userPhone: '+15551234567' }),
    });
    statuses.push(res.status);
  }
  assert.deepEqual(statuses, [401, 401, 401, 401, 401, 429]);
  server.closeAllConnections();
  server.close();
});
