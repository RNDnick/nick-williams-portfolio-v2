# Downtime Cost and RTO/RPO Calculator Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A browser-only, one-system-per-page business case that turns a few estimates into the cost of downtime today, a comparison of recovery options (with a "must be back by" deadline), and a closing "what you are agreeing to by spending this much" panel that can be printed.

**Architecture:** A pure, DOM-free engine (`dt-engine.js`) does the sums, unit parsing, formatting and the wording of the closing panel. A store (`dt-store.js`) keeps a list of saved cases in `localStorage` and cleans anything it loads or imports. A UI script (`dt.js`) renders the inputs and the sheet from a case, always placing text with `textContent`. Browser-based tests cover the engine and store.

**Tech Stack:** Plain HTML, CSS and vanilla JS (ES5-style IIFEs, like the other tools). Existing `tools/shared/style.css` and `tools/shared/main.js`.

**Spec:** `docs/superpowers/specs/2026-12-07-downtime-calculator-design.md`

**Look reference (throwaway, git-ignored):** `.superpowers/spike/downtime/index.html` is the approved prototype. Reuse its layout and look, but not its code: it builds HTML strings, and the real build must not.

## Global Constraints

- Code lives in `tools/downtime-calculator/` (`index.html`, `dt-engine.js`, `dt-store.js`, `dt.js`, `dt.css`). Tests live in `tests/downtime/` (not deployed). The test page reuses `../hours-planner/harness.js`.
- No framework, no dependencies, no build step, no server. UK English in all copy. Currency is GBP only; money is shown in whole pounds (`£1,234`), calculated unrounded.
- Storage key `nw-downtime-v1`. State is `{ version: 1, current: <case id or ''>, cases: [Case] }`.
- Canonical URL `https://builtbynick.co.uk/tools/downtime-calculator/`. Back-links relative (`../../`, `../../#work`). Footer email `nick@builtbynick.co.uk`. Page title "Downtime Cost and RTO/RPO Calculator".
- Case shape: `{ id, name, prepared, date: 'YYYY-MM-DD', hourly: [{label, amount}], oneOff: [{label, amount}], dataHour, risk: 'low'|'medium'|'high'|'vhigh', deadline: {mins, unit}, missOnce, missPerHour, options: [{name, spend, rto: {mins, unit}, rpo: {mins, unit}}], chosen: <option index> }`. `unit` is `'min'`, `'h'` or `'d'` and only says how to show a time; `mins` is what counts.
- Risk table (shown on the page): low 0.1 a year "about once in 10 years"; medium 1/3 "about once in 3 years"; high 1 "about once a year"; vhigh 2 "about twice a year".
- For each option: `late = deadline > 0 ? max(0, rto − deadline) : 0` (minutes); `missCost = late > 0 ? missOnce + lateHours × missPerHour : 0`; `perOutage = rtoHours × hourlyTotal + rpoHours × dataHour + oneOffTotal + missCost`; `annual = perOutage × perYear`; `avoided = today.annual − annual`; `net = avoided − spend`. Option 0 is always "Today" with spend locked at 0 and `net` null (the baseline). An RTO exactly equal to the deadline meets it.
- Limits: money 0 to 1,000,000,000 inclusive (at most 2 decimal places); times 0 to 365 days inclusive; names and labels trimmed and cut to 80 characters; at most 12 hourly lines, 12 one-off lines and 6 options. Blank means 0.
- Options that miss the deadline are flagged red, never hidden. No extra wording about who bears the cost of a missed target.
- Print: the sheet alone, A4 portrait, one page for a case with 4 options and a few cost lines.
- The page states these are estimates, not a recovery plan, that targets are only met if recovery is tested, and that spend is a yearly figure (spread set-up costs over the life of the kit). Names are stored in the browser only, and the page says so.

## Review Focus

- No deadline set (blank or 0) means no lateness, no extra cost and no red flags anywhere. Pinned in Task 1.
- An RTO exactly at the deadline passes; one minute over fails. Pinned in Task 1.
- Anything typed into a name or label (including `<b>`, `<script>` and quotes) shows as plain text on the sheet, in the copied text and after a round trip through Back up and Import. Pinned in Task 3.
- An import file of the wrong shape, from a newer version, with a missing "Today" option, negative amounts or too many lines is rejected or cleaned without touching what is already saved. Pinned in Task 2 and Task 4.
- Deleting the case on screen, or the last case, asks first and leaves a working empty state. Pinned in Task 4.

