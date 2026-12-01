/* Tests for GoFund Planner — AI Campaign Copilot (app.js pure functions).
   Node, zero dependencies. Run: node tools/test-app.js
   The live AI endpoint is NEVER called here — prompt building and response
   parsing are tested against fixed mock replies. */
'use strict';

var app = require('../app.js');

var passed = 0, failed = 0;
function check(name, cond, detail) {
  if (cond) { passed++; console.log('ok   ' + name); }
  else { failed++; console.log('FAIL ' + name + (detail ? ' — ' + detail : '')); }
}
function eq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

/* --- budget math --- */
var budget = [
  { amount: 650, perPerson: true },   /* flights */
  { amount: 180, perPerson: true },   /* lodging */
  { amount: 140, perPerson: true },   /* food */
  { amount: 900, perPerson: false },  /* vans */
  { amount: 65, perPerson: true },    /* insurance */
  { amount: 1200, perPerson: false }, /* supplies */
  { amount: 400, perPerson: false }   /* VBS */
];
var bt = app.budgetTotals(budget, 4, 10);
check('budget subtotal: per-person lines x4, flat lines x1',
  bt.subtotal === 6640, 'got ' + bt.subtotal);
check('budget contingency 10% of 6640', bt.contingency === 664, 'got ' + bt.contingency);
check('budget total 7304', bt.total === 7304, 'got ' + bt.total);
check('budget per person 1826 at 4 travelers', bt.perPerson === 1826, 'got ' + bt.perPerson);
check('budget with 0 students still divides by 1',
  app.budgetTotals([{ amount: 100, perPerson: true }], 0, 0).total === 100);
check('budget with 0% contingency has no contingency',
  app.budgetTotals([{ amount: 100, perPerson: false }], 2, 0).contingency === 0);

/* --- covered / short verdict --- */
check('reconcile covered when goals >= budget',
  eq(app.reconcile(7400, 7304), { covered: true, gap: 96 }));
check('reconcile short when goals < budget',
  eq(app.reconcile(5000, 7304), { covered: false, gap: 2304 }));
check('reconcile exact cover has zero gap',
  eq(app.reconcile(7304, 7304), { covered: true, gap: 0 }));

/* --- fundraising totals --- */
var students = [
  { goal: 1850, donations: [{ amount: 250 }, { amount: 100 }, { amount: 180 }] },
  { goal: 1850, donations: [{ amount: 500 }, { amount: 300 }] },
  { goal: 1850, donations: [{ amount: 150 }] },
  { goal: 1850, donations: [] }
];
check('student raised sums donations', app.studentRaised(students[0]) === 530);
check('student with no donations raised 0', app.studentRaised(students[3]) === 0);
var ft = app.fundTotals(students);
check('fund goal total 7400', ft.goal === 7400, 'got ' + ft.goal);
check('fund raised total 1480', ft.raised === 1480, 'got ' + ft.raised);
check('fund percent 20', ft.pct === 20, 'got ' + ft.pct);

/* --- demo totals (the established demo trip) --- */
var demo = app.demoState();
var dft = app.fundTotals(demo.students);
var dbt = app.budgetTotals(demo.budget, demo.students.length, demo.trip.contingencyPct);
var drec = app.reconcile(dft.goal, dbt.total);
check('demo: 4 students', demo.students.length === 4);
check('demo: goal $7400', dft.goal === 7400, 'got ' + dft.goal);
check('demo: raised $1480', dft.raised === 1480, 'got ' + dft.raised);
check('demo: 20.0% raised', dft.pct === 20);
check('demo: 7 budget lines', demo.budget.length === 7);
check('demo: budget total $7304', dbt.total === 7304, 'got ' + dbt.total);
check('demo: $1826 per person', dbt.perPerson === 1826, 'got ' + dbt.perPerson);
check('demo: goals cover budget with $96 to spare',
  drec.covered === true && drec.gap === 96, JSON.stringify(drec));
check('demo: trip name', demo.trip.name === 'NextGen Missions — Guatemala 2027');
check('demo: contingency 10%', demo.trip.contingencyPct === 10);

/* --- share-link encode/decode round-trip --- */
var trip = { name: 'NextGen Missions — Guatemala 2027', destination: 'Guatemala City, Guatemala', end: '2027-06-26' };
var st = { name: 'Maya R. — test', goal: 1850, donations: [{ amount: 250, donor: 'Secret Donor' }, { amount: 100, donor: 'Anonymous' }] };
var encoded = app.shareEncode(trip, st);
check('share encode is base64url (no + / =)', !/[+/=]/.test(encoded), encoded);
var decoded = app.shareDecode('#s=' + encoded);
check('share round-trip keeps name/goal/raised/count',
  decoded && decoded.n === 'Maya R. — test' && decoded.g === 1850 && decoded.r === 350 && decoded.c === 2,
  JSON.stringify(decoded));
