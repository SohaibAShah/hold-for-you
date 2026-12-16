import http from 'node:http';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import twilio from 'twilio';
import { WebSocketServer } from 'ws';
import { handleRelay } from './agent.js';
import { mockRoutes } from './mock-company.js';
import { configProblems } from './config.js';

const { VoiceResponse } = twilio.twiml;
const E164 = /^\+[1-9]\d{7,14}$/;
// A browser tab registered with the Twilio Voice SDK can take the call instead of a phone.
const BROWSER = /^client:[A-Za-z0-9_-]{1,40}$/;
const here = path.dirname(fileURLToPath(import.meta.url));

export function createApp(env = process.env) {
  const publicUrl = (env.PUBLIC_URL || '').replace(/\/$/, '');
  const allowed = new Set((env.ALLOWED_TARGETS || '').split(',').map((s) => s.trim()).filter(Boolean));
  const maxPerDay = Number(env.MAX_CALLS_PER_DAY || 20);
  const sessions = new Map();
  let day = new Date().toDateString();
  let count = 0;

  const client = () => twilio(env.TWILIO_ACCOUNT_SID, env.TWILIO_AUTH_TOKEN);
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' });
    next();
  });
  app.get('/healthz', (_req, res) => res.json({ ok: true, sessions: sessions.size }));
  app.use(express.urlencoded({ extended: false, limit: '20kb' }));
  app.use(express.json({ limit: '20kb' }));
  app.use(express.static(path.join(here, '..', 'public')));

  // Reject webhook calls that did not come from Twilio.
  const fromTwilio = (req, res, next) => {
    if (env.VALIDATE_SIGNATURES === 'false' || !env.TWILIO_AUTH_TOKEN) return next();
    const sig = req.get('X-Twilio-Signature') || '';
    const ok = twilio.validateRequest(env.TWILIO_AUTH_TOKEN, sig, publicUrl + req.originalUrl, req.body || {});
    return ok ? next() : res.status(403).send('bad signature');
  };
  app.use(['/twiml', '/mock'], fromTwilio);

  const tokenOk = (given) => {
    const a = Buffer.from(String(given || ''));
    const b = Buffer.from(String(env.DEMO_TOKEN || ''));
    return b.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
  };

  // At most 5 start requests per IP per 10 minutes.
  const hits = new Map();
  const rateOk = (ip) => {
    const now = Date.now();
    const recent = (hits.get(ip) || []).filter((t) => now - t < 600_000);
    if (recent.length >= 5) { hits.set(ip, recent); return false; }
    recent.push(now);
    hits.set(ip, recent);
    return true;
  };

  // Start a hold job: Twilio calls the company, the agent waits on hold.
  app.post('/api/hold', async (req, res) => {
    const { token, target, goal, userPhone } = req.body || {};
    if (!rateOk(req.ip)) return res.status(429).json({ error: 'too many requests, try again later' });
    if (!tokenOk(token)) return res.status(401).json({ error: 'bad token' });
    if (!allowed.has(target)) return res.status(400).json({ error: 'target not on the allowlist' });
    if (!E164.test(userPhone || '') && !BROWSER.test(userPhone || '')) {
      return res.status(400).json({ error: 'userPhone must be E.164, e.g. +14155550123, or a browser client id' });
    }
    const today = new Date().toDateString();
    if (today !== day) { day = today; count = 0; }
    if (count >= maxPerDay) return res.status(429).json({ error: 'daily call limit reached' });
    count += 1;

    const id = crypto.randomUUID();
    const session = {
      id, target, userPhone, goal: String(goal || 'a human customer service representative').slice(0, 200),
      status: 'dialing', events: [], done: false, createdAt: Date.now(),
    };
    sessions.set(id, session);
    try {
      await client().calls.create({
        to: target,
        from: env.TWILIO_NUMBER,
        url: `${publicUrl}/twiml/agent?s=${id}`,
        timeout: 45,
      });
      res.json({ id });
    } catch (err) {
      session.status = 'failed';
      res.status(502).json({ error: err.message });
    }
  });

  // Short-lived token that lets one browser tab receive the bridged call.
  app.post('/api/voice-token', (req, res) => {
    if (!rateOk(req.ip)) return res.status(429).json({ error: 'too many requests, try again later' });
    if (!tokenOk(req.body?.token)) return res.status(401).json({ error: 'bad token' });
    if (!env.TWILIO_API_KEY || !env.TWILIO_API_SECRET) {
      return res.status(503).json({ error: 'browser calling is not configured on this server' });
    }
    const identity = `web-${crypto.randomBytes(6).toString('hex')}`;
    const at = new twilio.jwt.AccessToken(env.TWILIO_ACCOUNT_SID, env.TWILIO_API_KEY, env.TWILIO_API_SECRET, { identity, ttl: 3600 });
    at.addGrant(new twilio.jwt.AccessToken.VoiceGrant({ incomingAllow: true }));
    res.json({ identity: `client:${identity}`, token: at.toJwt() });
  });
  app.get('/vendor/twilio-voice.js', (_req, res) => {
    res.sendFile(path.join(here, '..', 'node_modules', '@twilio', 'voice-sdk', 'dist', 'twilio.min.js'));
  });

  app.get('/api/session/:id', (req, res) => {
    const s = sessions.get(req.params.id);
    if (!s) return res.status(404).json({ error: 'not found' });
    res.json({ status: s.status, summary: s.summary, goal: s.goal, events: s.events.slice(-50) });
  });

  // TwiML: hand the call's audio to ConversationRelay (speech-to-text + TTS).
  app.post('/twiml/agent', (req, res) => {
    const id = String(req.query.s || '');
    const r = new VoiceResponse();
    if (!sessions.has(id)) {
      r.hangup();
    } else {
      const wss = publicUrl.replace(/^http/, 'ws');
      r.connect({ action: `${publicUrl}/twiml/after?s=${id}` }).conversationRelay({
        url: `${wss}/relay?s=${id}`,
        dtmfDetection: true,
        interruptible: false,
        language: 'en-US',
      });
    }
    res.type('text/xml').send(r.toString());
  });

  // Runs when the agent ends the relay. If a human answered, bridge the customer in.
  app.post('/twiml/after', async (req, res) => {
    const s = sessions.get(String(req.query.s || ''));
    const r = new VoiceResponse();
    let data = {};
    try { data = JSON.parse(req.body?.HandoffData || '{}'); } catch { /* ignore */ }
    if (s && data.status === 'human') {
      const room = `hold-${s.id}`;
      const record = env.RECORD_CALLS === 'true';
      try {
        await client().calls.create({
          to: s.userPhone,
          from: env.TWILIO_NUMBER,
          twiml: `<Response><Say>A person just picked up.${record ? ' This call is being recorded.' : ''} Connecting you now.</Say><Dial><Conference endConferenceOnExit="true">${room}</Conference></Dial></Response>`,
          timeout: 60,
        });
        s.status = 'calling_you';
        if (record) r.say('This call is being recorded.');
        r.dial().conference({
          endConferenceOnExit: true,
          ...(record && {
            record: 'record-from-start',
            recordingStatusCallback: `${publicUrl}/twiml/recording?s=${s.id}`,
            recordingStatusCallbackEvent: 'completed',
          }),
        }, room);
      } catch (err) {
        s.status = 'failed';
        r.say('Sorry, I could not reach the customer.');
        r.hangup();
      }
    } else {
      r.hangup();
    }
    res.type('text/xml').send(r.toString());
  });

  // Twilio reports the finished conference recording here (only when RECORD_CALLS=true).
  app.post('/twiml/recording', (req, res) => {
    const s = sessions.get(String(req.query.s || ''));
    if (s && req.body?.RecordingUrl) {
      s.events.push({ t: Date.now(), kind: 'recording', detail: `${req.body.RecordingUrl}.mp3 (${req.body.RecordingDuration || '?'}s)` });
    }
    res.sendStatus(204);
  });

  mockRoutes(app, publicUrl);

  // Drop old sessions after 6 hours so memory stays bounded.
  const sweep = setInterval(() => {
    for (const [id, s] of sessions) if (Date.now() - s.createdAt > 6 * 3600_000) sessions.delete(id);
  }, 600_000);
  sweep.unref();

  const server = http.createServer(app);
  server.on('close', () => clearInterval(sweep));
  const wss = new WebSocketServer({ noServer: true });
  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url, 'http://x');
    const s = sessions.get(url.searchParams.get('s') || '');
    if (url.pathname !== '/relay' || !s) return socket.destroy();
    wss.handleUpgrade(req, socket, head, (ws) => handleRelay(ws, s));
  });
  return { app, server, sessions };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const problems = configProblems();
  if (problems.length) {
    console.error('Configuration problems:\n - ' + problems.join('\n - '));
    process.exit(1);
  }
  const { server } = createApp();
  const port = Number(process.env.PORT || 3000);
  server.listen(port, '0.0.0.0', () => console.log(`hold-for-you listening on :${port}`));
  const stop = () => {
    console.log('shutting down');
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 10_000).unref();
  };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}
