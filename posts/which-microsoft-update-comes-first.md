---
title: Which Microsoft update comes first? How Patch Planner came about
date: 2026-12-17
category: IT
readTime: 5
excerpt: December's Microsoft updates fixed 1,329 vulnerabilities. Here's how a question about where to start turned into a small tool for small IT teams.
---

Microsoft's December updates came out on Tuesday 8 December. Between them they dealt with [1,329 vulnerabilities, 811 of them in Windows](https://www.esecurityplanet.com/vulnerabilities/news-microsoft-december-2026-patch-tuesday/). Other counts differ, because they include different things, but nobody's count is small.

I saw someone on Reddit asking how other people decide what order to install them in. It's a good question, and for a small IT team it's a hard one. I talked it through with Claude, and by the end of the evening the first version of a tool called [Patch Planner](https://builtbynick.co.uk/tools/patch-planner/) was built. It's now live and free to use. This is how we got there.

## The what: a long list with no order

Each of those vulnerabilities has a CVE number, which is a public reference for a known security weakness. It works like a part number: it makes sure everyone is talking about the same thing, but it doesn't tell you how urgent it is.

Microsoft does give severity ratings, and they help. But "how bad would this be?" and "is anyone actively exploiting it?" are separate questions, and when time is short the second one matters more.

Then there's the other worry, which is that updates can cause problems of their own. The main Windows 11 update on 8 December has a [list of known issues](https://support.microsoft.com/help/5135566) on Microsoft's own page. One can make files synced through Autodesk Desktop Connector unreadable. Another stopped some PCs making calls over Bluetooth, which Microsoft fixed in a further update three days later. If your business runs on Autodesk drawings, you'd want to know about the first one before you pressed install.

A large organisation may have people whose whole job is weighing this up. In a small one, it's often somebody who also looks after the laptops, the phones and the printer.

## The where: what already exists

We started by checking whether somebody had already solved it, and to a fair extent they have. [PatchRank](https://pypi.org/project/patchrank/) and CVE Prioritizer are both free, and both rank vulnerabilities using real evidence of attacks. But they're Python tools that you run by typing commands, and what you get back is a ranked list of vulnerabilities. What I couldn't see was a simple web page that starts from what a small team actually runs and answers in terms of updates, because updates are what you install.

The information itself is public. Microsoft publishes a free security feed. CISA, the US cyber security agency, keeps a list of vulnerabilities known to be under attack. A scoring system called EPSS estimates the chance of each one being exploited in the next 30 days. And Microsoft's support pages list the known issues.

That last source caught us out. Microsoft's feed has a marker for updates with known issues, and the plan was to rely on it. When we tested it, it missed some. So the tool reads each support page instead, which is slower but more complete.

## The how: three groups and a reason

Claude did the searching and the testing, and the decisions were mine. You tick the Microsoft products you have and mark anything that can be reached from the internet. The tool then sorts the updates into three groups: Now, This week and Normal rollout. Each one comes with a reason in plain English, because an instruction without a reason is hard to defend when someone asks why their server has to restart at lunchtime.

Before designing any screens, we ran the rules against six months of real updates, from July to December. If nearly everything had landed in Now, the idea would have been useless. With 11 products ticked, the Now group ranged from none to 10 of 17 updates, depending on the month and the setup. So the rules do separate things.

December also taught us something. IIS, Microsoft's web server software, has a vulnerability that [attackers are already using](https://watchtowr.com/intelligence/microsoft-iis-cve-2026-105519-faq/). The fix came in an emergency update on 10 December, two days after the regular ones. A team that patched promptly on the 8th could reasonably think it had finished. So the tool always points to the newest security update, and for Windows it names the earlier one it replaces.

That vulnerability matters on machines acting as web servers, and much less on an ordinary laptop. So the tool also asks what your servers do. (It's a different one from [NemesIIS, which I wrote about last week](https://builtbynick.co.uk/blog/nemesiis-net-framework-flaw.html), although both involve IIS.)

The order can change during the month, too. Yesterday, 16 December, CISA added another Windows vulnerability to its list of those under attack. The next time the tool collected that list, Windows 11 moved from This week to Now.

## The decision that mattered most, and the limits

The hardest question was what to do about known issues. If an update is known to break something, should it drop down the list?

I decided it shouldn't. Known issues appear as warnings beside the update, but they never lower its priority. The problem a fix causes may be much smaller than the harm if the vulnerability is exploited. Calls failing over Bluetooth is annoying. Somebody else having control of your server is a different sort of day.

That doesn't mean installing blindly. A serious warning is a reason to test on one machine first and know how you'd undo it. It changes how you install the update, not whether it's urgent. From the operations side, that's the distinction I'd want in front of me, because "it might break something" can easily turn into "we'll look at it next month".

This is a first version, and it has limits. It covers Microsoft products only, so your firewall, VPN and everything else still need checking separately. It can't see your machines, so it doesn't know what's already installed. It won't send you alerts.

The data is collected automatically, but some of the judgement isn't. Each month I'll review the known issues by hand and mark them as minor or serious. Until I've done that, the tool treats every one as serious, which seems the safer way to be wrong. December's are done. Some of that may be automated later, once I trust it.

## A practical takeaway

You don't need my tool to use the thinking behind it. When the next long list arrives, start with what attackers are already exploiting. Then look at anything that faces the internet. Then work through the rest at a normal pace. Whichever group an update is in, try it on a machine or two before you roll it out widely, even if for the urgent ones that means an hour rather than a week.

And check again a few days later. As December showed, the update you installed on Tuesday may not be the last one you need.