---

### Task 1: Engine

**Files:**
- Create: `tools/downtime-calculator/dt-engine.js`, `tests/downtime/tests.html`, `tests/downtime/engine-tests.js`

**Interfaces:**
- Produces, on `window.DowntimeEngine`:
  - `LIMITS` `{ money: 1e9, maxMins: 525600, text: 80, lines: 12, options: 6 }` and `RISK` (the table in Global Constraints, each entry `{ label, perYear, text }`).
  - `parseAmount(text: string): number | null` — blank is 0; allows `£`, spaces and thousands commas; null for negatives, non-numbers, more than 2 decimal places, or over the money limit.
  - `parseTime(text: string, unit: 'min'|'h'|'d'): { mins: number, unit: string } | null` — blank is 0; up to 2 decimal places; mins rounded to a whole minute; null when negative, non-numeric, over 365 days or the unit is unknown.
  - `formatDuration(mins: number): string` and `formatMoney(n: number): string` (whole pounds, `£`, thousands commas, a minus sign for negatives).
  - `calcCase(c: Case): Calc` where `Calc = { hourlyTotal, oneOffTotal, perYear, deadlineMins, chosen, rows: [{ index, name, spend, rtoMins, rpoMins, lateMins, missCost, meetsDeadline: true|false|null, perOutage, annual, avoided, net }] }`. `meetsDeadline` is null when no deadline is set; `net` and `avoided` are null on row 0; `chosen` is the case's `chosen` clamped into range.
  - `agreement(c: Case, calc: Calc): { heading, recovery, data, remaining, warning, missed }` — strings except `missed` (boolean, the chosen option misses a set deadline) and `warning` (a string, or null).
  - `toText(c: Case, calc: Calc): string` — plain text for pasting into an email.
  - `blankCase(today: 'YYYY-MM-DD'): Case` and `exampleCase(today): Case` (the order-processing example below).
- Consumes: nothing.

The example case (use these exact values, they are pinned by tests): name "Order processing system", prepared by "IT Manager"; hourly lines "Lost orders and sales" £2,400 and "Idle staff (12 people at £18)" £216; one-off lines "Recovery overtime and engineers" £1,500 and "Customer service credits" £5,000; data £350 an hour; risk medium; deadline 8 hours; missOnce £10,000; missPerHour £1,000. Options: "Today: nightly backup, same site" £0, RTO 72 hours, RPO 24 hours; "Offsite backup and a tested restore" £4,000, RTO 24 hours, RPO 24 hours; "Replicated warm standby" £18,000, RTO 2 hours, RPO 15 minutes. Chosen: 2.

- [ ] **Step 1: Write the failing tests and the test page**

`tests/downtime/tests.html` mirrors `tests/hours-planner/tests.html` (heading "Downtime calculator tests", loads `../hours-planner/harness.js`, then `../../tools/downtime-calculator/dt-engine.js`, `dt-store.js`, `engine-tests.js`, `store-tests.js`, then `HP_TEST.finish()`). In `engine-tests.js` write these tests (use `HP_TEST.test` and `eq`; compare money after `Math.round`):
  - `parseAmount`: `''`→0; `'1,500'`→1500; `'£2,400.50'`→2400.5; `'-5'`, `'abc'`, `'1.234'`, `'1000000001'`→null; `'1000000000'`→1000000000.
  - `parseTime`: `('15','min')`→`{mins:15,unit:'min'}`; `('1.5','h')`→mins 90; `('2','d')`→2880; `('','h')`→mins 0; `('-1','h')`, `('abc','h')`, `('366','d')`, `('1','weeks')`→null; `('365','d')`→525600.
  - `formatDuration`: 0→"0 minutes", 1→"1 minute", 15→"15 minutes", 60→"1 hour", 90→"1.5 hours", 120→"2 hours", 2880→"2 days", 3840→"2.7 days". `formatMoney(1234.6)`→"£1,235", `formatMoney(-50)`→"−£50".
  - `calcCase(exampleCase)`: hourlyTotal 2616, oneOffTotal 6500; row 0 lateMins 3840, missCost 74000, perOutage 277252, annual 92417 (rounded), net null; row 1 perOutage 103684, annual 34561, avoided 57856, net 53856; row 2 perOutage 11819.5, annual 3940 (rounded), net 70478 (rounded), meetsDeadline true; rows 0 and 1 meetsDeadline false.
  - No deadline (deadline mins 0): every row has lateMins 0, missCost 0, meetsDeadline null, and row 0 perOutage 203252 (the example without the miss cost).
  - RTO exactly 480 minutes against an 8-hour deadline meets it (lateMins 0, meetsDeadline true); 481 minutes is 1 minute late with missCost `missOnce + (1/60) × missPerHour`.
  - An option with a worse RTO than Today has a negative `net`. `chosen` of 99 or -1 is clamped to a valid index.
  - `agreement` for the example (chosen 2): `missed` false, `recovery` contains "2 hours" and "8 hours", `data` contains "15 minutes", `remaining` contains "£11,820" and "£3,940", `warning` null. With chosen 1: `missed` true and `recovery` contains "16 hours later". With chosen 0: `warning` null. With an option whose spend (say £100,000) exceeds the exposure it removes: `warning` contains "costs more".
  - `toText(exampleCase)` contains the system name, "£2,616", every option name, and "Option being agreed" is not in it (it is a screen control only).
  - `RISK` has the four keys with perYear 0.1, 1/3, 1, 2.

