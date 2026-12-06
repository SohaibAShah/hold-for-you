import test from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { createApp } from '../src/server.js';

process.env.LLM_PROVIDER = 'stub';

function boot() {
  const { server, sessions } = createApp({ PUBLIC_URL: 'http://localhost', DEMO_TOKEN: 'secret', ALLOWED_TARGETS: '+15550000001' });
  return new Promise((resolve) => server.listen(0, () => resolve({ server, sessions, port: server.address().port })));
}

test('agent presses the billing digit, stays silent on hold, then hands off when a human speaks', async () => {
  const { server, sessions, port } = await boot();
  sessions.set('t1', { id: 't1', goal: 'billing', events: [], done: false });
  const ws = new WebSocket(`ws://localhost:${port}/relay?s=t1`);
  const out = [];
  ws.on('message', (m) => out.push(JSON.parse(m.toString())));
  await new Promise((r) => ws.on('open', r));

  const say = async (voicePrompt) => {
    ws.send(JSON.stringify({ type: 'prompt', voicePrompt, last: true }));
    await new Promise((r) => setTimeout(r, 150));
  };
  ws.send(JSON.stringify({ type: 'setup', callSid: 'CA123' }));
  await say('For claims, press 1. For billing, press 2.');
  await say('Your call is important to us. Please continue to hold.');
  await say('Thanks for holding. This is Dana in billing.');
  await new Promise((r) => setTimeout(r, 2800));

  assert.deepEqual(out.find((m) => m.type === 'sendDigits'), { type: 'sendDigits', digits: '2' });
  assert.equal(out.filter((m) => m.type === 'sendDigits').length, 1, 'no digits pressed during hold');
  const end = out.find((m) => m.type === 'end');
  assert.ok(end, 'agent ended the relay');
  assert.equal(JSON.parse(end.handoffData).status, 'human');
  assert.equal(sessions.get('t1').status, 'human');

  ws.close();
  server.closeAllConnections();
  server.close();
});

test('API rejects bad token and non-allowlisted targets', async () => {
  const { server, port } = await boot();
  const post = (body) =>
    fetch(`http://localhost:${port}/api/hold`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    });
  assert.equal((await post({ token: 'nope', target: '+15550000001', userPhone: '+15551234567' })).status, 401);
  assert.equal((await post({ token: 'secret', target: '+19998887777', userPhone: '+15551234567' })).status, 400);
  server.closeAllConnections();
  server.close();
});
