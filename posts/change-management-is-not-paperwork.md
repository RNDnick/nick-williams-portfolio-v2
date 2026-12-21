---
title: Change management isn't paperwork: what actually stops changes breaking things
date: 2026-12-21
category: IT
readTime: 6
excerpt: Most IT outages start with a change someone meant to make. Change management works when it focuses on judgement and recovery, not forms, and the usual advice gets several things wrong.
---

Most of the IT outages people remember weren't caused by hackers or hardware failure. They were caused by a change someone meant to make. Someone pushed an update, changed a setting or reconfigured part of the network, and it behaved differently in the real world from how it behaved in testing.

The best-known recent example is July 2024, when a faulty CrowdStrike security update crashed Windows machines around the world. Microsoft [estimated that 8.5 million devices were affected](https://blogs.microsoft.com/blog/2024/07/20/helping-our-customers-through-the-crowdstrike-outage/), and airlines, hospitals and broadcasters went down with them. Nobody broke in. A routine update was sent to everyone at once.

I spent years in IT operations, responsible for infrastructure and a service desk working against strict service levels. Change management was a large part of that job. My position is simple, and in places it goes against the textbook. Change management exists to protect the service, not to produce paperwork. Most organisations measure their process by how much gets recorded, when the real test is how much thinking it causes. Once a process loses sight of that, it starts to make things worse.

## The form doesn't make a change safe

In most organisations, change management means a ticket, a risk rating, a backout plan and approval from a Change Advisory Board (CAB), the regular meeting where planned changes are reviewed. All of that is reasonable. The problem is what people come to believe it does.

A CAB can't make a change safe. The people in the room rarely know the system as well as the engineer doing the work, and they're reviewing a summary, not the change itself. What a good CAB can do is spot clashes, such as two teams working on connected systems on the same night, and ask the awkward questions an engineer close to the work might not. Those are valuable. But if approval is treated as a guarantee, people stop thinking once they have it. The engineer relaxes because the board said yes. The board relaxes because the engineer filled in the form. Nobody actually owns the risk.

Responsibility for a change should sit with the person making it and the person who checked it. The process is there to make sure the right questions have been asked, not to spread the blame thinly enough that nobody feels it.

## Where the standard advice falls short

Most change management guidance is sound. Some of it is repeated so often that people stop noticing its limits.

**"Every change needs a rollback plan."** It's a good principle, but some changes can't be undone. Once a database has been converted to a new format, firmware has been flashed or data has been migrated and the old system switched off, going back is either impossible or a project in its own right. A backout section that says "restore from backup" usually means nobody has worked out how long that takes. For these changes, be honest. Plan how you'd fix forward if it goes wrong, and agree the point of no return before you reach it, not during it.

**"Rate the risk."** Risk scores drift downwards. When high-risk changes mean more meetings and more delay, people learn to make their changes sound low-risk. Within a short time, nearly everything is "low", and the rating tells you nothing. The question that matters isn't how risky the change is. It's what happens to users if it goes wrong, and how quickly you'd find out.

**"Freeze changes over busy periods."** I'm in favour of change freezes. I wrote recently about how [National Highways lifts roadworks for Christmas](/blog/christmas-roadworks-lifted-change-freeze.html) on the same principle. But a freeze doesn't remove risk. It moves it. Everything held back in December goes in during the first fortnight of January, often all at once, while people are still catching up. Without a plan for the thaw, the freeze just stores up the risk until January.

## Small and frequent beats big and rare

This is the part many traditional IT departments find hardest to accept. The instinct after a bad change is to slow down: more approvals, longer lead times, fewer and bigger release windows. It feels safer, but it usually isn't.

When changes are rare, each one bundles many smaller changes together, so more can go wrong and it's harder to tell which part caused the problem. The team gets less practice, too. Something you do twice a year is something you're never quite fluent at. Years of research by Google's DevOps Research and Assessment programme, [known as DORA](https://dora.dev/), have found that teams who change their systems more often tend to have lower change failure rates, not higher ones. Speed and stability go together, because small changes are easier to test, easier to understand and easier to reverse.

That doesn't mean letting everyone change anything whenever they like. It means sorting changes by how well you understand them. Routine, well-tested changes, such as a standard patch or adding a user to a group, should become "standard changes": approved once, written down and done without a meeting every time. That frees up the CAB's attention for the changes that are genuinely new or unusual, which is where its judgement is actually worth something.

Driving lorries for a living has reinforced this for me. Every shift starts with a walkaround check of the vehicle: tyres, lights, brakes, load, the lot. It takes a few minutes, it's the same every day, and it isn't there because drivers are careless. It's there because routine is exactly when people stop looking. A good standard change works the same way. It's a short, fixed set of checks, done every time by the person doing the work, not a committee reviewing it after the event.

## What a good change actually looks like

Strip away the templates and a well-managed change comes down to a handful of things.

You know what "done" looks like before you start. Not "the update installed", but "users can log in, email is flowing and the overnight jobs ran". You check those things straight afterwards, rather than waiting for the service desk to tell you.

You think about the people, not just the system. Who's affected, when are they busiest, and who needs to know before it happens rather than after? I've always thought a short message sent the day before earns more goodwill than any amount of explaining afterwards.

Above all, you tell the service desk. This is the most overlooked step in change management, and having run a service desk I'd put it near the top of the list. The desk is your early warning system. When a change misbehaves, the first sign is rarely an alert. It's a handful of calls from users saying something feels wrong. If the analysts know a change went in last night, they connect those calls in minutes. If they don't, each call is logged as a separate fault, and hours can pass before anyone spots the pattern.

You've tested the way back, or you've honestly admitted there isn't one. You roll out gradually where you can, to a small group first, so that a bad change hurts a few people rather than everyone. And when something does go wrong, you review it without looking for someone to blame. People who fear blame hide near misses, and near misses are the cheapest lessons you'll ever get.

None of this is complicated. The difficulty is keeping it going when everyone is busy and the form feels like enough.

## A practical takeaway

If you approve, plan or carry out changes, try asking three questions of the next one, whatever the paperwork says. How will we know, within minutes, whether this has worked? What will users notice if it hasn't? And if we can't undo it, what's our plan for fixing it forward?

If those questions have clear answers, the change is probably in good shape. If they don't, no number of approvals will make up for it.

If you lead a team, judge your change process by one test. Does it make people think harder about their changes, or just write more about them? The first kind keeps systems running. The second only produces paperwork.
