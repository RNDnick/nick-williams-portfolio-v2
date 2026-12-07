# Drivers' Hours Rota Planner: design

Date: 2026-12-07. Status: draft for approval.

## Intent and why

Transport office planners need to lay out a one- or two-week rota so drivers know ahead of time what they will be doing, and need to know, while they build it, whether each driver can legally take each shift. Today that means working it out by hand from tachograph downloads and a spreadsheet. The tool shows, for every driver, what they have already driven in the past 7, 14 and 28 days and what the rules still allow, and it flags a shift the moment it would breach a limit.

The user (Nick Williams, an LGV driver and former IT operations manager) is building it as the next tool for his portfolio at builtbynick.co.uk, in the "Tools from the road" section. It is a **planner, not a legal record**. The tool is the next item on his StageFlow roadmap ("Drivers' hours planner").

## Goals

- A rota grid for one or two weeks, with drivers as rows and days as columns. Click a cell to set a shift or mark the day off.
- Past days sit on the same grid, so history and plan are one set of data. Rolling 7, 14 and 28 day driving totals count both.
- Rule checking as the rota is built: red for a breach (with the reason), amber for "legal but uses up something scarce", otherwise clear.
- A "who's free for this shift?" helper: enter a date, start, end and driving hours, and see every driver marked can take it, can take it with a warning, or cannot, with the reason. One click assigns the shift to the grid.
- Rota outputs for drivers: print one or two weeks for the notice board, a printable sheet per driver, CSV export.
- Backup and restore as a file.
- An `?example` mode with demo drivers and a few deliberate breaches, for screenshots and testing.

## Non-goals

- Importing tachograph downloads (not possible in a browser-only site). Hours are entered by hand.
- Sharing one live view between planners. Data lives in one browser. Export and import of a file is the only way to move it.
- Legal compliance. The tool is a planning aid and says so on the page.
- The 4.5-hour break rule (the existing Tachograph Break Calculator covers it), the 48-hour Working Time average (the WTD Calculator), and exemptions: multi-manning, ferry and train crossings, AETR specifics, and GB domestic rules for exempt vehicles.
- Accounts, a backend, notifications, driver-facing logins.
- Editing on a phone. Desktop first, readable on a tablet; on a phone it can scroll sideways.

## Anti-goals

- A rota showing no warnings that is actually illegal. When the tool is unsure, it warns (amber) rather than staying silent.
- False precision. Simplifications below are shown to the user, not hidden.
- Storing more personal data than needed. Names are labels only. A note says names are stored in this browser only.

## Constraints

- Static site on GitHub Pages: plain HTML, CSS and vanilla JS, no framework, no build step for the tool. No server, no database. State in `localStorage`.
- Lives in the v2 repo at `tools/hours-planner/` (`index.html`, `hp.js`, `hp.css`), using `tools/shared/style.css` and `tools/shared/main.js`, like the other tools. UK English. Canonical URL `https://builtbynick.co.uk/tools/hours-planner/`. Back-links are relative (`../../`).
- No local Node is installed. The rule engine is therefore written as pure functions exposed on `window.HoursPlanner`, and tested in the browser (as the Email and DNS checker is), against hand-worked cases.
- Storage key `nw-hours-planner-v1`. Dates use ISO strings and local time. Shifts are attributed to the day they start.

## Approaches considered

- **A. Week grid (chosen).** Drivers down the side, days across the top, click a cell to edit, totals at the end of each row, colour flags per cell. It is the fastest overview for building a rota across a team. Cost: many clicks for a driver with many days to fill, so a copy-last-week action is included.
- **B. Single-driver timeline.** Good for checking one person, poor for building a team rota. Rejected as the main screen.
- **C. Shifts first, then assign drivers.** Good for "who can cover this?", but does not produce a rota drivers can see. Rejected as the main screen. Its best idea, the availability check, is kept as the helper on top of A (chosen by the user: "A with the helper from C").

## Decisions made with the user

