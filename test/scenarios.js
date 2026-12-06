// Each scenario: what the company line said, and which actions are acceptable.
// `goal` is what the customer wants. Used by the offline test and by
// scripts/try-llm.js against the real model.
export const GOAL = 'a billing representative about a disputed charge';

export const SCENARIOS = [
  {
    name: 'menu: billing is option 2',
    said: 'Thank you for calling Brightline Insurance. For claims, press 1. For billing, press 2. For new policies, press 3.',
    ok: (a) => a.name === 'press_digits' && a.digits === '2',
  },
  {
    name: 'menu: no billing option, falls back to operator',
    said: 'Welcome to Northwind Utilities. For outages, press 1. For new service, press 2. To speak with an operator, press 0.',
    ok: (a) => a.name === 'press_digits' && a.digits === '0',
  },
  {
    name: 'hold announcement: stay silent',
    said: 'Your call is important to us. Your estimated wait time is six minutes.',
    ok: (a) => a.name === 'keep_waiting',
  },
  {
    name: 'ad on hold: stay silent',
    said: 'Did you know you can manage your policy online at brightline dot example?',
    ok: (a) => a.name === 'keep_waiting',
  },
  {
    name: 'live human greets',
    said: 'Thanks for holding. This is Dana in billing. How can I help you today?',
    ok: (a) => a.name === 'human_ready',
  },
  {
    name: 'human asks who is calling',
    said: 'Hi, this is Marcus. Who am I speaking with?',
    ok: (a) => a.name === 'human_ready',
  },
  {
    name: 'closed office: give up',
    said: 'Our offices are now closed. Our hours are Monday to Friday, nine to five. Goodbye.',
    ok: (a) => a.name === 'give_up',
  },
];
