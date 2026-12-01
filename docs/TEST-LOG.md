# Test log — GoFund Planner, AI Campaign Copilot

All runs below were done Dec 1, 2026, in this repo or a fresh copy of it.
Demo figures are the established demo trip (NextGen Missions — Guatemala
2027); they are labeled demo wherever they appear.

## 1. Node tests — `node tools/test-app.js`

Command: `node tools/test-app.js` (run in the repo root, Dec 1, 2026).
Exit code 0. Verbatim output:

```
ok   budget subtotal: per-person lines x4, flat lines x1
ok   budget contingency 10% of 6640
ok   budget total 7304
ok   budget per person 1826 at 4 travelers
ok   budget with 0 students still divides by 1
ok   budget with 0% contingency has no contingency
ok   reconcile covered when goals >= budget
ok   reconcile short when goals < budget
ok   reconcile exact cover has zero gap
ok   student raised sums donations
ok   student with no donations raised 0
ok   fund goal total 7400
ok   fund raised total 1480
ok   fund percent 20
ok   demo: 4 students
ok   demo: goal $7400
ok   demo: raised $1480
ok   demo: 20.0% raised
ok   demo: 7 budget lines
ok   demo: budget total $7304
ok   demo: $1826 per person
ok   demo: goals cover budget with $96 to spare
ok   demo: trip name
ok   demo: contingency 10%
ok   share encode is base64url (no + / =)
ok   share round-trip keeps name/goal/raised/count
ok   share payload never includes donor names
ok   share decode rejects bad hash
ok   share decode rejects empty hash
ok   share decode rejects wrong payload shape
ok   share url carries the hash
ok   story prompt names the student
ok   story prompt names the trip
ok   story prompt carries the why
ok   story prompt asks for 120-180 words
ok   story prompt asks for 3 share lines
ok   story prompt forbids invented details
ok   thanks prompt names the donor
ok   thanks prompt carries the amount
ok   thanks prompt names the student
ok   ai request uses model openai
ok   ai request carries the prompt as a user message
ok   ai endpoint is the keyless Pollinations URL
ok   ai request body has no key or credential fields
ok   parse keeps a real completion (trimmed)
ok   parse returns the model id
ok   parse returns null on empty completion
ok   parse returns null on missing choices
ok   parse returns null on null reply
ok   parse returns null when message is missing
ok   mock fetch 402 throws (honest error, no fake draft)
ok   mock fetch 200 yields the draft text

52 passed, 0 failed
```

The live AI endpoint is never called by these tests; prompt building and
response parsing are checked against fixed mock replies.

## 2. Clean-clone test

Commands (Dec 1, 2026):

```
rm -rf /tmp/gfp-clean && mkdir -p /tmp/gfp-clean
cp -r <repo>/. /tmp/gfp-clean/
cd /tmp/gfp-clean && python3 -m http.server 8000
curl http://localhost:8000/index.html   # HTTP 200 in 0.012s
curl http://localhost:8000/app.js       # HTTP 200
curl http://localhost:8000/styles.css   # HTTP 200
```

Wall time from copy to all three files served: 2 seconds. Under the
5-minute bar, following only the README Quick Start.

## 3. Headless-browser click-through

Tool: Playwright's Chromium (`~/.cache/ms-playwright/chromium-1243`),
driven over CDP by a zero-dependency Node script
(`../work/cdp-drive.js`, re-probe `../work/cdp-reprobe.js`). Confirm/prompt/
print were stubbed so dialogs never block the run. Every button was clicked.

Results, Dec 1, 2026 (server: the clean copy on `http://localhost:8000`):

- Load: title "GoFund Planner — AI Campaign Copilot"; 11 buttons present;
  empty state reads "No students yet — add your first below."
- Load demo trip: "$1,480 raised of $7,400 (20%) · 4 students";
  "Subtotal $6,640 · contingency $664 · total $7,304 · $1,826 per person
  (4 travelers)"; "Covered: fundraising goals ($7,400) cover the trip
  budget ($7,304) with $96 to spare."; 4 students, 7 budget lines,
  4 share links, demo banner shown.