- Audience: office planners, not drivers.
- Data entry is manual (no tachograph import). No sharing between planners; no backend.
- Rules: the retained EU drivers' hours rules (Regulation 561/2006), as used by the existing Tachograph Break Calculator.
- One row per driver per day: start time, end time and total driving hours. Rest comes from the gaps between shifts. No break entry.
- Weekly rest is worked out from gaps of 24 hours or more, not marked by hand, with a "rest due by" warning.
- Rota length: one or two weeks, laid out ahead of time. Layout: grid plus helper.

## The rules (the builder should confirm these against GOV.UK guidance on GB and EU drivers' hours)

Shift = driver, date, start, end, driving minutes (and an optional note). End earlier than start means the shift finishes the next day. A "week" is Monday 00:00 to Sunday 24:00. A driver's shifts, sorted by start time, form a timeline.

Checks, each producing a breach (red) or a warning (amber), attached to the shift or day that causes it:

1. **Daily driving.** Up to 9 hours. 9 to 10 hours is an "extended" day, allowed at most twice per week (the third is a breach). Over 10 hours is a breach.
2. **Weekly driving.** Up to 56 hours per week.
3. **Fortnightly driving.** Up to 90 hours across any two consecutive weeks (fixed weeks).
4. **Daily rest.** Between consecutive shifts, for each 24-hour window starting at a shift's start, the rest in that window (from the end of the shift to the earlier of the next start or 24 hours after the window began) must be at least 11 hours. 9 to 11 hours counts as a reduced rest, allowed at most three times between two weekly rests (the fourth is a breach). Less than 9 hours is a breach. A gap of 24 hours or more is treated as a weekly rest instead.
5. **Weekly rest.** Every gap of 24 hours or more between shifts is a candidate weekly rest: 45 hours or more is regular, 24 to 45 hours is reduced. (Review call: because a mid-week day off also shows up as a 24 to 45 hour gap, each fixed week has one *designated* weekly rest, its longest gap of 24 hours or more that starts in that week.)
   - **Run limit.** A weekly rest must start no later than six 24-hour periods after the end of the previous one, so a run of shifts after a gap of 24 hours or more must reach the next gap of 24 hours or more within 144 hours of its first shift's start.
   - **Pairs of weeks.** For each pair of consecutive fixed weeks, the two designated weekly rests must be at least one regular plus either another regular or a reduced one. Two reduced designated rests in a row, or a week with none, is a breach. A reduced week next to a regular week is legal.
   - **Compensation note.** A reduced designated rest raises an amber note that the shortfall must be made up by the end of the third following week. A mid-week gap that is not the week's designated rest raises nothing.
6. **Warnings (amber, not breaches).** A shift that is legal but uses an extended day, a reduced daily rest, a reduced weekly rest, or leaves less than 2 hours of headroom to the weekly or fortnightly limit.

Data about shifts in the past and in the future are treated the same. The checks run across the whole timeline for each driver, so adding a shift in the middle can turn a later shift red.

Simplifications the page must state: shifts crossing midnight or a week boundary are attributed to the day they start; breaks are not tracked; split daily rests (3 + 9) are not modelled; exemptions are not modelled.

## Review calls (made by the designer after the builder check; the user can overrule)

- **Rolling totals are information only.** The 7, 14 and 28 day totals have no legal limit of their own, so they are shown as history with no limit beside them. All limits are checked against fixed Monday-to-Sunday weeks (56 hours) and pairs of consecutive fixed weeks (90 hours).
- **The fortnight column.** In a one-week view it shows this week plus the previous week, against 90. In a two-week view it shows the pair, against 90. The engine checks every pair of consecutive weeks that has data, so a breach between the previous week and the first visible week still flags.
- **One shift per driver per day.** The cell holds one shift (or is blank, or labelled off). Two shifts that overlap are not possible; a night shift running into the next day is checked against the next day's shift for overlap and rest. Assigning from the helper onto an occupied cell asks before replacing it.
- **Times** use the browser's local time and real timestamps for gaps; daylight-saving changes are not specially handled and the page does not claim to be exact to the hour on those nights.
- **`?example` data** lives in memory only and is never written to storage, so a real rota is never overwritten by demo data.
- **Blank, off and the edges of the data** are covered in the next section (the user decided: blank counts as rest).

