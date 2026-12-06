import { decide } from './llm.js';

// Handles one ConversationRelay WebSocket. Twilio sends what the OTHER side
// of the call says as text "prompt" messages; we answer with text, DTMF
// digits, or an "end" message that hands the call back to Twilio.
export function handleRelay(ws, session, { onUpdate = () => {} } = {}) {
  const history = [];
  let busy = false;
  let queued = null;
  const maxMs = Number(process.env.MAX_HOLD_MINUTES || 20) * 60_000;

  const send = (msg) => ws.readyState === ws.OPEN && ws.send(JSON.stringify(msg));
  const log = (kind, detail) => {
    session.events.push({ t: Date.now(), kind, detail });
    onUpdate(session);
  };
  const finish = (status, handoffData) => {
    if (session.done) return;
    session.done = true;
    session.status = status;
    log(status, handoffData ?? '');
    send({ type: 'end', handoffData: JSON.stringify({ status, ...handoffData }) });
  };

  const timer = setTimeout(() => finish('timeout', { reason: 'hold limit reached' }), maxMs);
  ws.on('close', () => clearTimeout(timer));

  async function handlePrompt(text) {
    if (session.done) return;
    history.push({ role: 'user', text: `Other side said: "${text}"` });
    log('heard', text);
    const action = await decide({ goal: session.goal, history });
    history.push({ role: 'model', text: `[action] ${JSON.stringify(action)}` });

    switch (action.name) {
      case 'press_digits': {
        const digits = String(action.digits || '').replace(/[^0-9*#]/g, '').slice(0, 6);
        if (!digits) break;
        log('pressed', digits);
        send({ type: 'sendDigits', digits });
        break;
      }
      case 'say': {
        const say = String(action.text || '').slice(0, 200);
        if (!say) break;
        log('said', say);
        send({ type: 'text', token: say, last: true });
        break;
      }
      case 'human_ready':
        session.summary = action.summary;
        send({ type: 'text', token: 'One moment, connecting the customer now.', last: true });
        log('human', action.summary);
        // Give the TTS a moment to speak before the call leaves this agent.
        setTimeout(() => finish('human', { summary: action.summary }), 2500);
        break;
      case 'give_up':
        finish('gave_up', { reason: action.reason });
        break;
      default:
        log('waiting', '');
    }
  }

  // Process one prompt at a time; keep only the newest one while busy.
  async function pump(text) {
    if (busy) {
      queued = text;
      return;
    }
    busy = true;
    try {
      await handlePrompt(text);
      while (queued) {
        const next = queued;
        queued = null;
        await handlePrompt(next);
      }
    } finally {
      busy = false;
    }
  }

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }
    switch (msg.type) {
      case 'setup':
        session.callSid = msg.callSid;
        session.status = 'on_call';
        log('connected', msg.callSid ?? '');
        break;
      case 'prompt':
        if (msg.last !== false && msg.voicePrompt) pump(msg.voicePrompt);
        break;
      case 'error':
        log('relay_error', msg.description ?? '');
        break;
      default:
        break; // interrupt, dtmf: nothing to do while we mostly listen
    }
  });
}