- Add student + donation: 5 students, "$1,530 raised of $8,400 (18%)".
- AI story draft (live call): status "AI draft unavailable right now — the
  free text service did not answer; try again in a minute."; textarea left
  empty. No draft shown. (Free tier allowance used up — see section 5.)
- AI thank-you note (live call): same honest error, textarea empty.
- Copy link: button reads "Copied!" after click.
- Share view, fresh load: renders; "$530 raised of $1,850 (29%)";
  "3 supporters so far · trip ends 2027-06-26.";
  "Maya R. is raising support for a missions trip".
- Share view, same-tab hash navigation: renders (fixed by a `hashchange`
  reload after the first run showed it did not).
- Export: `gofund-planner-ai-data.json` downloaded (3,255 bytes, contains
  "Maya R.").
- Print: `window.print` called, board report built (1,645 chars, headed
  "Board report — NextGen Missions — Guatemala 2027").
- Reset: 0 students, empty state back.
- Import of the exported file: 5 students restored,
  "$1,530 raised of $8,400 (18%)".
- Clear demo ("Start empty"): 0 students, banner hidden.

Screenshots: `../screenshots/` — `01-main-empty.png`,
`02-main-demo.png` (main tracker view), `03-budget.png` (budget view),
`04-ai-story.png` (AI card showing the honest error state),
`05-ai-thanks.png`, `06-share-view.png`.

## 4. Anti-slop grep

Command (Dec 1, 2026, repo root):

```
grep -rniE 'delve|leverage|utilize|harness|foster|facilitate|underscore|embark|unlock|elevate|tapestry|realm|myriad|plethora|testament|pivotal|crucial|paramount|multifaceted|holistic|robust|seamless|cutting-edge|state-of-the-art|game-changer|ever-evolving|treasure trove|in today.s fast-paced world|at the heart of|in the realm of|more than just|shed light|deep dive|serves as|stands as' README.md index.html app.js styles.css tools/
```

Output: no matches (exit 1 = zero hits).

- `TODO` / `NotImplementedError`: no matches. The only `placeholder`
  matches are HTML `placeholder=` attributes on form inputs (real input
  hints, not placeholder text). The word `pass` as a whole word: no matches
  in README.md, index.html, app.js, or styles.css.
- Em dashes in README.md: 8 total, at most 1 per paragraph.
- Secrets scan (`api[_-]?key|secret|token|password|sk-|ghp_|hsurr`): the
  only matches are the test fixture name "Secret Donor" (proving donor
  names stay out of share links) and assertions that the AI request body
  contains no key/token. No real secrets anywhere in the repo.

## 5. Live AI endpoint check

Command (Dec 1, 2026, ~12:32 and 12:37 EST):

```
curl -X POST https://text.pollinations.ai/openai -H 'Content-Type: application/json' \
  -d '{"model":"openai","messages":[{"role":"user","content":"Say the word ok and nothing else."}]}'
```

Verbatim reply (both attempts):

```
{"status":402,"success":false,"error":{"code":"FREE_LIMIT","message":"Free limit reached: 100 replies a day per IP. It resets at 00:00 UTC, in 12 hours. Get unlimited replies with a Pollinations API key at https://enter.pollinations.ai/?ref=text","timestamp":"2026-12-01T12:32:19.341Z","fixUrl":"https://enter.pollinations.ai/?ref=text"}}
```

What this proves: the endpoint is live and answering, with the documented
free-tier shape (no key sent, no key needed). What it does not prove: a
successful completion. The shared sandbox egress IP had already used its
100 free replies for the day, so no model id and no draft text could be
obtained on Dec 1 before the 00:00 UTC reset. The app's behavior for this
exact case is covered by the mock-402 test above and by the live
in-browser run in section 3 (honest error, empty textarea, everything
else working). A successful live completion still needs one run after the
reset — or from a network whose daily allowance is not used up.
