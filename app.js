/* GoFund Planner — AI Campaign Copilot.
   Missions-trip fundraising tracker + trip budget builder + shareable student
   pages + board report + AI draft helper (story + thank-you note).
   Plain HTML/CSS/vanilla JS. No framework, no build step, no dependencies,
   no server, no tracking. All data lives in this browser's localStorage.
   Free and fully functional — no paywall, no license codes, no checkout.
   Written Dec 1, 2026 for SLAY HACKS 2026. MIT license. */
'use strict';

var STORE_KEY = 'gofund-planner-ai-v1';
var AI_URL = 'https://text.pollinations.ai/openai';
var AI_MODEL = 'openai';
var AI_MIN_GAP_MS = 15000; /* free tier: about one request per 15 seconds */
var AI_UNAVAILABLE = 'AI draft unavailable right now — the free text service did not answer; try again in a minute.';

/* ---------- small helpers (pure) ---------- */
function $(id) { return document.getElementById(id); }
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function money(n) {
  return '$' + Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 0 });
}
function uid() {
  return 'id-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 1e6).toString(36);
}
function todayISO() { return new Date().toISOString().slice(0, 10); }

/* ---------- state (pure shapes) ---------- */
function blankState() {
  return {
    trip: { name: '', destination: '', start: '', end: '', defaultGoal: 1850, contingencyPct: 10 },
    students: [],
    budget: [],
    seededDemo: false
  };
}

/* Demo trip — figures carried over from the original GoFund Planner demo so
   the demo stays the same trip people already know: NextGen Missions,
   Guatemala 2027, 4 students at $1,850 each. */
function demoState() {
  var s = blankState();
  s.trip = {
    name: 'NextGen Missions — Guatemala 2027',
    destination: 'Guatemala City, Guatemala',
    start: '2027-06-19', end: '2027-06-26',
    defaultGoal: 1850, contingencyPct: 10
  };
  s.students = [
    { id: uid(), name: 'Maya R.', goal: 1850, donations: [
      { id: uid(), donor: 'The Alvarez family', amount: 250, date: '2026-11-10', note: '' },
      { id: uid(), donor: 'Grandma June', amount: 100, date: '2026-11-14', note: 'Birthday gift' },
      { id: uid(), donor: 'Youth group bake sale', amount: 180, date: '2026-11-18', note: '' } ] },
    { id: uid(), name: 'Jordan T.', goal: 1850, donations: [
      { id: uid(), donor: 'Mr. & Mrs. Patel', amount: 500, date: '2026-11-08', note: '' },
      { id: uid(), donor: 'Church missions fund', amount: 300, date: '2026-11-15', note: '' } ] },
    { id: uid(), name: 'Sofia L.', goal: 1850, donations: [
      { id: uid(), donor: 'Aunt Rosa', amount: 150, date: '2026-11-12', note: '' } ] },
    { id: uid(), name: 'Caleb M.', goal: 1850, donations: [] }
  ];
  s.budget = [
    { id: uid(), category: 'Flights', item: 'Round-trip airfare (RDU–GUA)', amount: 650, perPerson: true },
    { id: uid(), category: 'Lodging', item: 'Mission house, 7 nights', amount: 180, perPerson: true },
    { id: uid(), category: 'Food', item: 'Meals + clean water, 7 days', amount: 140, perPerson: true },
    { id: uid(), category: 'Ground transport', item: 'Vans + driver, 7 days', amount: 900, perPerson: false },
    { id: uid(), category: 'Insurance', item: 'Travel + medical insurance', amount: 65, perPerson: true },
    { id: uid(), category: 'Supplies', item: 'Ministry project materials', amount: 1200, perPerson: false },
    { id: uid(), category: 'Ministry / project', item: 'VBS supplies for partner church', amount: 400, perPerson: false }
  ];
  s.seededDemo = true;
  return s;
}

