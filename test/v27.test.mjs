// aARgon3 2.7: Synthara v28 Jubilance on the free Nexus key. Staff in the terminal, customers on the store.
import test from 'node:test';
import assert from 'node:assert';
import { handler as checkout } from '../supabase/functions/checkout/handler.mjs';
import { handler as staff } from '../supabase/functions/staff/handler.mjs';
import { syntharaScrub, syntharaSettings, syntharaCatalog, SYNTHARA_PROMPT } from '../supabase/functions/_shared/lib.mjs';
import { ENV, world, OWNER, MANAGER, EMPLOYEE } from './fakes.mjs';

const req = (body, headers = {}) => new Request('https://fn.test/', { method: 'POST', headers: { 'Content-Type': 'application/json', origin: 'https://apojidelegraphics.github.io', 'x-forwarded-for': '7.7.7.7', ...headers }, body: JSON.stringify(body) });
const ask = (text, extra = {}) => ({ action: 'synthara', messages: [{ role: 'user', content: text }], ...extra });
const read = async r => ({ status: r.status, type: r.headers.get('content-type'), left: r.headers.get('x-synthara-left'), text: await r.text() });

test('staff ask: streams from the free Nexus key with free models, gets stats but never names, emails or order numbers', async () => {
  const w = world(), h = staff(ENV, w.fetch);
  const r = await read(await h(req(ask('How are sales this month?'), { authorization: `Bearer ${MANAGER}` })));
  assert.strictEqual(r.status, 200, r.text); assert.strictEqual(r.type, 'text/event-stream'); assert.match(r.text, /from Synthara/); assert.strictEqual(r.left, '99');
  const call = w.ai.at(-1);
  assert.strictEqual(call.auth, 'Bearer sk-or-free-test'); assert.strictEqual(call.body.model, 'openrouter/free'); assert.strictEqual(call.body.stream, true);
  const sys = call.body.messages[0].content;
  assert.ok(sys.startsWith('Act as Synthara v28 Jubilance')); assert.match(sys, /IMPORTANT PRIVACY RULES/); assert.match(sys, /"all_time":149/);
  assert.match(sys, /"redemptions_in_nexus":17/, 'a count only');
  assert.doesNotMatch(sys, /kim@northwind|AB12CD34-EF56|REF-ZZ9Q2/, 'scrubbed even if something slipped into the data');
  assert.match(sys, /"asked_by":"a manager"/);
});

test('employees get counts but no revenue; the limit is per person per day', async () => {
  const w = world(), h = staff(ENV, w.fetch);
  w.settings = { ...(w.settings || {}), synthara: { staff_limit: 2 } };
  let r = await read(await h(req(ask('hi'), { authorization: `Bearer ${EMPLOYEE}` })));
  assert.strictEqual(r.status, 200, r.text);
  const sys = w.ai.at(-1).body.messages[0].content.split('[AARGON3 DATA]')[1];
  assert.match(sys, /Revenue figures are for managers/); assert.doesNotMatch(sys, /"all_time"/); assert.match(sys, /"redemptions_in_nexus":"not available here"/);
  await h(req(ask('again'), { authorization: `Bearer ${EMPLOYEE}` }));
  r = await read(await h(req(ask('third'), { authorization: `Bearer ${EMPLOYEE}` })));
  assert.strictEqual(r.status, 429); assert.match(r.text, /2 questions for today/);
  assert.strictEqual((await h(req(ask('mine'), { authorization: `Bearer ${MANAGER}` }))).status, 200, 'someone else still can');
});

test('customer ask on the store: no sign-in, public data only, counted per network address', async () => {
  const w = world(), store = checkout(ENV, w.fetch);
  let r = await read(await store(req(ask('Which plan is right for a team of 6?'))));
  assert.strictEqual(r.status, 200, r.text); assert.strictEqual(r.left, '19');
  const full = w.ai.at(-1).body.messages[0].content, sys = full.split('[AARGON3 DATA]')[1];
  assert.match(full, /talking with a customer on the aARgon3 store/); assert.match(sys, /"catalog"/); assert.match(sys, /"Business"/);
  assert.doesNotMatch(sys, /"business":\{|"revenue"|"orders"|redemptions/, 'no business stats for customers');
  for (let i = 0; i < 19; i++) await store(req(ask('more')));
  r = await read(await store(req(ask('one more'))));
  assert.strictEqual(r.status, 429);
  assert.strictEqual((await store(req(ask('hello'), { 'x-forwarded-for': '8.8.8.8' }))).status, 200, 'another visitor still can');
  assert.ok(Object.keys(w.aiTake).every(k => k.startsWith('ip:') && !k.includes('7.7.7.7')), 'addresses are hashed');
});

test('switches, missing key, model down, bad input', async () => {
  const w = world(), store = checkout(ENV, w.fetch), h = staff(ENV, w.fetch);
  w.settings = { ...(w.settings || {}), synthara: { customers: false } };
  assert.match((await read(await store(req(ask('hi'))))).text, /resting/);
  w.settings.synthara = {};
  assert.match((await read(await store(req({ action: 'synthara', messages: [] })))).text, /Ask something first/);
  w.aiDown = true;
  const r = await read(await h(req(ask('hi'), { authorization: `Bearer ${OWNER}` })));
  assert.strictEqual(r.status, 502); assert.match(r.text, /No free models right now/);
});

test('owner settings: prompt, customer note and limits; defaults stay out of storage', async () => {
  const w = world(), h = staff(ENV, w.fetch);
  const call = async (b, tok = OWNER) => { const r = await h(req(b, { authorization: `Bearer ${tok}` })); return { status: r.status, body: await r.json() }; };
  assert.strictEqual((await call({ action: 'settings_save', key: 'synthara', value: { staff_limit: 50 } }, MANAGER)).status, 403);
  await call({ action: 'settings_save', key: 'synthara', value: { staff_limit: 50, customer_limit: 9999, prompt: SYNTHARA_PROMPT, customers: false } });
  const s = (await call({ action: 'synthara_setup' })).body;
  assert.deepStrictEqual([s.staff_limit, s.customer_limit, s.customers, s.prompt], [50, 500, false, '']);
  assert.ok(s.default_prompt.startsWith('Act as Synthara')); assert.ok(s.today);
  assert.deepStrictEqual(syntharaSettings({ prompt: '  Be brief.  ' }).prompt, 'Be brief.');
});

test('stats action, scrubbing and catalog', async () => {
  const w = world(), h = staff(ENV, w.fetch);
  const st = await (await h(req({ action: 'stats' }, { authorization: `Bearer ${EMPLOYEE}` }))).json();
  assert.ok(st.orders); assert.ok(!st.revenue.all_time);
  assert.deepStrictEqual(syntharaScrub({ a: 'mail me at a.b@c.co, order ABCD1234-WXYZ, code GIFT-AB12-CD34' }), { a: 'mail me at [email], order [order], code [code]' });
  const cat = syntharaCatalog();
  assert.ok(cat.plans.find(p => p.plan === 'Business').tiers.Pro.monthly > 0);
});
