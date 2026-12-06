// Runs the scenario list against the configured model and prints the result.
//   node --env-file=.env scripts/try-llm.js
//   LLM_PROVIDER=stub node scripts/try-llm.js
import { decide } from '../src/llm.js';
import { SCENARIOS, GOAL } from '../test/scenarios.js';

let failed = 0;
for (const s of SCENARIOS) {
  const t0 = Date.now();
  const action = await decide({ goal: GOAL, history: [{ role: 'user', text: `Other side said: "${s.said}"` }] });
  const ms = Date.now() - t0;
  const pass = !action.error && s.ok(action);
  if (!pass) failed += 1;
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${String(ms).padStart(5)}ms  ${s.name}  ->  ${JSON.stringify(action)}`);
}
console.log(failed ? `\n${failed} scenario(s) failed` : '\nall scenarios passed');
process.exit(failed ? 1 : 0);
