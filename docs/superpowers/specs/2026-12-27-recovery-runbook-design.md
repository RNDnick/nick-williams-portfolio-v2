# Recovery Runbook: design

Date: 2026-12-27. Status: approved and built 2026-12-27.

## Intent and why

The Downtime Cost and RTO/RPO Calculator makes the case for recovery spend before a failure. This is its partner: the plan a well-run IT team prepares, rehearses, and then follows when power, a server or a disk fails.

Decided by Nick: it is for teams that plan ahead, and it should show visitors how a prepared IT manager thinks. The tone is calm and competent, never "help, everything is down".

## What the user sees

1. **Plan.** List the systems. Each has an owner, what it depends on, expected restore time, RTO, where the backup is, restart steps, and a "prove it works" check written from the user's side ("a user can log in", not "the server is on"). Systems and RTOs can be pulled in from the Downtime Calculator when it has been used in the same browser.
2. **Restart order.** Worked out from the dependencies and shown in waves. Each system shows its earliest finish time against its RTO, so a target that cannot be met is visible on an ordinary day.
3. **Readiness.** A short list of gaps: no owner, no proof check, no backup location, never rehearsed, last rehearsed over 12 months ago, RTO not achievable.
4. **Run.** Choose Rehearsal or Real incident, then power, server or disk failure.
   - Power: every system is in scope.
   - Server or disk: pick what failed. Scope is that system plus everything that depends on it.
   - Each type opens with a few safety checks (for a disk: confirm which disk, confirm the backup is readable, do so before any rebuild).
   - Start, restored and proved are timestamped per system. A system cannot start until those it depends on are proved, unless the user overrides with a reason, which is logged.
   - Free-text notes can be added to the timeline.
5. **Report.** Timeline, actual time against expected and RTO, data-loss window, overrides, notes and follow-up actions. Print or copy as text. After a run, the user can accept the measured times into the plan.

## Rules that matter

- Order comes from dependencies only. Circular dependencies are named and block the order until fixed.
- Two totals are shown: "enough people to work in parallel" (longest dependency chain) and "one person" (sum of times). The page says real recoveries fall between the two.
- The RTO clock starts at the time of failure, which the user can set earlier than the time they pressed Start.
- A rehearsal is clearly marked on screen and in its report, and only completed runs count as rehearsed.
- An active run survives a page refresh.

Worked example, used for the demo and the tests: network 15 min, storage 20, virtual hosts 15, domain controller and DNS 10, then both email 10 and database 25, then order system 15 (needs the database). Longest chain 100 minutes; one person 110. The order system's 90-minute RTO is missed by 10 minutes, and the tool says so.

## Working when the site is not reachable

- **Print pack:** the full plan on paper, with tick boxes and space for times.
- **Emergency copy:** a single downloaded HTML file holding the plan and the Run screen, which opens with no internet connection. The page prompts for a fresh copy when the plan has changed since the last download.

## Non-goals

- Monitoring, alerts, accounts, or sharing a live run between people.
- Vendor-specific rebuild commands or RAID advice beyond the safety checks. Follow the supplier's instructions.
- Storing passwords. The page says to record where credentials are kept, never the credentials.

## Anti-goals

- A green "you're ready" badge. It lists gaps; it does not certify anyone.
- Invented typical times. Every duration is the user's estimate or a measured run.

## Approaches

- **A. Plan, rehearse, run in one tool (chosen in outline by Nick's steer towards planning ahead).** The rehearsal feeds real times back into the plan. The largest of the three to build.
- **B. Plan builder with a printout only.** Quicker, but loses the timings and the report, which are the parts that show experience.
- **C. Incident checklist only.** Aimed at people with no plan. Rejected by Nick.

## How it is built

- Static HTML, CSS and vanilla JS at `tools/recovery-runbook/`, using `tools/shared/`. Same split as the Downtime Calculator: `rr-engine.js` (order, times, scope, readiness, report figures; pure functions), `rr-store.js` (localStorage key `nw-recovery-runbook-v1`, backup and import), `rr.js` (page), `rr.css`.
- The Downtime Calculator's saved data is read only, and never changed.
- Engine and store tests come first, in `tests/recovery-runbook/`.
- Finishing: `?example` mode, home page card and screenshot, `data/commands.json` entry, and a build-log blog post. Nothing is pushed until Nick has seen it.
