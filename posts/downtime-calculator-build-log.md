---
title: What does an outage cost? Building a downtime calculator
date: 2026-12-09
category: Build log
readTime: 5
excerpt: Turn a few estimates into a one-page case for what downtime costs and what recovery spend would buy.
---

Anyone who has asked for budget for backups or disaster recovery knows the question that comes back: "What happens if we don't?" The honest answer is usually a shrug and a story. The [Downtime Cost and RTO/RPO Calculator](../tools/downtime-calculator/) turns the story into a page of figures that an IT Manager and an IT Director can agree on.

## What it does

You work on one system at a time. Enter what an hour of downtime costs (lost sales, idle staff), the costs that land once however long the outage lasts (recovery overtime, customer credits), what each hour of lost data costs to re-do, and how likely a serious outage is. It then shows what an outage would cost today.

Next you add the options you are weighing up. Each has a yearly cost, a recovery time (RTO) and a data-loss limit (RPO). The sheet compares them and shows the exposure each one removes, minus what it costs. The last box on the page says what the person approving the budget is agreeing to for that spend: how fast the system is back, how much work could be lost, and the exposure that remains. Print it, or copy it as text for an email.

## The decisions

The options are typed in, not built in. I could have offered "bronze, silver and gold" tiers with typical costs, but those would be invented figures dressed up as facts. Every number on the sheet is one you supplied, apart from the risk table.

Risk is a rating, not a number of outages a year. Nobody knows that figure, but most people can say "low", "medium" or "high". Behind the scenes Medium means about once in three years, and the page says so.

There is also a "must be back by" deadline. Missing it adds its own cost, so an option that is cheap but too slow can look worse than it first seems. Options that miss the deadline are flagged in red rather than hidden, because the person choosing should see them.

## What it doesn't do

It doesn't put a figure on reputation or lost customers, and it doesn't handle one-off set-up costs: spread them over the life of the kit and enter a yearly figure. It isn't a recovery plan either. A recovery time is only a target until someone has tested the restore.

## How it was built

The sums came first, as tests, in a separate file. The example is checked to the pound: one outage on the example system costs £277,252 today and £11,820 with the best option. The page, the saving and the printing came after.

Everything stays in your browser. You can keep as many systems as you like, back them up to a file and import them elsewhere. Open [the calculator](../tools/downtime-calculator/) and choose the example to see it working.
