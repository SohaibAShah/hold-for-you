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

  const listen = (r, prompt) => {
    const g = r.gather({ input: 'speech', action: `${publicUrl}/mock/rep/reply`, method: 'POST', speechTimeout: 'auto', timeout: 8, language: 'en-US' });
    if (prompt) g.say(prompt);
    r.redirect(`${publicUrl}/mock/rep/reply`);
  };

  app.post('/mock/rep', (_req, res) => {
    const r = new VoiceResponse();
    const rep = process.env.MOCK_REP_NUMBER;
    if (rep) {
      r.say('Thanks for holding. This is Dana in billing. How can I help you today?');
      r.dial(rep);
    } else {
      listen(r, 'Thanks for holding. This is Dana in billing. How can I help you today?');
    }
    res.type('text/xml').send(r.toString());
  });

  // Dana answers a few topics so the demo feels like a real conversation.
  app.post('/mock/rep/reply', (req, res) => {
    const said = String(req.body?.SpeechResult || '').toLowerCase();
    const r = new VoiceResponse();
    if (/connecting the customer|one moment/.test(said) || !said) {
      listen(r);                       // the agent's own hand-off line, or silence: keep listening
    } else if (/bye|that's all|nothing else|no thank|thanks, that/.test(said)) {
      r.say('Thank you for calling Brightline Insurance. Have a great day.');
      r.hangup();
    } else if (/charge|bill|dispute|statement|refund|payment|double|twice/.test(said)) {
      listen(r, 'I can see a duplicate charge of forty nine dollars on your last statement. I have refunded it, and you will see it in three to five business days. Is there anything else I can help with?');
    } else if (/name|account|policy|number/.test(said)) {
      listen(r, 'I have your account pulled up already. What would you like to know about it?');
    } else {
      listen(r, 'Sorry, could you say that again?');
    }
    res.type('text/xml').send(r.toString());
  });
}