- [ ] **Step 2: Run to verify they fail**

Run: start the preview server (`mcp__Claude_Browser__preview_start` with name `nick-williams-portfolio-v2`) and open `http://localhost:8952/tests/downtime/tests.html`.
Expected: the page loads and reports failures because `window.DowntimeEngine` is missing (tests throw "engine not loaded"). A blank or "Running…" summary means a script path is wrong; fix that first.

- [ ] **Step 3: Implement `tools/downtime-calculator/dt-engine.js`** to the signatures above, as a single IIFE assigning `window.DowntimeEngine`. Wording guidance for `agreement()`: `heading` is `What you are agreeing to by spending £X a year`; `recovery` states the chosen RTO and, when a deadline is set, either "inside the N the business needs" or "N later than the M the business needs"; `data` states the RPO as work that would have to be re-done; `remaining` states the chosen option's cost per outage (and "down from £X today" when it is not Today), the risk label and its text, and the yearly exposure the business is accepting; `warning` is a sentence containing "costs more" when the chosen option is not Today and `net < 0`.

- [ ] **Step 4: Run the tests**

Run: reload `http://localhost:8952/tests/downtime/tests.html` (the store tests are not written yet, so `dt-store.js` and `store-tests.js` load as 404s; that is expected until Task 2, but create empty placeholder files for both now so the page runs cleanly).
Expected: all engine tests pass, `0 failed`.

- [ ] **Step 5: Commit**

```bash
git add tools/downtime-calculator/dt-engine.js tools/downtime-calculator/dt-store.js tests/downtime
git commit -m "Downtime calculator: engine and its tests"
```

---

### Task 2: Store

**Files:**
- Create: `tools/downtime-calculator/dt-store.js` (replace the placeholder), `tests/downtime/store-tests.js` (replace the placeholder)

**Interfaces:**
- Consumes: `DowntimeEngine.LIMITS`, `RISK`, `blankCase`, `exampleCase` (Task 1).
- Produces, on `window.DowntimeStore`: `KEY`, `uid(prefix): string`, `empty(): State`, `cleanCase(raw: any, today?: string): Case | null`, `fromJSON(text: string): State` (throws an `Error` with a plain-English message), `toJSON(state: State): string`, `load(): State`, `save(state: State): boolean`.

