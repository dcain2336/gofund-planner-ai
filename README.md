# GoFund Planner — AI Campaign Copilot

Missions-trip fundraising and budget planner for small churches, with an AI
draft helper for student stories and donor thank-you notes. Free, no account,
no paywall, no server. Built for SLAY HACKS 2026 (Dec 7, 2026, 5:00 PM EST).

Small churches run missions-trip fundraising on spreadsheets. This is one
page that does the whole job: track what each student has raised, build the
trip budget, share a public page per student, print a board report, and draft
the words when a student needs a fundraising story or a donor needs a
thank-you note.

## Try it

Live demo: **https://gofund-planner-ai.pages.dev** (after deploy; see below)

Click **Load demo trip** to see a sample trip (NextGen Missions — Guatemala
2027, 4 students, 7 budget lines). All demo figures are labeled demo. Your
real data stays in your browser; nothing is uploaded to any server.

## Run it yourself (5-minute clean-clone test)

```bash
git clone https://github.com/dcain2336/gofund-planner-ai.git
cd gofund-planner-ai
# No build step, no dependencies. Serve the folder any way you like:
python3 -m http.server 8000
# then open http://localhost:8000
```

Or open `index.html` directly in a browser. Everything works from a file,
except share links copy cleanly only from an `http(s)` origin.

Verified Dec 1, 2026: fresh copy served with `python3 -m http.server`,
`node tools/test-app.js` run against the copied files, and a headless-browser
click-through of every button. Times and output are in `docs/TEST-LOG.md`.

## What it does

- **Per-student fundraising tracker.** Goal vs. raised, donor list, progress
  bars. Log donations by hand as they come in (cash, check, or online).
- **Trip budget builder.** Flights, lodging, food, insurance, contingency.
  Per-person items multiply by headcount automatically. The app says whether
  fundraising goals cover the budget, and by how much.
- **Shareable student page.** Every student gets a public fundraising link
  that works with no account and no server. The totals travel in the link
  itself (`#s=...`); donor names are not in the link.
- **Board report (PDF).** One click builds a printout for the missions-team
  meeting: every student, every budget line, covered-or-short in one line.
  Print to "Save as PDF" from the browser.
- **JSON export/import.** Your data is yours; take it out any time.
- **Demo trip + reset.** "Load demo trip" seeds the sample trip; "Reset
  everything" clears the browser data with one confirm.

## The AI copilot

Two drafts, both from the Pollinations keyless text endpoint
(`POST https://text.pollinations.ai/openai`, OpenAI-compatible chat
completions, model `openai`). No key, no account, no credential is attached
to any request. The free anonymous tier answers about one request every 15
seconds; the app waits between requests and says so on screen.

- **AI story draft.** Enter a student name, trip, destination, and a few
  words about why they are going. The app drafts a 120–180-word fundraising
  story plus 3 short share lines into an editable textarea.
- **AI thank-you note.** Enter a donor name, amount, trip, and student name.
  The app drafts a short thank-you note into an editable textarea.

Both outputs are labeled in the app: "Drafted by AI — edit before you share".
If the free text service does not answer, the app shows "AI draft unavailable
right now — the free text service did not answer; try again in a minute" and
shows no draft. No stock text is ever shown as if the model wrote it.

## How it works

- **Stack:** plain HTML + CSS + vanilla JS. No framework, no build step, no
  database, no tracking.
- **Storage:** `localStorage` in your browser (`gofund-planner-ai-v1`).
  Export/import JSON any time from Share & export.
- **Share links:** a student's public totals are base64url-encoded JSON in
  the link hash (`#s=...`). Anyone opening the link sees a read-only page
  rendered from the link itself. Donor names are not included — only the
  student's name, trip, goal, amount raised, and supporter count.
- **PDF:** the board report is a print stylesheet; your browser's Print →
  Save as PDF.
- **AI calls:** one `fetch` POST per draft, straight from the browser to
  `text.pollinations.ai`. Prompts are built in `app.js`
  (`buildStoryPrompt`, `buildThanksPrompt`); the reply is read from
  `choices[0].message.content` and nothing else is sent.

## Limitations (honest)

1. **Data lives in one browser.** There is no account and no cloud sync. If
   you clear site data without exporting, your trip is gone. Export JSON
   regularly. Fix: a small sync backend or a hosted account, which this
   single-page build does not have.
2. **AI drafts need internet and the free tier's pace.** The Pollinations
   anonymous tier allows about one request per 15 seconds and 100 replies a
   day per IP. When the day's allowance is used up, drafts show the honest
   error above and nothing else. Fix: a Pollinations API key on the account
   holder's own plan, or a different text provider behind the same prompt
   functions.
3. **Share links carry the totals, not live data.** If a student gets a new
   donation, you must copy a fresh link; the old one shows the old total.
   Fix: a server that stores the totals and serves them per link.
4. **No online donations in the app.** Donations are logged by hand (cash,
   check, or whatever the church already uses). Fix: a payment link per
   student, wired to the church's own payment account.

## Numbers (real, from runs on Dec 1, 2026 — demo figures labeled)

Demo trip, seeded by "Load demo trip": 4 students, goals $1,850 each ($7,400
total), $1,480 raised (20%), 7 budget lines totaling $7,304 ($1,826 per person
at 4 travelers, 10% contingency included). Goals cover the budget with $96 to
spare; the app says so on screen. These are demo figures, not sales.

Tests, run Dec 1, 2026: `node tools/test-app.js` — 52 checks, all green
(budget math, covered/short verdict, demo totals, share-link round-trip, AI
prompt building and response parsing against mock replies). Full output is in
`docs/TEST-LOG.md`. The live Pollinations endpoint was checked the same day:
it answers, but the shared test IP had used its 100 free replies for the day,
so the check returned HTTP 402 `FREE_LIMIT`, reset 00:00 UTC. The app's
error path for that case is covered by a mock-402 test.

## Tests

```bash
node tools/test-app.js
```

Zero dependencies. The tests check budget math (per-person multiply,
contingency, covered/short verdict), share-link encode/decode round-trip,
demo totals ($7,400 goal / $1,480 raised / $7,304 budget / $96 spare), and AI
prompt building plus response parsing with a mock fetch. The live AI endpoint
is never called by the tests.

## Screenshots

In `../screenshots/`: main tracker view, budget view, AI story draft result.

## License

MIT — see `LICENSE`. Built by David Scott Cain (Cape Carteret Baptist Church
NextGen Missions).
