---
title: Claude switched on in UK Copilot today: why default changes deserve a look
date: 2026-12-09
category: AI
readTime: 5
excerpt: From today, Microsoft 365 Copilot turns on Anthropic's Claude models for UK organisations that haven't chosen a setting. Here's what changed, why the data question matters, and the two-minute check every admin should make.
---

Today, Wednesday 9 December, a setting changed in a lot of UK Microsoft 365 tenants without anyone in those organisations touching it. From today, Microsoft 365 Copilot switches on Anthropic's Claude models for UK organisations whose administrators haven't already made a choice about them.

Microsoft gave notice of this a month ago. On 10 November it published a Message Center post (MC1546435, for anyone who wants to look it up) explaining the change, and [The Register covered it the same day](https://www.theregister.com/ai-and-ml/2026/11/10/microsoft-is-giving-claude-the-keys-to-uk-copilot-tenants-by-default/5308693) under the sub-headline that admins had until 9 December to review their settings. That date has now arrived.

I should be upfront that I'm not a neutral observer of the model itself. I use Claude every week, through Claude Code, to build the small tools on this site. But this post isn't about whether Claude is good or bad. It's about something I spent years dealing with in IT operations: a supplier changing a default, and whether anyone in the organisation noticed.

## What has actually changed

Copilot is Microsoft's AI assistant built into Word, Excel, Outlook, Teams and the rest of Microsoft 365. For some time now it hasn't relied only on one family of AI models. Microsoft also lets it use models from Anthropic, the company that makes Claude, and gives administrators a setting to decide who in the organisation can use them.

In most parts of the world, that setting was already on by default. The exceptions, according to The Register, were the European Union, the European Free Trade Association countries and the UK, where it started off. Today the UK exception ends for anyone who never made a choice.

The detail matters, so here it is in plain terms, based on the Message Center notice as [set out by MWPro](https://mwpro.co.uk/blog/2026/11/10/mc1546435-microsoft-copilot-enables-claude-models-by-default-in-the-uk-and-retires-limited-access-option/):

- If your organisation never made a selection, Claude is now enabled for all users.
- If you had chosen the in-between option that limited Claude to the Microsoft 365 apps only, that option is being retired and you move to all users as well.
- If you had deliberately chosen all users, specific users and groups, or no users, your choice is respected.

In other words, most organisations that had thought about it and made a choice are unaffected. The exception is the apps-only setting: an organisation that had thought about it and said "a little" has been moved to "everyone". And an organisation that never thought about it at all is now opted in.

## Why the data question matters

The reason this deserves a few minutes of attention isn't the model. It's where the data goes.

When Copilot uses Claude, Anthropic acts as what Microsoft calls a subprocessor. That's a third party that handles your data on Microsoft's behalf, under Microsoft's contract terms. The prompts your staff type, and the documents or emails Copilot pulls in to answer them, are part of that.

The Register reported that, according to Microsoft's own documentation, Anthropic processes this data in the United States, and that UK tenants aren't covered by Microsoft's EU Data Boundary, the commitment to keep European customers' data inside the EU. For plenty of organisations that will be perfectly acceptable. Lots of everyday cloud services already process data in the US.

But some organisations have made promises about this. They may have told customers their data stays in the UK or Europe. They may have a data protection impact assessment that was written before Claude was part of the picture, or contracts with clients in regulated sectors that list exactly which processors are allowed. For them, a new processor appearing by default is something the data protection lead needs to know about, whatever they decide in the end.

## The ops view: defaults are decisions

When I managed IT operations, one of the less glamorous parts of the job was reading supplier change notices. Microsoft 365 alone produces a steady stream of them, and most are minor: a button moves, a feature is renamed, an old setting is retired. It's very easy to start skimming.

The ones that really matter are the ones that change a default. A default is a decision someone else makes for you if you don't make it yourself. When a supplier flips one, the organisations most affected are often the ones least likely to notice, because the reason they never set it in the first place is that nobody owned the question.

This isn't a criticism of Microsoft. It gave a month's notice through the official channel, which is how this is supposed to work. The weak point is usually on the customer side. The Message Center sits in the admin centre, read by whoever has time that week, while the people who care about data location sit in a completely different part of the business. A notice like this needs to travel from one to the other, and in a lot of organisations there's no clear path for it.

The best change management I've seen treats supplier notices like incoming work rather than background noise. Someone reads them on a regular schedule, flags the few that touch security, data or cost, and sends those to a named owner with a date. It's dull, and it works.

## The practical takeaway

If you look after a Microsoft 365 tenant in the UK, here is the two-minute check. In the Microsoft 365 admin centre, go to Copilot, then Settings, then View all. Open the setting called "AI providers operating as Microsoft subprocessors" and choose Anthropic. [SharePoint Stuff has a step-by-step guide](https://sharepointstuff.com/2026/11/10/how-to-opt-out-of-claude-models-in-microsoft-365-copilot/) with screenshots. You'll need to be an AI Administrator or a Global Administrator to change it.

Today's date isn't a cliff edge. According to MWPro, admins can still turn Claude off at any time after 9 December. So make the choice on purpose. All users, specific users and groups, or no users are all reasonable answers, depending on your organisation. The only answer that isn't reasonable is not knowing which one you've got.

If you're not the admin, but you're the person responsible for data protection, contracts or compliance, it's worth asking your IT team a simple question this week: "Did we decide about Claude in Copilot, or did it decide for us?"

And if you're on the IT side yourself, it's a useful prompt to look at how supplier change notices reach the right people. This one came with a month's warning. The next one might not be so easy to spot.
