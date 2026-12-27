---
title: Power back, email still down: what Yahoo's Christmas Eve outage teaches
date: 2026-12-27
category: IT
readTime: 5
excerpt: A power failure at a Dublin data centre locked people out of Yahoo Mail on Christmas Eve. Getting the electricity back was only the start, and that's the part most recovery plans underestimate.
---

At about 7:45 on the morning of Christmas Eve, people across the UK started finding they couldn't get into their Yahoo Mail. Reports on the outage tracker Downdetector passed 6,000 during the morning. They had fallen to around 2,000 by 1pm, but [LBC reported](https://www.lbc.co.uk/article/yahoo-mail-outage-christmas-eve-5Hjdpsq_2/) that the problem was still going at 2:30pm. AOL and Sky email customers reported trouble too.

Yahoo blamed a power failure at a data centre in Dublin, run by another company. Its spokesperson told The Independent that ["power has been restored, and service is starting to recover"](https://www.howtogeek.com/yahoo-aol-mail-outages-christmas-eve-users-locked-out/). According to the same report, one outage tracker showed Yahoo down for about nine hours in all.

Look at that statement again. Power restored, service *starting* to recover. Most people would assume those are the same moment. Anyone who has worked in IT operations knows there can be a long and uncomfortable gap between them, and I think it's the most useful lesson here.

## The lights come on before the service does

When a building loses power, its computers don't politely finish what they're doing. They stop mid-sentence. When the electricity returns, somebody has to establish what survived, what was half-written and what order everything needs to start in.

The order matters. A mail system can't let you in until the system that checks passwords is running. That may depend on a database, which depends on storage, which depends on the network. Start them in the wrong order and you get a room full of healthy-looking machines that can't talk to each other. Then everyone who has been locked out tries to log in at once, and a system that's barely on its feet gets its busiest hour of the day.

Lorries have a small version of this. Turning the key doesn't mean you can pull away. The brakes run on compressed air, and if the pressure has dropped, you wait for it to build. The engine is running and the dashboard is lit, but you're not going anywhere yet.

Yahoo hasn't published a detailed account, so I can't say which of these things slowed its recovery. But the general point holds for any organisation. If your recovery plan ends at "power restored" or "servers back online", it stops before the hard part.

## Having a backup isn't the same as using one

The obvious reaction is that a company this size should have had a backup. It's a fair question, and "why did one building matter so much?" is the one I'd most like Yahoo to answer. But the standard advice, to have a second site, is less complete than it sounds.

Data centres are designed around the idea that mains power will fail. They have batteries to cover the first few minutes and generators to take over after that. Even so, the Uptime Institute, which studies these failures, says [power is still the leading cause of serious data centre outages](https://intelligence.uptimeinstitute.com/resource/annual-outage-analysis-2026). It points to the batteries, the generators and the switches between them as the main culprits. In other words, the trouble often lies in the equipment that was bought to prevent it.

That isn't really surprising. Backup equipment spends nearly all its life doing nothing, so its faults stay hidden until the one day you need it. The same goes for a second site. Unless you've moved real work across to it, on purpose, on an ordinary day, you don't know that it works. You know that you paid for it.

I understand why the full test gets postponed. It's disruptive, it carries some risk, and nobody gets thanked when it goes smoothly. But you're going to find out whether the backup works one way or another. It's better to find out on a quiet Tuesday with the right people in the room than on Christmas Eve with half of them on leave.

## You can outsource the building, not the blame

The data centre belonged to a third party, and Yahoo said so. That's useful information, and I'd rather a company explained the cause than hid behind "technical issues". But no customer has a contract with a building in Dublin. They have an email address, and it stopped working.

Using specialist suppliers is usually the right decision. The mistake is thinking the risk goes with the contract. Suppliers can promise a level of service and pay compensation if they miss it, but the credit note never covers what the outage did to your own customers. It's worth asking your suppliers what happens if one of their sites goes dark, and asking when they last proved it.

## A bad error message makes a bad day worse

One detail stood out to me from the service desk side. Some users weren't told that Yahoo was having problems. They were told their email address no longer existed.

There may be a simple technical explanation. If a login system can't reach its list of accounts, it can easily report "not found" when it should say "I can't check right now". To the person reading it, those are completely different messages. The first says your account, perhaps with twenty years of family email in it, has gone. The second says try again later.

It's the kind of message that sends people into a panic of password resets and searches for help, which is also when they're most likely to fall for a fake support page. Teams put a lot of effort into status pages and press statements. Far fewer check what their systems say on screen when something behind them is missing. For most users, that message is the only communication they'll ever see.

## A practical takeaway

If you use any free email service, take the hint and spend ten minutes on it this week. The National Cyber Security Centre calls your email [the most important account to protect](https://www.ncsc.gov.uk/collection/top-tips-for-staying-secure-online/protect-your-accounts), because it's used to reset the passwords for so many others. The same logic applies to losing access. Ask yourself what you couldn't do if your inbox vanished for a day. Keep tickets, bookings and important documents saved somewhere else as well, and where an account lets you add a phone number or a second email address for recovery, add one. If you do get locked out, check the news before you start resetting passwords.

If you look after systems for other people, ask three questions in January. If our main site lost power now, what order would we bring things back in, and is that written down somewhere we could read with the systems off? When did we last run real work on the backup? And what would our users see on their screens in the meantime?

Electricity coming back is a good moment, but it isn't the finish line. The outage is over when people can do what they came to do.

**A follow-up:** since writing this, I've built a free [Recovery Runbook](../tools/recovery-runbook/) for planning, rehearsing and timing that restart order. There's [a short post about it here](/blog/recovery-runbook-build-log.html).
