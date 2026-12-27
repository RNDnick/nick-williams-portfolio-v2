---
title: After the power comes back: building a recovery runbook
date: 2026-12-27
category: Build log
readTime: 3
excerpt: Yahoo's Christmas Eve outage showed how long the gap can be between power and service. This tool plans that gap, rehearses it and times it.
---

Earlier today I wrote about [Yahoo's Christmas Eve outage](/blog/power-back-email-still-down-yahoo-outage.html), and the gap between the power coming back and the email working. I ended with a question: if your main site lost power now, what order would you bring things back in, and could you read that plan with the systems off?

It seemed fair to offer some help with the answer. The [Recovery Runbook](../tools/recovery-runbook/) is a free tool for planning that gap, rehearsing it, and working through it when it happens for real.

## The order decides the time

You list your systems and say what each one needs first. The tool works out the restart order and how long the whole thing takes at best.

That often gives an uncomfortable answer. In the built-in example, the order system takes 15 minutes to restore and has a 90-minute target, which sounds easy. But it needs the database, which needs sign-in, which needs the servers, the storage and the network. The earliest it can be back is 100 minutes. Nobody has done anything wrong, and the target is still missed.

I'd much rather find that out on a quiet afternoon. A recovery target set for one system on its own, without looking at what sits underneath it, is a guess.

## Restored isn't the same as working

Each system has a proof check, written from the user's side. "The server is on" doesn't count. "A test email arrives and a reply gets out" does. During a run, the next system waits until the ones it relies on have been proved. You can start one early, but you have to say why, and the reason goes in the report.

## Rehearse it, then trust it

A rehearsal runs exactly like the real thing, against the clock. At the end you get a report with the timeline, what took longer than planned and which targets were met. You can then put the measured times into the plan, so it stops being a set of estimates.

It handles a power failure, a failed server or a failed disk, and each starts with a few checks to make before anyone touches anything.

## Keep it where the outage can't reach

A recovery plan stored on the server you're trying to recover isn't much use. You can print the whole plan with boxes to tick, or save an emergency copy: a single file that opens from a laptop or USB stick with no internet connection.

It won't replace your supplier's instructions, and it won't tell you you're "ready". It lists the gaps and leaves the judgement to you.

If you've already used the [Downtime Cost and RTO/RPO Calculator](../tools/downtime-calculator/) to make the case for recovery spending, the runbook can bring in those systems and targets. One shows what an outage would cost. The other helps you get out of it.

Open [the example](../tools/recovery-runbook/?example) to see it working, then try it with your own five most important systems.