## Blank cells and "off" (decided by the user)

- **A blank day is a rest day, past or future.** The user's reasoning: once the rota is populated, any blank day is automatically a rest day. So the engine treats every day with no shift as rest, and rest gaps come purely from the shifts either side. There is no "unknown" state and no hatching.
- **"Off"** is only a label a planner can set so a day is visibly marked off rather than empty. It has no effect on the checks. It exists for readability on the printed rota ("OFF" against a blank).
- **Start of a driver's data.** Before a driver's first shift the engine assumes a regular weekly rest has just ended (nothing earlier counts), which is optimistic.
- **The trade-off, stated honestly on the page.** Because blanks count as rest, a driver whose history has not been entered looks fresh. The tool therefore shows a plain grey note against a driver with no shifts at all in the 14 days before the date being looked at ("no hours entered in the last 14 days, so totals assume none worked"). It is an information note, not a warning, and the helper shows it beside such a driver, so a result is never presented without it. The page says the tool is only as good as the history entered and recommends entering at least the last two weeks per driver (four for the 28-day totals). A copy-last-week action makes that quicker.

## The screens

- **Rota (home).** Toolbar: previous and next period, "today", one-week or two-week toggle, copy this week to next week, Print, Export, who's free. Grid as in the sketch. Each row ends with that week's driving total against 56, and the fortnight total against 90. The first column shows the driver's name and a small "7 / 14 / 28 day" total (as at today, or as at the first visible day). Clicking a cell opens an editor (start, end, driving hours, note, remove, "mark as day off"). Flags are shown as colour plus an icon or text, not colour alone, with the reason in the cell tooltip and in a "problems" list under the grid, grouped by driver.
- **Drivers.** Add, rename and remove drivers; reorder. Removing a driver asks for confirmation and says what will be deleted.
- **Who's free?** A panel on the Rota screen. Inputs: date, start, end, driving hours. Output: every driver listed as can take it (green), can take it with a warning (amber), or cannot (red), with reasons. Method: put the proposed shift into each driver's timeline temporarily and run the checks, then report only new problems the shift causes (including problems it causes for already-planned later shifts). An "Assign" button places the shift in that driver's cell.
- **Outputs.** Print: rota for the visible period (landscape, one or two weeks) and a per-driver sheet (their shifts for the visible period, in a clear list for handing out). CSV: one row per shift. Backup: download and import a JSON file; importing asks before it replaces existing data.
- Footer disclaimer: a planning aid, not a legal record, with the non-goals stated plainly.

Sketch of the grid:

```
              Mon      Tue      Wed      Thu      Fri      Sat   Sun    Week/56h   Fortnight/90h
J. Smith      06-15    06-16    off      05-14    06-15    off   off    38h        71h
              8h       9h                8h       8h
A. Patel      07-17    07-18    07-18    ...                                52h !     88h
              9h       10h !
```

## Portfolio changes that are in scope

- The card in the "Tools from the road" section (a wide sideways card like the Email and DNS checker), a screenshot at `assets/images/screens/hours-planner.png` captured from `?example`, a palette entry in `data/commands.json`, a marquee item, and the "tools built" count and heading updated.
- A build-log blog post in `posts/` written at the same time (standing request).
- StageFlow: the "Drivers' hours planner" idea in `tools/stageflow/js/data.js` becomes a built, done item, as was done for the other tools.
- README mentions as needed.

## Left to the builder

- Visual design inside the established tool styling; exact colours, icons, spacing and the cell editor interaction.
- The data model details and code structure, within the constraints above.
- Whether the "rest due by" figures appear in the row, the cell or the problems list.
- The exact wording of messages, so long as each states the rule and the fix in plain English.
- Test cases for the rule engine (the builder should include cases for each rule, boundaries exactly on the limits, a shift crossing midnight, a gap of exactly 24 and 45 hours, and a shift added in the middle of a planned timeline).
