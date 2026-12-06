# Hold For You

A phone agent that waits on hold so you don't have to. You give it a company line and a goal; it calls, navigates the menu, stays silent through hold music, and rings **you** only when a human answers, then bridges you in.

Built for the Twilio Voice AI Hackathon (Track 1) with Twilio ConversationRelay.

## How it works

1. `POST /api/hold` makes Twilio call the company line (allowlisted numbers only).
2. ConversationRelay streams what the company says to `src/agent.js` over a WebSocket as text.
3. The model (`src/llm.js`, Gemini by default) picks one action per utterance: press digits, keep waiting, answer a short question, or declare a human is ready.
4. On `human_ready`, Twilio calls you into a conference with the company leg.

## Run locally

```sh
npm install
cp .env.example .env   # fill in values
npm test               # offline; uses the stub model
npm start              # then expose :3000 with a tunnel and set PUBLIC_URL
```

Set the Twilio number's voice webhook for the **mock company line** to `POST {PUBLIC_URL}/mock/voice`. Demo calls go to that line, so no real business is ever called.

## Safety

- Targets must be on `ALLOWED_TARGETS`; a demo token and a daily call cap guard the API.
- Twilio webhook signatures are validated.
- The agent introduces itself as automated and never shares personal data.

## License

MIT