- [ ] **Step 1: Write the failing tests** in `store-tests.js`:
  - A state holding the example case round-trips unchanged through `toJSON` then `fromJSON`.
  - `fromJSON` throws for non-JSON text, for `version: 2`, and for a top level that is an array or has no `cases` array.
  - Cases that are not objects, or have no string `id`, are dropped; duplicate ids keep the first.
  - A line with a negative or non-numeric amount is dropped; 13 hourly lines are cut to 12; 7 options are cut to 6; labels and names are trimmed and cut to 80 characters.
  - A case with no options, or whose first option is not "Today" shaped, is given a Today option first (name "Today", spend 0, RTO and RPO 0); the first option's spend is forced to 0 even when the file says 5000.
  - An unknown `risk` becomes `'medium'`; `chosen` out of range becomes 0; a bad `unit` becomes `'h'`; a time over 365 days is dropped to 0.
  - `current` pointing at a case that does not exist becomes the first case's id (or `''` when there are none).
  - `load()` returns the empty state for empty or corrupt storage, and `save` then `load` round-trips (restore the stored value afterwards, as the hours planner's test does).
  - `save` returns `false` when `localStorage.setItem` throws (temporarily replace `Storage.prototype.setItem` and restore it in `finally`).
  - `uid('c')` gives distinct ids starting with `c_`.
  - A name of `<b>x</b> "q"` survives `toJSON`/`fromJSON` unchanged.

- [ ] **Step 2: Run to verify they fail** — reload the test page. Expected: the new tests fail ("store not loaded" style errors); the engine tests still pass.

- [ ] **Step 3: Implement `dt-store.js`** to the signatures above, following the cleaning style of `tools/hours-planner/hp-store.js` (validate shape, throw on a wrong top level, silently drop bad parts). `exampleCase` and `blankCase` come from the engine; the store only cleans and persists.

- [ ] **Step 4: Run the tests** — reload. Expected: everything passes, `0 failed`.

- [ ] **Step 5: Commit**

```bash
git add tools/downtime-calculator/dt-store.js tests/downtime/store-tests.js
git commit -m "Downtime calculator: storage, cleaning and import rules"
```

---

### Task 3: The page: inputs and sheet

**Files:**
- Create: `tools/downtime-calculator/index.html`, `tools/downtime-calculator/dt.css`, `tools/downtime-calculator/dt.js`

**Interfaces:**
- Consumes: `DowntimeEngine` (Task 1), `DowntimeStore` (Task 2).
- Produces: `window.DowntimePage = { state(): State, setState(s), render() }` as a test hook.

`index.html` follows `tools/hours-planner/index.html` (same head, topbar, footer, scripts: `../shared/main.js`, then the three tool scripts), with the canonical URL, title and page copy from Global Constraints, an intro (`eyebrow`, `h1`, `lede`), the `#case-bar` area (Task 4), the two-column area (`#inputs` and the print sheet `#sheet`), and an "What this does, and what it can't" section covering the non-goals and the risk table.

- [ ] **Step 1: Build the page.** `dt.js` renders from the current case (the first saved case, or a fresh `blankCase` when none exists, saved on first edit). Inputs, in the order of the prototype: The system (name, prepared by, date); What an hour of downtime costs (lines, add and remove); Costs that hit once per outage (lines); Data and risk (cost of each hour of data lost; risk dropdown showing label and text); Must be back by (number and unit, extra cost if missed, plus each hour late); Options (name; extra spend; RTO and RPO each as a number plus a unit dropdown; option 0 labelled "Today" with spend disabled; add and remove for the others; cap 6). Money fields use `parseAmount`, time fields `parseTime`; an invalid entry shows a plain message beside the field (`role="alert"` text, linked with `aria-describedby`) and leaves the case at its last good value. Typing never rebuilds the field being typed in (rebuild lists only on add or remove). Every label is a real `<label>`. The sheet is rebuilt on every change, using only `textContent` and element creation, never `innerHTML` with user text.

- [ ] **Step 2: The sheet.** In the order of the design: title, prepared-by line, the three headline figures, the deadline sentence (only when set), the options table (extra spend, RTO, RPO, exposure a year, net benefit with green for positive and red for negative, a bar for yearly exposure, and "✓ meets deadline" in green or "✗ N late" in red under the RTO when a deadline is set), the screen-only "Option being agreed" picker (`no-print`), the closing panel from `DowntimeEngine.agreement` (bold the figures; show the `warning` and any `missed` text in red) with an "Agreed by (name and role)" line and a date line, and the footnote. Table headers use `scope="col"`.

- [ ] **Step 3: Save as you go.** Every change calls `DowntimeStore.save`; if it returns false show `<p class="dt-error" id="save-error" role="alert">` (copy: "This browser would not save your changes (site storage may be blocked or full). Use Back up to keep a copy before you close the page.") and hide it again on success.

- [ ] **Step 4: Verify in the browser** (`http://localhost:8952/tools/downtime-calculator/index.html`, with `?v=N` added after edits to beat caching):
  - Load the example by calling `DowntimePage.setState` with a state holding `DowntimeEngine.exampleCase(today)`. Expected: the sheet shows £2,616 an hour, £277,252 per outage today, £92,417 a year; row 1 "✗ 16 hours late" and row 2 "✓ meets deadline"; the closing panel reads "£18,000 a year" with "inside the 8 hours".
  - Set the deadline to 0. Expected: the deadline sentence and every ✓/✗ disappear and the headline falls to £203,252 per outage.
  - Type `<b>x</b><script>window.__x=1</script>` into the system name and an option name. Expected: shown as literal text on the sheet and `window.__x` stays undefined.
  - Type `abc` into an amount, `-5` into a time, `1.5` hours. Expected: messages for the first two, the last accepted as 90 minutes.
  - Read the console. Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add tools/downtime-calculator
git commit -m "Downtime calculator: page, inputs and sheet"
```

---

### Task 4: Cases, example, backup, import and copy

**Files:**
- Modify: `tools/downtime-calculator/index.html`, `tools/downtime-calculator/dt.js`, `tools/downtime-calculator/dt.css`

**Interfaces:**
- Consumes: Task 1 to 3.
- Produces: nothing new on the public surface.

- [ ] **Step 1: The case bar** (`no-print`): a dropdown of saved cases by name, and buttons New, Duplicate, Rename, Delete, Back up, Import, Print, Copy as text. New makes a `blankCase` named "New system" and selects it. Duplicate copies the current case with fresh `uid`s and the name plus " (copy)". Rename and the system-name field stay in step. Delete asks first ("Delete <name>? This can't be undone.") and then selects the next remaining case, or shows the empty state.

- [ ] **Step 2: The empty state** (no saved cases): replaces the two-column area with a short message and two buttons, "Start a new system" and "Open the example". The example is added as a normal saved case (from `exampleCase(today)`), editable and deletable.

- [ ] **Step 3: Back up and Import.** Back up downloads `downtime-backup-<today>.json` from `toJSON`. Import reads a file, runs `fromJSON` (alert the plain-English error on failure and change nothing), and when anything is already saved asks "Replace the N saved system(s) with the M in this file?" before replacing. Copy as text writes `toText` to the clipboard (fall back to selecting it in a prompt-free textarea if `navigator.clipboard` is unavailable) and confirms with a short "Copied" status message that is announced politely.

- [ ] **Step 4: Verify in the browser:**
  - Start from empty storage. Expected: the empty state; "Open the example" creates a case and shows the sheet; New adds a second; Duplicate adds a third named "… (copy)" that edits independently of the original.
  - Delete the case on screen: a confirm appears; accepting selects another case; deleting the last one returns to the empty state with no console error.
  - Back up, then import that file into empty storage and into a populated one (stub `window.confirm` to record the message and return false first: expected the stored data is unchanged, then true: replaced).
  - Import a file containing version 2, a bare array, and a case with 20 lines, a negative amount and no Today option. Expected: the first two alert and change nothing; the third is imported cleaned.
  - Put `<b>x</b>` in a name, copy as text, back up and import. Expected: literal text throughout.
  - Reload the page. Expected: the cases and the current selection persist.

- [ ] **Step 5: Commit**

```bash
git add tools/downtime-calculator
git commit -m "Downtime calculator: saved cases, example, backup, import and copy"
```

---

### Task 5: Print layout and polish

**Files:**
- Modify: `tools/downtime-calculator/dt.css`, `tools/downtime-calculator/index.html` (only if the checks below need it)

- [ ] **Step 1: Print stylesheet.** `@page { size: A4 portrait; margin: 14mm; }`; hide `.no-print`, the topbar, the footer and the inputs; show only the sheet at full width with no border; keep the closing panel together (`break-inside: avoid`); make red and green flags readable in black and white by keeping the "✓"/"✗" symbols and adding a bold weight to the red ones.

- [ ] **Step 2: Verify the fit by simulation** (real print freezes the headless browser): in the example case add a 4th option and two more cost lines in each list; copy the rules from the `@media print` blocks into a normal `<style>` (as was done for the hours planner), set the viewport to 698px wide (A4 portrait less margins at 96dpi), then measure. Expected: no horizontal overflow (`scrollWidth` equals the viewport width) and the sheet's height is under 1,000px (the printable page height). Also confirm the options table keeps its six columns without clipping at that width; if it clips, let the table wrap its option names or reduce its padding in print.

- [ ] **Step 3: Keyboard and screen-reader pass.** Tab through the whole page: every control is reachable, focus is visible, and after Delete, Duplicate or New the focus lands on the case dropdown. Run `read_page` and check the sheet table has headers, the risk dropdown is labelled, and error messages are exposed.

- [ ] **Step 4: Run the whole test page** one more time. Expected: all pass, `0 failed`.

- [ ] **Step 5: Commit**

```bash
git add tools/downtime-calculator
git commit -m "Downtime calculator: print layout and accessibility pass"
```

---

### Task 6: Ship it with the rest of the site

**Files:**
- Modify: `data/commands.json`, `tools/stageflow/js/data.js`, `README.md`, `index.html`
- Create: `posts/downtime-calculator-build-log.md`, `assets/images/screens/downtime-calculator.png`

- [ ] **Step 1: Palette, roadmap and README.** In `data/commands.json` add an "IT Ops tools" entry after the Email & DNS Health Checker: title "Downtime Cost and RTO/RPO Calculator", href `tools/downtime-calculator/`, `c: "it"`, a one-line desc and keywords (`downtime outage rto rpo disaster recovery backup business continuity risk cost`). In `tools/stageflow/js/data.js` remove the line `idea("Downtime cost and RTO/RPO calculator", CAT.it, "could", "backlog"),` and append `["Downtime cost and RTO/RPO calculator", CAT.it, 0]` to the `built` list. In `README.md` add `tests/downtime/` under the `tests/hours-planner/` line in the same format.

- [ ] **Step 2: The blog post** `posts/downtime-calculator-build-log.md`: front matter `title`, `date: 2026-12-09`, `category: Build log`, `readTime`, `excerpt`; about 450 words, plain and direct (see the my-writing-style skill: UK English, concrete, no gushing). It covers: what it does (one page per system; the cost of an outage, the options, the deadline, and the closing statement of the cover being agreed); the decisions (options typed in rather than invented benchmarks; a risk rating rather than a number of outages; a deadline that adds cost rather than hiding options); what it doesn't do (no reputational loss, no set-up costs, not a recovery plan, estimates only); how it was built (sums first, as tests; saved in the browser). Links to the tool use `../tools/downtime-calculator/`.

- [ ] **Step 3: Run the tests, then commit and push the tool and the post** so the page exists live.

```bash
git add data/commands.json tools/stageflow/js/data.js README.md posts/downtime-calculator-build-log.md tools/downtime-calculator tests/downtime
git commit -m "Downtime calculator: palette, roadmap, README and build-log post"
git push origin main
```
Ask the user before pushing if the instruction to push has not been given for this work.
Expected: the deploy run succeeds; `https://builtbynick.co.uk/tools/downtime-calculator/` returns 200, as does `/blog/downtime-calculator-build-log.html`, and the live sitemap lists the new tool.

- [ ] **Step 4: Screenshot and homepage card.** Open the live page, use "Open the example", capture 1100×720 of the sheet and inputs to `assets/images/screens/downtime-calculator.png` (as was done for the hours planner). In `index.html` add an `s12` card for the tool at the end of the IT chapter (copy the Email & DNS Health Checker card; tag "IT Ops"; image alt text describing the screenshot; text about turning a few estimates into a one-page case for the cost of downtime and the recovery spend), add a marquee item `<span class="mq-item" style="--c:var(--it)">Downtime Cost &amp; RTO/RPO Calculator</span>` after Email & DNS Health Checker, raise the stat from 16 to 17 (both the `data-count` and the text) and change the heading "Sixteen tools, all live." to "Seventeen tools, all live."

- [ ] **Step 5: Verify, commit and push.** Check the homepage locally: the card renders with its image, the marquee and stat are right, the palette finds the tool. Then:

```bash
git add index.html assets/images/screens/downtime-calculator.png
git commit -m "Portfolio: add the Downtime Cost and RTO/RPO Calculator card"
git push origin main
```
Expected: the deploy succeeds and the live card, its image (status 200, natural width 1100) and the palette entry work.

---

## Notes for the executor

- No local Node or Python. Tests are the browser test page; use the preview server named `nick-williams-portfolio-v2` (port 8952) and add `?v=N` to beat caching. Stop the server when done.
- `window.print()` freezes the headless browser; stub it when testing buttons, and check print layout by simulation as described.
- Commit trailer: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Pushing is outward-facing: Task 6 pushes to main. The user has told me to push this work only if they say so when handing over the plan; if not, stop before each push step and ask.
