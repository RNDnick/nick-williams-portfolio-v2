# Downtime Cost and RTO/RPO Calculator: design

Roadmap item: "Downtime cost and RTO/RPO calculator" (StageFlow, IT, "could"). Slug `tools/downtime-calculator/`.

## Intent

A one-page business case for explaining downtime risk to the people who hold the budget. It says: "if this system goes down it costs £X an hour; here is what it would cost today; for £Y a year we could recover in this time and lose this much data, and this is the exposure that remains."

It is used between an IT Manager and an IT Director (or whoever approves the spend). The printed page ends with a plain statement of the level of cover the person approving the budget is agreeing to by spending that much. It is not a technical recovery plan and not a legal or insurance document.

## Goals

- One system per page, because costs and recovery options differ wildly between systems. Many systems can be saved and reopened.
- Turn a few estimates the user already knows into one printable page: cost per hour, cost of one serious outage today, cost per year at a stated risk, and a comparison of options.
- Options are typed in by the user (what the spend buys, as a yearly cost, an RTO and an RPO). The tool never claims to know what a given spend achieves.
- A "must be back by" deadline, with the extra cost of missing it included in every option's figures. Options that miss it are flagged in red, not hidden.
- Everything stays in the browser. Nothing is sent anywhere.

## Non-goals and anti-goals

- No built-in tiers or typical costs. Invented benchmarks presented as facts would make the page misleading.
- No sharing between users and no backend. Use Print (to PDF), Copy as text, and Back up / Import.
- No reputational or intangible loss, no discounting, no one-off set-up costs (the spend is a yearly figure, and the page says to spread set-up costs over the life of the kit), one currency (GBP).
- Not a recovery plan: it does not test or verify recovery. The page says targets are only met if recovery is tested.
- Anti-goal: a page that looks precise but rests on figures nobody supplied. Every number on the sheet traces to something the user typed, or to the risk table shown on the page.
- Not a signature form for the IT Manager and IT Director. The closing panel is addressed to the person approving the budget.

## The model

Inputs per system ("case"): name, prepared by, date; hourly cost lines (£ per hour of downtime); one-off cost lines (£ per outage, however long); cost of each hour of data lost; a risk rating; the deadline and what missing it costs; and the options.

Risk rating (fixed table, shown on the page, my proposal): Low = about once in 10 years (0.1 a year), Medium = about once in 3 years (1/3), High = about once a year (1), Very high = about twice a year (2).

Must be back by: a deadline (0 or blank means none), a one-off extra cost if missed, and an extra cost per hour late.

Options: the first is always "Today" (the current setup) with a locked extra spend of £0. Others have a name, extra spend per year, RTO and RPO. Up to 6 options.

For each option:
- late = max(0, RTO − deadline), only when a deadline is set
- missCost = 0 if late = 0, otherwise missOnce + hoursLate × missPerHour
- per outage = RTO(hours) × hourly + RPO(hours) × dataHour + oneOff + missCost
- exposure a year = per outage × yearly likelihood
- avoided = Today's exposure − this exposure
- net benefit = avoided − extra spend a year (shown for every option except Today, which is the baseline)

## The page

Left: the inputs. Right: the sheet, which is what is printed (A4 portrait).

The sheet shows, in order:
1. System name, prepared by, date.
2. Three figures: cost per hour, cost of a serious outage today, expected cost a year at the stated risk.
3. The deadline sentence, when one is set.
4. A table of every option: extra spend, RTO, RPO, exposure a year, net benefit. A bar for yearly exposure. Options that miss the deadline show "✗ N late" in red; those that meet it show "✓ meets deadline".
5. The option being agreed (a picker, not printed).
6. The closing panel: "What you are agreeing to by spending £X a year": recovery time against the deadline (red if missed), data that could be lost, what a serious outage would still cost, the yearly exposure the business is accepting at that risk, and a red note when the spend costs more each year than the exposure it removes. One line for "Agreed by (name and role)" and a date.
7. A footnote that these are estimates and that targets are only met if recovery is tested.

No extra wording about who bears the cost of a missed target.

## Behaviour decisions

- RTO, RPO and the deadline are entered as a number plus a unit (minutes, hours or days) and stored in minutes. 15 minutes is typed as 15 minutes, not 0.25 hours.
- Blank means 0. Negative, non-numeric or absurd values (money over £1,000,000,000 or a time over 365 days) are rejected with a plain message beside the field; the sheet keeps its last good figures.
- Names and labels are limited to 80 characters; a case holds up to 12 hourly lines, 12 one-off lines and 6 options. Text is placed in the page as text, never as HTML.
- Saved in the browser as a list of cases; New, Duplicate, Rename and Delete (with a confirm). A first visit shows an empty state offering "Start a new system" and "Open the example". The example is a normal saved case that can be edited or deleted.
- Back up downloads every case as JSON; Import validates and cleans it, keeps what is valid, and asks before replacing what is saved. A failure to save shows a visible message.
- Copy as text puts the sheet's key figures on the clipboard for pasting into an email or ticket.
- An option with a worse RTO or RPO than Today is allowed; its net benefit simply shows negative.

## Approaches considered

1. **Single page per system with a saved list (chosen).** Matches how it will be used, keeps one sheet per system, and reuses the pattern of the hours planner and the CIS invoice tool.
2. A whole-business dashboard of all systems on one sheet. Rejected: you ruled it out, since each system's costs differ too much to compare on one page.
3. A step-by-step wizard. Rejected: the person doing it needs to see the numbers move as they type.

How it is made: plain HTML, CSS and JavaScript on the shared tool styles, like the other tools. The sums live in a pure script (`dt-engine.js`) with browser-based tests (`tests/downtime/`), storage in `dt-store.js`, the page in `dt.js`.

## Also delivered with the tool

The palette entry, the StageFlow built-list entry (removing the idea), the README test line, a homepage card with a screenshot, and the build-log blog post, as for the other tools.

## Left to the builder

Visual details within the shared styles, exact wording of hints and error messages, the example data, and the exact layout of the print stylesheet, provided the sheet fits one A4 page in portrait for a case with 4 options and a few cost lines.

## Calls I made (for you to check)

- The four risk levels and their meanings (above).
- Extra spend is a yearly figure only.
- Units are minutes, hours or days.
- The cap of 6 options and 12 lines.
- Copy as text, in addition to Print.
- Slug and name: `downtime-calculator`, "Downtime Cost and RTO/RPO Calculator".
