---
title: "The app is down, but can customers still bank? Lessons from TSB"
date: 2027-01-01
category: IT
readTime: 5
excerpt: TSB's app and online banking went down two days before New Year, and the useful question is what customers could still do.
---

On Wednesday 30 December, TSB's internet and mobile banking stopped working. The bank's message was short: the services were [unavailable due to an operational issue](https://uk.finance.yahoo.com/news/tsb-down-bank-hit-outage-103639696.html), it was sorry, and it was working to fix them. By around midday [the services were back](https://www.newshub.co.uk/economy/2026/12/30/tsb-online-and-app-banking-restored-after-outage/), and TSB said staff had been available to help over the phone and in branch as usual.

At the time of writing, I have not seen a published cause, so I am not going to guess at one. Reports on the outage tracker Downdetector reached around 700, and [at least one account](https://www.thecomet.net/news/26855851.tsb-online-banking-customers-report-issues/) suggests problems were being flagged late the previous evening. TSB has more than five million customers.

A few hours without an app may sound minor. I don't think it is, and the reason says a lot about how all of us should judge whether a service is working.

## A system is not a service

IT teams tend to describe the world in systems. The web platform is up or down. The app is responding or it isn't. That is a reasonable way to fix things, but a poor way to understand the harm.

A customer does not want an app. They want to check whether their wages have landed, move money before a bill goes out, or pay someone who has just finished a job for them. The app is simply how most of us now do that. When it stops, the question that matters is whether the job can still be done some other way, quickly enough.

UK financial regulators have moved in this direction. Under the Financial Conduct Authority's [operational resilience rules](https://www.fca.org.uk/node/42956), firms in scope have to identify their important business services, decide how much disruption to each one is tolerable, and be able to stay within that limit. The deadline for doing so was 31 March 2025. I think that is the right way round, and any organisation can borrow the idea, regulated or not. Start with what people need to do, then work backwards to the technology.

## A fallback only counts if it can take the load

Phone and branch banking stayed open, which is a good thing. It is also where I would ask harder questions of any business, not just a bank.

A fallback that exists on paper is not the same as one that works when everyone arrives at once. If most customers normally help themselves on a phone screen, the call centre is staffed for the few who don't. Move even a small share of five million people onto the telephone and the queue becomes its own outage. Branches have the same limit, and they are not on every high street.

Driving lorries has made this very plain to me. A diversion is only a diversion if the vehicle in question can use it. A route with a low bridge or a tight village corner is fine for cars and useless for a 44-tonne artic. It looks like an alternative on the map and fails the moment it is needed.

So the standard advice to "have a backup channel" stops too early. The backup needs a number attached to it. How many people can it serve in an hour? Which tasks can it handle, and which can only be done in the app? Has anyone tried it on a busy day? If the honest answer is that nobody knows, what you have is a hope.

## Say what still works

"Operational issue" is the sort of phrase that gets written in the first hour, when nobody knows the cause and nobody wants to say something they will have to take back. From years running IT operations I have a lot of sympathy for that. The first message should go out early, and it should not speculate.

But a holding line can be honest about the cause and still be useful about everything else. The customer's next question is rarely "what broke?" It is "can I still pay, can I still get cash, what happens to the payment due today, and when will you tell me more?" Those can often be answered long before the fault is understood.

Cards, cash machines, standing orders and phone banking may or may not be affected. Say which. If you don't yet know, say that too, and give a time for the next update. My advice to any service desk or incident lead is to write that template now, on a quiet day, with the blanks marked. Nobody composes their best sentence while the phones are ringing.

## The week in between

This happened in the stretch between Christmas and New Year. I draw no conclusion about why, because there is no published cause. It is still a useful prompt. Holiday weeks often mean thinner cover, suppliers on reduced hours and the person who knows the system being on leave, while customers carry on needing their money.

Change freezes, where planned changes are paused over busy or lightly staffed periods, help with one source of trouble. They do nothing for an expired certificate, a full disk or a supplier's fault. A freeze is not a resilience plan. The holiday rota should say who makes decisions, who talks to customers and how to reach the supplier, and someone should have checked those numbers answer.

TSB has known a far more serious failure. In 2022 regulators [fined it £48.65 million](https://www.fca.org.uk/news/press-releases/tsb-fined-ps4865m-operational-resilience-failings) over a botched IT migration in 2018. That was a different event, and nothing suggests any link with this week. I mention it because the failings regulators identified were in risk management and governance, not only in the technology. That is worth remembering in any organisation that depends on systems it cannot afford to lose.

## What to do with this

If you run a service, pick the three things your customers or colleagues most need to do. For each, write down how they would do it if the main system were unavailable this morning, how many people that route could cope with, and what you would tell them in the first 30 minutes. Where you find a blank, that is your first job of the new year.

If you are simply a bank customer, keep a second way to pay that does not depend on the same bank or the same phone, and save your bank's telephone number somewhere you can find it without the app. It takes ten minutes, and the next outage will not give you notice.
