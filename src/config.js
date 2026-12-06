// Fail fast with a readable list instead of a confusing 500 mid-call.
const E164 = /^\+[1-9]\d{7,14}$/;

export function configProblems(env = process.env) {
  const p = [];
  if (!/^https:\/\/[^/]+$/.test(env.PUBLIC_URL || '')) p.push('PUBLIC_URL must be an https origin with no path, e.g. https://app.example.com');
  if (!/^AC[0-9a-f]{32}$/i.test(env.TWILIO_ACCOUNT_SID || '')) p.push('TWILIO_ACCOUNT_SID looks wrong (should start with AC)');
  if (!(env.TWILIO_AUTH_TOKEN || '').trim()) p.push('TWILIO_AUTH_TOKEN is missing');
  if (!E164.test(env.TWILIO_NUMBER || '')) p.push('TWILIO_NUMBER must be E.164, e.g. +14155550123');
  if ((env.DEMO_TOKEN || '').length < 16 || env.DEMO_TOKEN === 'change-me') p.push('DEMO_TOKEN must be a random string of at least 16 characters');
  const targets = (env.ALLOWED_TARGETS || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!targets.length) p.push('ALLOWED_TARGETS must list at least one E.164 number');
  if (targets.some((t) => !E164.test(t))) p.push('ALLOWED_TARGETS contains a number that is not E.164');
  if ((env.LLM_PROVIDER || 'gemini') === 'gemini' && !(env.GEMINI_API_KEY || '').trim()) p.push('GEMINI_API_KEY is missing');
  if (env.VALIDATE_SIGNATURES === 'false') p.push('VALIDATE_SIGNATURES=false is for local tests only; remove it in production');
  return p;
}