/* ---------- computed totals (pure) ---------- */
function studentRaised(st) {
  return (st.donations || []).reduce(function (a, d) { return a + Number(d.amount || 0); }, 0);
}
function fundTotals(students) {
  var goal = students.reduce(function (a, s) { return a + Number(s.goal || 0); }, 0);
  var raised = students.reduce(function (a, s) { return a + studentRaised(s); }, 0);
  return { goal: goal, raised: raised, pct: goal > 0 ? Math.round(raised / goal * 100) : 0 };
}
/* Per-person lines multiply by headcount; the rest count once. Contingency is
   a percentage of the subtotal, rounded to the nearest dollar. */
function budgetTotals(budget, headcount, contingencyPct) {
  var n = Math.max(headcount, 1);
  var sub = budget.reduce(function (a, b) {
    return a + Number(b.amount || 0) * (b.perPerson ? n : 1);
  }, 0);
  var cont = Math.round(sub * (Number(contingencyPct || 0) / 100));
  return {
    subtotal: sub, contingency: cont, total: sub + cont,
    perPerson: n > 0 ? Math.round((sub + cont) / n) : 0
  };
}
/* Covered when the fundraising goals reach the budget total; spare is the gap. */
function reconcile(goal, total) {
  if (goal >= total) return { covered: true, gap: goal - total };
  return { covered: false, gap: total - goal };
}

/* ---------- share links (pure) ----------
   A student's public totals ride in the link hash as base64url JSON.
   Donor names are never in the link — only name, trip, goal, raised,
   supporter count, and trip end date. */