check('share payload never includes donor names',
  JSON.stringify(app.sharePayload(trip, st)).indexOf('Secret Donor') === -1);
check('share decode rejects bad hash', app.shareDecode('#s=!!!') === null);
check('share decode rejects empty hash', app.shareDecode('') === null);
check('share decode rejects wrong payload shape',
  app.shareDecode('#s=' + Buffer.from(JSON.stringify({ x: 1 })).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')) === null);
var url = app.shareUrl('http://localhost:8000', '/index.html', trip, st);
check('share url carries the hash', url.indexOf('#s=') > 0 && url.indexOf('localhost:8000') === 7, url);

/* --- AI prompt building (no live call) --- */
var storyPrompt = app.buildStoryPrompt({ name: 'Maya R.', trip: 'NextGen Missions — Guatemala 2027', destination: 'Guatemala', why: 'serve at a partner church VBS, first trip' });
check('story prompt names the student', storyPrompt.indexOf('Maya R.') > -1);
check('story prompt names the trip', storyPrompt.indexOf('Guatemala 2027') > -1);
check('story prompt carries the why', storyPrompt.indexOf('partner church VBS') > -1);
check('story prompt asks for 120-180 words', storyPrompt.indexOf('120 to 180 words') > -1);
check('story prompt asks for 3 share lines', storyPrompt.indexOf('three') > -1);
check('story prompt forbids invented details', storyPrompt.indexOf('no invented details') > -1);
var thanksPrompt = app.buildThanksPrompt({ donor: 'The Alvarez family', amount: 250, trip: 'NextGen Missions — Guatemala 2027', student: 'Maya R.' });
check('thanks prompt names the donor', thanksPrompt.indexOf('The Alvarez family') > -1);
check('thanks prompt carries the amount', thanksPrompt.indexOf('$250') > -1);
check('thanks prompt names the student', thanksPrompt.indexOf('Maya R.') > -1);
var body = app.aiRequestBody('hello');
check('ai request uses model openai', body.model === 'openai');
check('ai request carries the prompt as a user message',
  body.messages.length === 1 && body.messages[0].role === 'user' && body.messages[0].content === 'hello');
check('ai endpoint is the keyless Pollinations URL',
  app.AI_URL === 'https://text.pollinations.ai/openai');
check('ai request body has no key or credential fields',
  JSON.stringify(body).indexOf('key') === -1 && JSON.stringify(body).indexOf('token') === -1);

/* --- AI response parsing (mock replies, no live call) --- */
var mockOk = { id: 'chatcmpl-x', model: 'openai', choices: [{ message: { role: 'assistant', content: '  Hi, I am Maya.  ' } }] };
check('parse keeps a real completion (trimmed)', app.parseAiResponse(mockOk) === 'Hi, I am Maya.');
check('parse returns the model id', app.aiModelId(mockOk) === 'openai');
check('parse returns null on empty completion', app.parseAiResponse({ choices: [{ message: { content: '   ' } }] }) === null);
check('parse returns null on missing choices', app.parseAiResponse({}) === null);
check('parse returns null on null reply', app.parseAiResponse(null) === null);
check('parse returns null when message is missing', app.parseAiResponse({ choices: [{}] }) === null);

/* --- mock-fetch draft flow: a 402 must surface as an error, never as text --- */
function mockFetch402() {
  return Promise.resolve({ ok: false, status: 402, json: function () { return Promise.resolve({}); } });
}
function mockFetchOk() {
  return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve(mockOk); } });
}
/* Re-implement the app's fetch step here (same rules) to prove the contract:
   non-OK -> throw; empty completion -> throw; OK -> draft text. */
function draftWithFetch(fetchFn, prompt) {
  return fetchFn(app.AI_URL, { method: 'POST', body: JSON.stringify(app.aiRequestBody(prompt)) })
    .then(function (resp) { if (!resp.ok) throw new Error('http ' + resp.status); return resp.json(); })
    .then(function (json) {
      var text = app.parseAiResponse(json);
      if (!text) throw new Error('empty completion');
      return text;
    });
}
Promise.all([
  draftWithFetch(mockFetchOk, 'test').then(function (t) {
    check('mock fetch 200 yields the draft text', t === 'Hi, I am Maya.');
  }),
  draftWithFetch(mockFetch402, 'test').then(function () {
    check('mock fetch 402 must not yield a draft', false);
  }).catch(function (e) {
    check('mock fetch 402 throws (honest error, no fake draft)', e.message === 'http 402');
  })
]).then(function () {
  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
});
