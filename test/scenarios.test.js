import test from 'node:test';
import assert from 'node:assert/strict';
import { decide } from '../src/llm.js';
import { SCENARIOS, GOAL } from './scenarios.js';

// Offline: checks the scenario plumbing against the deterministic stub.
// Run scripts/try-llm.js with a real key to check the actual model.
process.env.LLM_PROVIDER = 'stub';

for (const s of SCENARIOS) {
  test(`scenario: ${s.name}`, async () => {
    const action = await decide({ goal: GOAL, history: [{ role: 'user', text: `Other side said: "${s.said}"` }] });
    assert.ok(s.ok(action), `unexpected action ${JSON.stringify(action)}`);
  });
}