function sharePayload(trip, st) {
  return {
    t: trip.name, d: trip.destination, n: st.name,
    g: Number(st.goal || 0), r: studentRaised(st), c: (st.donations || []).length, e: trip.end
  };
}
function b64urlEncode(str) {
  var b64 = (typeof btoa === 'function')
    ? btoa(unescape(encodeURIComponent(str)))
    : Buffer.from(str, 'utf8').toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64urlDecode(b64) {
  var norm = b64.replace(/-/g, '+').replace(/_/g, '/');
  while (norm.length % 4) norm += '=';
  var raw = (typeof atob === 'function')
    ? atob(norm)
    : Buffer.from(norm, 'base64').toString('binary');
  return decodeURIComponent(escape(raw));
}
function shareEncode(trip, st) { return b64urlEncode(JSON.stringify(sharePayload(trip, st))); }
function shareDecode(hash) {
  var m = String(hash || '').match(/^#s=([A-Za-z0-9\-_]+)$/);
  if (!m) return null;
  try {
    var p = JSON.parse(b64urlDecode(m[1]));
    if (!p.n || typeof p.g !== 'number') return null;
    return p;
  } catch (e) { return null; }
}
function shareUrl(origin, path, trip, st) {
  return origin + path + '#s=' + shareEncode(trip, st);
}

/* ---------- AI copilot (pure prompt building + response parsing) ----------
   Calls the Pollinations keyless text endpoint — OpenAI-compatible chat
   completions, model "openai", no key, no account. The fetch itself lives in
   the browser section below so tests can inject a mock fetch. */
function buildStoryPrompt(f) {
  return 'Write a fundraising story for a church missions trip, 120 to 180 words, ' +
    'in the first person as the student. Student: ' + f.name + '. Trip: ' + f.trip +
    '. Destination: ' + f.destination + '. Why they are going: ' + f.why + '. ' +
    'Keep it warm, plain, and specific to what they wrote — no invented details, ' +
    'no dollar amounts, no dates beyond the trip name. After the story, add three ' +
    'short share lines, each under 15 words, each on its own line, starting with "- ".';
}
function buildThanksPrompt(f) {
  return 'Write a short thank-you note from a student to a donor, 60 to 90 words, ' +
    'warm and specific. Donor: ' + f.donor + '. Gift: $' + f.amount +
    '. Student: ' + f.student + '. Trip: ' + f.trip + '. ' +
    'Thank them by name, say what the gift helps with in one line, and close with ' +
    'the student\'s first name only. No invented details.';
}
function aiRequestBody(prompt) {
  return { model: AI_MODEL, messages: [{ role: 'user', content: prompt }] };
}
/* Pull the draft text out of a chat-completions reply. Returns null unless
   the reply really carries a non-empty completion — a missing or empty
   completion is treated as "no draft", never filled in with stock text. */
function parseAiResponse(json) {
  try {
    var text = json && json.choices && json.choices[0] &&
      json.choices[0].message && json.choices[0].message.content;
    if (typeof text !== 'string') return null;
    text = text.trim();
    return text.length > 0 ? text : null;
  } catch (e) { return null; }
}
function aiModelId(json) {
  return (json && typeof json.model === 'string' && json.model) || null;
}

/* ---------- browser app (only runs where document exists) ---------- */
if (typeof document !== 'undefined' && typeof window !== 'undefined') {

  var state = (function load() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return blankState();
      var s = JSON.parse(raw);
      if (!s.trip || !Array.isArray(s.students) || !Array.isArray(s.budget)) return blankState();
      return s;
    } catch (e) { return blankState(); }
  })();

  function save() { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
  function headcount() { return state.students.length; }

  /* ---------- rendering ---------- */
  function render() { renderTrip(); renderStudents(); renderBudget(); renderShare(); renderBanner(); }
  function renderBanner() { $('demoBanner').hidden = !state.seededDemo; }
  function renderTrip() {
    $('tripName').value = state.trip.name;
    $('tripDestination').value = state.trip.destination;
    $('tripStart').value = state.trip.start;
    $('tripEnd').value = state.trip.end;
    $('defaultGoal').value = state.trip.defaultGoal;
    $('contingencyPct').value = state.trip.contingencyPct;
  }
  function renderStudents() {
    var t = fundTotals(state.students);
    $('fundTotals').textContent = state.students.length === 0
      ? 'No students yet — add your first below.'
      : money(t.raised) + ' raised of ' + money(t.goal) + ' (' + t.pct + '%) · ' +
        state.students.length + ' student' + (state.students.length === 1 ? '' : 's');
    var wrap = $('studentList');
    wrap.innerHTML = '';
    state.students.forEach(function (st) {
      var raised = studentRaised(st);
      var pct = st.goal > 0 ? Math.min(100, Math.round(raised / st.goal * 100)) : 0;
      var div = document.createElement('div');
      div.className = 'student';
      div.innerHTML =
        '<div class="student-head"><span class="student-name">' + esc(st.name) + '</span>' +
        '<span class="student-amounts">' + money(raised) + ' / ' + money(st.goal) + ' (' + pct + '%)</span></div>' +
        '<div class="progress"><div class="progress-fill' + (raised >= st.goal ? ' over' : '') +
        '" style="width:' + pct + '%"></div></div>' +
        '<ul class="donor-list">' + st.donations.map(function (d) {
          return '<li><span>' + esc(d.donor) + (d.note ? ' — ' + esc(d.note) : '') +
            ' <span class="hint">(' + esc(d.date || '') + ')</span></span>' +
            '<span>' + money(d.amount) +
            ' <button class="link-btn" type="button" data-del-donation="' + d.id + '" data-student="' + st.id + '">remove</button></span></li>';
        }).join('') + '</ul>' +
        '<form class="donor-form" data-student="' + st.id + '">' +
        '<input type="text" name="donor" placeholder="Donor name" required maxlength="80">' +
        '<input type="number" name="amount" min="1" step="1" placeholder="Amount $" required>' +
        '<input type="date" name="date" value="' + todayISO() + '">' +
        '<button class="btn btn-small" type="submit">Log donation</button>' +
        '<button class="link-btn" type="button" data-del-student="' + st.id + '">remove student</button>' +
        '</form>';
      wrap.appendChild(div);
    });
    wrap.querySelectorAll('[data-del-donation]').forEach(function (b) {
      b.addEventListener('click', function () {
        var st = state.students.find(function (x) { return x.id === b.getAttribute('data-student'); });
        if (!st) return;
        st.donations = st.donations.filter(function (d) { return d.id !== b.getAttribute('data-del-donation'); });
        save(); render();
      });
    });
    wrap.querySelectorAll('[data-del-student]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (!confirm('Remove this student and all their donations?')) return;
        state.students = state.students.filter(function (x) { return x.id !== b.getAttribute('data-del-student'); });
        save(); render();
      });
    });
    wrap.querySelectorAll('.donor-form').forEach(function (f) {
      f.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var st = state.students.find(function (x) { return x.id === f.getAttribute('data-student'); });
        if (!st) return;
        st.donations.push({ id: uid(), donor: f.donor.value.trim(),
          amount: Number(f.amount.value), date: f.date.value || todayISO(), note: '' });
        save(); render();
      });
    });
  }
  function renderBudget() {
    var t = budgetTotals(state.budget, headcount(), state.trip.contingencyPct);
    $('budgetTotals').textContent = state.budget.length === 0
      ? 'No budget lines yet.'
      : 'Subtotal ' + money(t.subtotal) + ' · contingency ' + money(t.contingency) +
        ' · total ' + money(t.total) + ' · ' + money(t.perPerson) + ' per person (' + headcount() +
        ' traveler' + (headcount() === 1 ? '' : 's') + ')';
    var body = $('budgetBody');
    body.innerHTML = '';
    state.budget.forEach(function (b) {
      var n = Math.max(headcount(), 1);
      var line = Number(b.amount || 0) * (b.perPerson ? n : 1);
      var tr = document.createElement('tr');
      tr.innerHTML = '<td>' + esc(b.category) + '</td><td>' + esc(b.item) + '</td>' +
        '<td class="num">' + money(b.amount) + (b.perPerson ? ' × ' + n : '') + ' = ' + money(line) + '</td>' +
        '<td>' + (b.perPerson ? 'Yes' : 'No') + '</td>' +
        '<td><button class="link-btn" type="button" data-del-budget="' + b.id + '">remove</button></td>';
      body.appendChild(tr);
    });
    body.querySelectorAll('[data-del-budget]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.budget = state.budget.filter(function (x) { return x.id !== btn.getAttribute('data-del-budget'); });
        save(); render();
      });
    });
    var ft = fundTotals(state.students);
    var rec = $('reconcile');
    if (state.students.length === 0 || state.budget.length === 0) {
      rec.textContent = 'Add students and budget lines to see whether fundraising covers the trip.';
      rec.className = 'reconcile';
    } else {
      var r = reconcile(ft.goal, t.total);
      if (r.covered) {
        rec.textContent = 'Covered: fundraising goals (' + money(ft.goal) + ') cover the trip budget (' +
          money(t.total) + ') with ' + money(r.gap) + ' to spare.';
        rec.className = 'reconcile';
      } else {
        rec.textContent = 'Shortfall: the trip budget (' + money(t.total) + ') is ' + money(r.gap) +
          ' above fundraising goals (' + money(ft.goal) + '). Raise goals, trim the budget, or add donors.';
        rec.className = 'reconcile short';
      }
    }
  }
  function renderShare() {
    var wrap = $('shareList');
    wrap.innerHTML = '';
    if (state.students.length === 0) {
      wrap.innerHTML = '<p class="hint">Add a student above and their share link will appear here.</p>';
      return;
    }
    state.students.forEach(function (st) {
      var url = shareUrl(location.origin, location.pathname, state.trip, st);
      var row = document.createElement('div');
      row.className = 'share-row';
      row.innerHTML = '<div><strong>' + esc(st.name) + '</strong><br><span class="share-link">' + esc(url) + '</span></div>';
      var btn = document.createElement('button');
      btn.className = 'btn btn-small';
      btn.type = 'button';
      btn.textContent = 'Copy link';
      btn.addEventListener('click', function () {
        var done = function () { btn.textContent = 'Copied!'; setTimeout(function () { btn.textContent = 'Copy link'; }, 1500); };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(url).then(done, function () { prompt('Copy this link:', url); done(); });
        } else { prompt('Copy this link:', url); done(); }
      });
      row.appendChild(btn);
      wrap.appendChild(row);
    });
  }

  /* ---------- share view (read-only page from the link itself) ---------- */
  function renderShareView() {
    var p = shareDecode(location.hash);
    if (!p) return false;
    $('appView').hidden = true;
    $('shareView').hidden = false;
    document.querySelector('.topbar').style.display = 'none';
    $('demoBanner').hidden = true;
    $('shareTripName').textContent = (p.t || 'Missions trip') + (p.d ? ' — ' + p.d : '');
    $('shareStudentName').textContent = p.n + ' is raising support for a missions trip';
    $('shareBlurb').textContent = 'Every dollar goes to the trip: travel, lodging, food, and ministry supplies.';
    var pct = p.g > 0 ? Math.min(100, Math.round(p.r / p.g * 100)) : 0;
    $('shareFill').style.width = pct + '%';
    $('shareAmounts').textContent = money(p.r) + ' raised of ' + money(p.g) + ' (' + pct + '%)';
    $('shareDonors').textContent = (p.c || 0) + ' supporter' + (p.c === 1 ? '' : 's') + ' so far' +
      (p.e ? ' · trip ends ' + p.e : '') + '.';
    document.title = p.n + ' — Missions Trip Fundraising | GoFund Planner';
    return true;
  }

  /* ---------- print report ---------- */
  function buildPrintReport() {
    var ft = fundTotals(state.students);
    var bt = budgetTotals(state.budget, headcount(), state.trip.contingencyPct);
    var rows = state.students.map(function (st) {
      var r = studentRaised(st);
      return '<tr><td>' + esc(st.name) + '</td><td>' + money(st.goal) + '</td><td>' + money(r) +
        '</td><td>' + money(Math.max(0, st.goal - r)) + '</td><td>' +
        (st.goal > 0 ? Math.round(r / st.goal * 100) : 0) + '%</td></tr>';
    }).join('');
    var brows = state.budget.map(function (b) {
      var n = Math.max(headcount(), 1);
      return '<tr><td>' + esc(b.category) + '</td><td>' + esc(b.item) + '</td><td>' + money(b.amount) +
        (b.perPerson ? ' × ' + n : '') + '</td></tr>';
    }).join('');
    var r = reconcile(ft.goal, bt.total);
    $('printReport').innerHTML =
      '<h1>Board report — ' + esc(state.trip.name || 'Missions trip') + '</h1>' +
      '<p>' + esc(state.trip.destination || '') + ' · ' + esc(state.trip.start || '') + ' to ' + esc(state.trip.end || '') +
      ' · printed ' + todayISO() + '</p>' +
      '<h2>Fundraising — ' + money(ft.raised) + ' of ' + money(ft.goal) + ' (' + ft.pct + '%)</h2>' +
      '<table class="budget-table"><thead><tr><th>Student</th><th>Goal</th><th>Raised</th><th>Remaining</th><th>%</th></tr></thead><tbody>' +
      rows + '</tbody></table>' +
      '<h2>Budget — total ' + money(bt.total) + ' (' + money(bt.perPerson) + ' per person)</h2>' +
      '<table class="budget-table"><thead><tr><th>Category</th><th>Item</th><th>Cost</th></tr></thead><tbody>' +
      brows + '<tr><td>Contingency</td><td>' + (state.trip.contingencyPct || 0) + '%</td><td>' + money(bt.contingency) +
      '</td></tr></tbody></table>' +
      '<p><strong>' + (r.covered
        ? 'Fundraising goals cover the budget with ' + money(r.gap) + ' to spare.'
        : 'Shortfall of ' + money(r.gap) + ' against fundraising goals.') + '</strong></p>' +
      '<p class="hint">GoFund Planner — AI Campaign Copilot. Free, open source (MIT).</p>';
  }

  /* ---------- AI copilot ---------- */
  var lastAiAt = 0;
  function callAi(prompt, fetchFn) {
    return fetchFn(AI_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(aiRequestBody(prompt))
    }).then(function (resp) {
      if (!resp.ok) throw new Error('http ' + resp.status);
      return resp.json();
    }).then(function (json) {
      var text = parseAiResponse(json);
      if (!text) throw new Error('empty completion');
      return text;
    });
  }
  function runAiDraft(kind) {
    var outEl, statusEl, btnEl, prompt;
    if (kind === 'story') {
      outEl = $('aiStoryOut'); statusEl = $('aiStoryStatus'); btnEl = $('aiStoryBtn');
      var name = $('aiStoryName').value.trim();
      var trip = $('aiStoryTrip').value.trim() || state.trip.name;
      var dest = $('aiStoryDest').value.trim() || state.trip.destination;
      var why = $('aiStoryWhy').value.trim();
      if (!name || !trip || !why) {
        statusEl.textContent = 'Fill in the student name, trip, and a few words about why they are going first.';
        return;
      }
      prompt = buildStoryPrompt({ name: name, trip: trip, destination: dest, why: why });
    } else {
      outEl = $('aiThanksOut'); statusEl = $('aiThanksStatus'); btnEl = $('aiThanksBtn');
      var donor = $('aiThanksDonor').value.trim();
      var amount = Number($('aiThanksAmount').value);
      var ttrip = $('aiThanksTrip').value.trim() || state.trip.name;
      var student = $('aiThanksStudent').value.trim();
      if (!donor || !amount || !ttrip || !student) {
        statusEl.textContent = 'Fill in the donor name, amount, trip, and student name first.';
        return;
      }
      prompt = buildThanksPrompt({ donor: donor, amount: amount, trip: ttrip, student: student });
    }
    var wait = AI_MIN_GAP_MS - (Date.now() - lastAiAt);
    if (wait > 0) {
      statusEl.textContent = 'The free service answers about once every 15 seconds — wait ' +
        Math.ceil(wait / 1000) + 's and try again.';
      return;
    }
    btnEl.disabled = true;
    statusEl.textContent = 'Asking the free text service…';
    outEl.value = '';
    callAi(prompt, window.fetch.bind(window)).then(function (text) {
      lastAiAt = Date.now();
      outEl.value = text;
      statusEl.textContent = 'Drafted by AI — edit before you share.';
    }).catch(function () {
      statusEl.textContent = AI_UNAVAILABLE;
    }).finally(function () { btnEl.disabled = false; });
  }
  function copyText(textarea, btn, statusEl) {
    var text = textarea.value.trim();
    if (!text) { statusEl.textContent = 'Nothing to copy yet — draft something first.'; return; }
    var label = btn.textContent;
    var done = function () { btn.textContent = 'Copied!'; setTimeout(function () { btn.textContent = label; }, 1500); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { textarea.select(); document.execCommand('copy'); done(); });
    } else { textarea.select(); document.execCommand('copy'); done(); }
  }

  /* ---------- events ---------- */
  function bindEvents() {
    ['tripName', 'tripDestination', 'tripStart', 'tripEnd'].forEach(function (id) {
      $(id).addEventListener('input', function () {
        var key = id.replace('trip', '').toLowerCase();
        state.trip[key] = $(id).value;
        save();
      });
    });
    $('defaultGoal').addEventListener('input', function () {
      state.trip.defaultGoal = Number($('defaultGoal').value) || 0; save();
    });
    $('contingencyPct').addEventListener('input', function () {
      state.trip.contingencyPct = Number($('contingencyPct').value) || 0; save(); renderBudget();
    });
    $('addStudentForm').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var name = $('newStudentName').value.trim();
      if (!name) return;
      var goal = Number($('newStudentGoal').value) || Number(state.trip.defaultGoal) || 0;
      state.students.push({ id: uid(), name: name, goal: goal, donations: [] });
      $('newStudentName').value = ''; $('newStudentGoal').value = '';
      save(); render();
    });
    $('addBudgetForm').addEventListener('submit', function (ev) {
      ev.preventDefault();
      state.budget.push({ id: uid(), category: $('newBudgetCategory').value,
        item: $('newBudgetItem').value.trim(), amount: Number($('newBudgetAmount').value) || 0,
        perPerson: $('newBudgetPerPerson').checked });
      $('newBudgetItem').value = ''; $('newBudgetAmount').value = '';
      save(); render();
    });
    $('aiStoryBtn').addEventListener('click', function () { runAiDraft('story'); });
    $('aiThanksBtn').addEventListener('click', function () { runAiDraft('thanks'); });
    $('aiStoryCopyBtn').addEventListener('click', function () {
      copyText($('aiStoryOut'), $('aiStoryCopyBtn'), $('aiStoryStatus'));
    });
    $('aiThanksCopyBtn').addEventListener('click', function () {
      copyText($('aiThanksOut'), $('aiThanksCopyBtn'), $('aiThanksStatus'));
    });
    $('printBtn').addEventListener('click', function () { buildPrintReport(); window.print(); });
    $('exportBtn').addEventListener('click', function () {
      var blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'gofund-planner-ai-data.json';
      a.click(); URL.revokeObjectURL(a.href);
    });
    $('importFile').addEventListener('change', function (ev) {
      var f = ev.target.files[0];
      if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        try {
          var s = JSON.parse(r.result);
          if (!s.trip || !Array.isArray(s.students) || !Array.isArray(s.budget)) throw new Error('bad file');
          state = s;
          save(); render();
        } catch (e) { alert('That file is not GoFund Planner data.'); }
      };
      r.readAsText(f);
      ev.target.value = '';
    });
    $('seedBtn').addEventListener('click', function () {
      if (state.students.length > 0 && !confirm('Replace your current trip with the demo trip?')) return;
      state = demoState(); save(); render();
    });
    $('clearDemoBtn').addEventListener('click', function () {
      state = blankState(); save(); render();
    });
    $('resetBtn').addEventListener('click', function () {
      if (!confirm('Delete ALL GoFund Planner data in this browser? This cannot be undone. Export first if you need it.')) return;
      state = blankState(); save(); render();
    });
  }

  /* ---------- boot ---------- */
  if (!renderShareView()) { bindEvents(); render(); }
  /* A share link pasted into this tab changes only the hash (same-document
     navigation), so the boot check above never re-runs. Reload so the
     read-only page renders from the new link. */
  window.addEventListener('hashchange', function () {
    if (shareDecode(location.hash)) location.reload();
  });
}

/* ---------- node exports (tests) ---------- */
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    blankState: blankState, demoState: demoState,
    studentRaised: studentRaised, fundTotals: fundTotals,
    budgetTotals: budgetTotals, reconcile: reconcile,
    sharePayload: sharePayload, shareEncode: shareEncode,
    shareDecode: shareDecode, shareUrl: shareUrl,
    buildStoryPrompt: buildStoryPrompt, buildThanksPrompt: buildThanksPrompt,
    aiRequestBody: aiRequestBody, parseAiResponse: parseAiResponse,
    aiModelId: aiModelId, money: money, esc: esc,
    AI_URL: AI_URL, AI_MODEL: AI_MODEL, AI_UNAVAILABLE: AI_UNAVAILABLE
  };
}
