# Deploying Hold For You

The agent must answer a live phone call instantly, so the host has to be **always on** (no sleeping) and reachable over **https** until judging ends (Feb 16, 2027).

## 1. Settings

Copy `.env.example` to `.env` for local runs. On a host, set these as secrets (never commit them):

| Variable | Notes |
|---|---|
| `PUBLIC_URL` | Your https origin, no trailing slash. Twilio signatures are checked against it. |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_NUMBER` | From the Twilio Console; the number is E.164. |
| `DEMO_TOKEN` | 16+ random characters. Give it to judges in the Devpost testing notes. |
| `ALLOWED_TARGETS` | Only these numbers can ever be called as the "company". |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Model key from Google AI Studio. |
| `MAX_CALLS_PER_DAY`, `MAX_HOLD_MINUTES` | Cost and abuse caps. |

The server refuses to start in production if any are missing or malformed and prints each problem.

## 2. Host options

**Fly.io** (always on, `fly.toml` included): `fly launch --no-deploy --copy-config`, set secrets with `fly secrets set KEY=value ...`, then `fly deploy`. Requires a card on file.

**Render** (`render.yaml` included, defaults to the free plan):

1. Push the repo to GitHub (already done), then in Render choose New, Blueprint, and select the repo.
2. Fill in the secret variables when prompted: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_NUMBER`, `TWILIO_API_KEY`, `TWILIO_API_SECRET`, `DEMO_TOKEN`, `ALLOWED_TARGETS`, `GEMINI_API_KEY`. Set `PUBLIC_URL` to the service address Render shows, such as `https://hold-for-you.onrender.com`. If the name is taken, Render adds a suffix, so copy the real address.
3. After the first deploy, open `PUBLIC_URL/healthz`. It should return `{"ok":true,...}`. If you changed `PUBLIC_URL`, save and let it redeploy.
4. Point the mock company number's voice webhook (Twilio Console, Phone Numbers) at `POST {PUBLIC_URL}/mock/voice`.
5. **Keep it awake.** Free instances sleep after about 15 minutes, and a sleeping server cannot answer a live call. Create a free uptime monitor (for example UptimeRobot) that requests `{PUBLIC_URL}/healthz` every 5 minutes. Test it: wait 20 minutes, then start a call.
6. For the judging window, change `plan: free` to `plan: starter` in `render.yaml` if you want a service that never sleeps.

**Anywhere with Docker:** `docker build -t hold-for-you .` then run with the variables above and port 3000 published behind https.

## 3. Twilio wiring

1. Buy a number (Console, Phone Numbers).
2. Mock company line, demo only: point the number's voice webhook to `POST {PUBLIC_URL}/mock/voice`. Use a second number if you want the agent's caller ID to differ.
3. Add that number to `ALLOWED_TARGETS`.
4. Health check: `GET {PUBLIC_URL}/healthz` should return `{"ok":true}`.

## 4. Before submitting

- Run `npm test` and `npm run try` (real model scenarios).
- Make one full live call end to end.
- Confirm the repo is public with the MIT licence visible at the top of its page.
- Do not change the code, video or live app after Jan 25, 5pm PT.
- Set a Twilio usage limit and check the balance before recording.
