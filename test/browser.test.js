import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/server.js';

const base = {
  PUBLIC_URL: 'http://localhost', DEMO_TOKEN: 'secret-token-1234567', ALLOWED_TARGETS: '+15550000001',
  TWILIO_ACCOUNT_SID: 'AC' + 'a'.repeat(32),
};
const post = (url, body) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

async function withServer(env, fn) {
  const { server } = createApp(env);
  await new Promise((r) => server.listen(0, r));
  try { await fn(`http://localhost:${server.address().port}`); }
  finally { server.closeAllConnections(); server.close(); }
}

test('voice token needs the access code and server keys', async () => {
  await withServer(base, async (url) => {
    assert.equal((await post(`${url}/api/voice-token`, { token: 'nope' })).status, 401);
    assert.equal((await post(`${url}/api/voice-token`, { token: base.DEMO_TOKEN })).status, 503);
  });
});

test('voice token is a JWT for a browser client identity', async () => {
  const env = { ...base, TWILIO_API_KEY: 'SK' + 'b'.repeat(32), TWILIO_API_SECRET: 's'.repeat(32) };
  await withServer(env, async (url) => {
    const res = await post(`${url}/api/voice-token`, { token: env.DEMO_TOKEN });
    assert.equal(res.status, 200);
    const j = await res.json();
    assert.match(j.identity, /^client:web-[0-9a-f]{12}$/);
    assert.equal(j.token.split('.').length, 3);
  });
});

test('hold rejects a malformed browser id', async () => {
  await withServer(base, async (url) => {
    const res = await post(`${url}/api/hold`, { token: base.DEMO_TOKEN, target: '+15550000001', userPhone: 'client:bad id!' });
    assert.equal(res.status, 400);
  });
});

test('mock rep listens and answers a billing question', async () => {
  await withServer(base, async (url) => {
    const first = await (await post(`${url}/mock/rep`, {})).text();
    assert.match(first, /<Gather/);
    const form = (SpeechResult) => fetch(`${url}/mock/rep/reply`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ SpeechResult }) });
    assert.match(await (await form('I was charged twice on my bill')).text(), /duplicate charge/);
    assert.match(await (await form('no thank you, that is all')).text(), /Hangup/);
    assert.doesNotMatch(await (await form('One moment, connecting the customer now.')).text(), /Sorry/);
  });
});
