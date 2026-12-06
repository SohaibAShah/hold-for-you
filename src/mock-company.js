import twilio from 'twilio';

// A fake company phone line for demos, so nobody real is ever called.
// Point a Twilio number's voice webhook at POST /mock/voice.
const { VoiceResponse } = twilio.twiml;

export function mockRoutes(app, publicUrl) {
  app.post('/mock/voice', (_req, res) => {
    const r = new VoiceResponse();
    const g = r.gather({ input: 'dtmf', numDigits: 1, action: `${publicUrl}/mock/menu`, timeout: 6 });
    g.say(
      'Thank you for calling Brightline Insurance. For claims, press 1. For billing, press 2. For new policies, press 3.',
    );
    r.redirect(`${publicUrl}/mock/voice`);
    res.type('text/xml').send(r.toString());
  });

  app.post('/mock/menu', (req, res) => {
    const r = new VoiceResponse();
    r.say('Thank you. Your estimated wait time is six minutes.');
    r.redirect(`${publicUrl}/mock/hold?n=0`);
    res.type('text/xml').send(r.toString());
  });

  app.post('/mock/hold', (req, res) => {
    const n = Number(req.query.n || 0);
    const holds = Number(process.env.MOCK_HOLD_ROUNDS || 3);
    const r = new VoiceResponse();
    if (n >= holds) {
      r.redirect(`${publicUrl}/mock/rep`);
    } else {
      r.pause({ length: 12 });
      r.say('Your call is important to us. Please continue to hold.');
      r.redirect(`${publicUrl}/mock/hold?n=${n + 1}`);
    }
    res.type('text/xml').send(r.toString());
  });

  app.post('/mock/rep', (_req, res) => {
    const r = new VoiceResponse();
    const rep = process.env.MOCK_REP_NUMBER;
    r.say('Thanks for holding. This is Dana in billing. How can I help you today?');
    if (rep) r.dial(rep);
    else r.pause({ length: 120 });
    res.type('text/xml').send(r.toString());
  });
}
