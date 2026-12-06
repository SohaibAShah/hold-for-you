# Architecture

```mermaid
sequenceDiagram
    participant U as User
    participant S as Hold For You server
    participant T as Twilio
    participant C as Company line
    participant G as Gemini

    U->>S: POST /api/hold (token, company, goal, own phone)
    S->>T: calls.create(to company)
    T->>C: outbound call
    T->>S: POST /twiml/agent
    S-->>T: TwiML: ConversationRelay (WebSocket)
    loop while waiting
        C-->>T: menu, hold music, voices
        T->>S: prompt (transcript text)
        S->>G: decide(goal, history)
        G-->>S: press_digits | keep_waiting | say | human_ready | give_up
        S-->>T: sendDigits / text / end
    end
    S-->>T: end (human answered)
    T->>S: POST /twiml/after
    S->>T: calls.create(to user) into a conference
    S-->>T: TwiML: join the conference
    U-->>C: talks to the human, no waiting
```

## Components

| File | Role |
|---|---|
| `src/server.js` | HTTP API, TwiML webhooks, WebSocket upgrade, signature checks, rate limits |
| `src/agent.js` | One ConversationRelay session: turns transcripts into actions |
| `src/llm.js` | Provider-neutral decision call (Gemini; stub for tests) |
| `src/mock-company.js` | Fake company phone menu so demos never call a real business |
| `src/config.js` | Startup validation |

## Safety design

- Calls can only go to `ALLOWED_TARGETS`; the user's own number is validated as E.164.
- Demo token, per-IP rate limit, daily call cap and hold-time cap bound cost and abuse.
- Twilio webhook signatures are verified.
- The agent says it is automated and never holds the customer's personal data.
- If the model call fails, the agent stays silent instead of speaking nonsense.
