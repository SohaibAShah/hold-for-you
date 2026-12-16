// Provider-neutral decision function. The agent asks: "given what the other
// side just said, what should I do?" and gets back one action.
//
// Actions: { name: 'keep_waiting' } | { name: 'press_digits', digits }
//          | { name: 'say', text } | { name: 'human_ready', summary }
//          | { name: 'give_up', reason }

export const TOOLS = [
  {
    name: 'keep_waiting',
    description: 'Stay silent. Use for hold music, "please hold", recordings, or ads.',
    parameters: { type: 'OBJECT', properties: {} },
  },
  {
    name: 'press_digits',
    description: 'Press phone keys to navigate an automated menu. Digits only, e.g. "2" or "1#".',
    parameters: {
      type: 'OBJECT',
      properties: { digits: { type: 'STRING', description: 'Keys to press: 0-9, *, #' } },
      required: ['digits'],
    },
  },
  {
    name: 'say',
    description: 'Speak to the other side. Use only to answer an automated prompt or a short question from a person.',
    parameters: {
      type: 'OBJECT',
      properties: { text: { type: 'STRING', description: 'One or two short sentences.' } },
      required: ['text'],
    },
  },
  {
    name: 'human_ready',
    description: 'A live human has answered and is ready to talk. Call this to connect the customer.',
    parameters: {
      type: 'OBJECT',
      properties: { summary: { type: 'STRING', description: 'Who answered and what department, in one sentence.' } },
      required: ['summary'],
    },
  },
  {
    name: 'give_up',
    description: 'The call cannot succeed (closed, wrong number, dead end).',
    parameters: {
      type: 'OBJECT',
      properties: { reason: { type: 'STRING' } },
      required: ['reason'],
    },
  },
];

export function systemPrompt(goal) {
  return [
    'You are an automated assistant that placed a phone call on behalf of a customer, to wait on hold for them.',
    `The customer wants to reach: ${goal}`,
    '',
    'You hear the other side as text transcripts. Decide ONE action per transcript using the tools.',
    '- Automated menus: pick the option that best matches the customer goal and use press_digits. Prefer billing/account/agent options. Press a digit only when that exact option matches the goal. If the option heard is for something else (e.g. "new policies"), keep_waiting for the next option. Never press 0 unless the menu says 0 is for an operator or agent.',
    '- Hold music, "your call is important", wait-time announcements, ads: keep_waiting. Never speak into hold.',
    '- If asked to confirm you are a person or who you are: say you are an automated assistant calling for a customer who will join in a moment.',
    '- The moment a live person greets you (a name, "how can I help", "who am I speaking with"): call human_ready.',
    '- Never share personal data, account numbers, or the customer name. You do not have them.',
    '- Keep anything you say under 20 words.',
  ].join('\n');
}

// --- Gemini (free tier via Google AI Studio key) -----------------------------

async function decideGemini({ goal, history }) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('GEMINI_API_KEY is not set');
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const body = {
    systemInstruction: { parts: [{ text: systemPrompt(goal) }] },
    contents: history.map((h) => ({ role: h.role, parts: [{ text: h.text }] })),
    tools: [{ functionDeclarations: TOOLS }],
    toolConfig: { functionCallingConfig: { mode: 'ANY' } },
    generationConfig: { temperature: 0 },
  };
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  const parts = data.candidates?.[0]?.content?.parts ?? [];
  const call = parts.find((p) => p.functionCall)?.functionCall;
  if (!call) return { name: 'keep_waiting' };
  return { name: call.name, ...(call.args ?? {}) };
}

// --- Stub (no key; deterministic; used by tests and offline dev) --------------

function decideStub({ history }) {
  const last = (history.at(-1)?.text ?? '').toLowerCase();
  const press = last.match(/billing,? press (\d)/);
  if (press) return { name: 'press_digits', digits: press[1] };
  const operator = last.match(/(?:operator|representative|agent),? press (\d)/);
  if (operator) return { name: 'press_digits', digits: operator[1] };
  if (/(offices? (?:are|is) (?:now )?closed|outside (?:of )?(?:our )?business hours)/.test(last)) {
    return { name: 'give_up', reason: 'closed' };
  }
  if (/(this is \w+|how can i help|who am i speaking)/.test(last)) {
    return { name: 'human_ready', summary: 'A person answered.' };
  }
  return { name: 'keep_waiting' };
}

// Cheap rules that must not depend on the model: a clear human greeting or an
// incomplete menu fragment. Returns an action, or null to let the model decide.
const HUMAN = /(how (can|may) i (help|assist)|this is [a-z]+ (in|from|at|with)|who am i speaking|thanks for holding)/i;
export function guard(input) {
  const last = (input.history.at(-1)?.text ?? '').replace(/^Other side said: "/, '').replace(/"$/, '').trim();
  if (HUMAN.test(last) && !/press \d|please (hold|stay)|your call is important/i.test(last)) {
    return { name: 'human_ready', summary: 'A person answered.' };
  }
  // Menu options arrive in fragments ("For new policies, press 3."). Only a
  // complete "press N" line should lead to a keypress; anything else waits.
  if (!/press (\d|star|pound)|say (\w+)/i.test(last) && !/\?\s*$/.test(last) && last.split(/\s+/).length < 4) {
    return { name: 'keep_waiting' };
  }
  return null;
}

export async function decide(input) {
  const provider = process.env.LLM_PROVIDER || 'gemini';
  const guarded = guard(input);
  if (guarded) return guarded;
  try {
    if (provider === 'stub') return decideStub(input);
    return await decideGemini(input);
  } catch (err) {
    console.error('[llm] failed:', err.message);
    // Failing quietly is safer than speaking nonsense on a live call.
    return { name: 'keep_waiting', error: err.message };
  }
}
