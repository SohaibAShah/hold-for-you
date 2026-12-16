# Demo video script (target 2:30, hard limit 3:00)

Rules this must satisfy: a live call happens within the first 10 to 15 seconds,
and the video shows the product working, not slides.

## Before recording

- Wake the server: open `https://hold-for-you.onrender.com/healthz` (should show `{"ok":true}`).
- Shorten the hold for the take: set `MOCK_HOLD_ROUNDS=1` on Render (about 25 s of hold instead of about 70 s), or cut the wait in editing and say so on screen.
- Open the page in Chrome, enter the access code, click "Answer in this browser instead", allow the microphone, and wait for the `client:web-...` value. Fill company line `+17812774801` and goal "a billing representative about a disputed charge". Do not click Start yet.
- Put a second window beside the page showing the live status log.
- Set a Twilio usage limit first. Record the screen plus your own microphone (OBS or the Windows Game Bar). Keep the tab volume up so the call audio is captured.

## Shot list

| Time | On screen | Say (voiceover, plain and short) |
|---|---|---|
| 0:00 | Page with fields filled. Click **Start waiting for me**. The log shows "dialing". | "I hate waiting on hold. So I built an AI that waits for me. Watch." |
| 0:08 | Log: connected, heard "Thank you for calling...", pressed 2. Play the call audio. | "It is calling a company line right now, listening to the menu, and pressing the right option for my goal: billing." |
| 0:25 | Log: heard "Your call is important to us", waiting, waiting. | "Now it is on hold. It stays silent. I am not listening, I am not waiting. I could be doing anything else." |
| 0:45 | Cut or speed up the hold (label it "hold shortened"). | "On a real call this is twenty minutes of music." |
| 1:00 | Log: heard "How can I help you today?", human, calling_you. Tab rings and answers. | "The moment a real person answers, it detects that and rings me." |
| 1:15 | Talk to Dana: "Hi, I was charged twice this month." Dana answers about the duplicate charge and refund. | "I only join now. The agent waited, I just talk." |
| 1:50 | End the call with "that's all". Show the recording line in the log. | "The call was recorded and the agent said it was automated at the start." |
| 2:00 | Architecture diagram from `docs/ARCHITECTURE.md` (or draw it on one slide). | "How it works: Twilio ConversationRelay turns the callee's speech into text. A Gemini model decides: press a digit, keep waiting, or say a line. On a human, Twilio bridges my browser into a conference with the company leg." |
| 2:20 | Safety slide or the README: allowlist, rate limit, daily cap, hold-time cap. | "It only calls approved numbers, and it has rate and spend limits." |
| 2:35 | Repo URL and the live demo URL. | "It is open source under MIT. Try it at the link below." |

## Notes

- Keep every spoken line short. Do not read the screen aloud.
- If Dana is slow to reply, wait; do not talk over her.
- The Twilio FAQ asks that you not let AI choose the project name. Replace "Hold For You" on screen if you rename it.
- Do not show the access code, the Twilio console, or `.env`. Blur or crop anything secret.
- After the take, check the length is under 3:00 and upload as YouTube unlisted or public.
