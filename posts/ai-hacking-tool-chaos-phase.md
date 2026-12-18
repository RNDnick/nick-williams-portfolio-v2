---
title: The "chaos phase" of cyber security: what an AI hacking tool changes, and what it doesn't
date: 2026-12-18
category: AI
readTime: 5
excerpt: A freely copied AI hacking tool is being blamed for a surge in cyber-attacks since November. The attacks are faster, but the defences that work are the ones we already know.
---

This morning the BBC's cyber correspondent, Joe Tidy, published a piece describing [an unprecedented surge in cyber-attacks since the start of November](https://www.bbc.co.uk/news/articles/cm879zv1v791o), hitting government services, big brands, travel and transport firms, banks, healthcare and even security companies. The UK's Department for Work and Pensions is among them. The main suspect behind the jump isn't a criminal gang or a hostile state. It's a piece of software called Artex.

I spent a long time on the operations side of IT, where security incidents land on your desk whether or not you're a security specialist. Reading the article, what struck me wasn't that AI is involved. It's what the AI is actually changing, and what it isn't.

## What Artex is, in plain words

Artex is what's now being called an agentic offensive framework. "Agentic" means it uses AI agents: chatbot-style models that are given a goal and then carry out a series of steps on their own, rather than answering one question and stopping. "Offensive" means those steps are attacks.

According to the BBC, it was first shared online in July 2026 by a developer using the name Autumn-27. It was built to help security teams test their own systems, which is a normal and useful thing to do. Criminals downloaded it in their thousands anyway. After attacks on South Korean banks were linked to it, its creator took it offline in October, and the company the developer works for has since put it behind a paywall with checks. By then working copies were already circulating, along with dozens of copycats.

Google's threat intelligence team [wrote about Artex at the end of October](https://cloud.google.com/blog/topics/threat-intelligence/artex-and-friends-enter-agentic-offensive-frameworks). They describe it as splitting an attack into separate jobs, each handled by its own AI agent, and say they had seen criminals using it since late August. In the incidents Google investigated, it was used to look around a network, test stolen logins, gain higher levels of access, move from one system to the next and create new administrator accounts so the attacker could get back in later.

## Faster, not cleverer

The important detail, and the reassuring one, is that none of that is new. Every step on Google's list is something human attackers have done for years. Artex doesn't invent new ways in. What it does is carry out the old ways at machine speed, around the clock, trying lots of doors at once.

The BBC gives one example that makes the point well. Researchers found one criminal's exposed chat history with the tool: 166 short instructions from the person, and more than 120,000 actions carried out by the AI agents, day and night. The chief executive of one security firm told the BBC that work which used to take a skilled attacker days or weeks is now happening in hours.

From an operations point of view, that's the part that matters. A lot of security has quietly relied on attackers being limited by time and effort. If a weakness was obscure, or fiddly to exploit, it might sit there for months without anyone bothering. When the effort costs almost nothing, every forgotten server, weak password and unpatched system gets tried. The BBC article quotes one responder describing an Artex attack as like "having a punch up with an octopus", which is about right.

## Closer to home: the DWP

The UK example everyone will have noticed is the DWP. On [the department's own update page](https://www.gov.uk/government/news/temporary-disruption-to-some-dwp-online-services), DWP says its cyber monitoring spotted suspicious activity on Thursday 26 November and it took some online services offline as a precaution. Working with the National Cyber Security Centre, it identified a deliberate attack that was enabled by AI tools. It says it found no evidence that customer data or passwords were accessed, but that some back-end credentials, the logins systems use to talk to each other, were. Benefit and pension payments weren't affected, and services have been coming back in stages, with Universal Credit online access restored by 2 December. The Cabinet Office has since announced a rapid review of every government department's cyber defences.

It's worth being careful here, and the BBC is. "AI-enabled" doesn't necessarily mean a tool like Artex was used. Some attackers use ordinary chatbots for research and translation, the same way office workers do, and some of the recent incidents didn't involve AI at all. A good share of what's happening is the steady background of ransomware and extortion that has been with us for years.

Still, I'd give DWP some credit on the operations side. Spotting suspicious activity, pulling services offline before the damage spread, and then publishing regular plain-English updates on what was and wasn't affected is how it's supposed to go. Taking services down is a hard call when so many people rely on them. It's the right one if the alternative is letting an attacker keep going.

## What actually helps

The most useful line in the article, for me, is that the advice hasn't changed. Experts told the BBC that AI isn't giving attackers new methods, only more speed and scale, so the defences are the familiar ones: keep systems patched, turn on multi-factor authentication (a second check, such as a code on your phone, as well as a password), limit who can reach sensitive systems, and watch for unusual activity, especially from automated tools. Google's advice runs along the same lines, with an emphasis on short-lived credentials and on spotting sudden changes in behaviour and volume. It also makes the point that spotting an attack doesn't stop it on its own; someone has to be ready to act.

That last part is where I'd put the effort. If attacks now move in hours rather than weeks, the gap between an alert going off and someone acting on it becomes the thing that decides how bad an incident gets. Monitoring that nobody reads overnight, or an emergency change process that needs three signatures, was a weakness before. It's a bigger one now.

The head of the NCSC has said he believes AI will ultimately help defenders more than attackers, but that the next period will be a bumpy ride. That seems a fair reading. Defensive tools are improving too. For now, though, attackers have a head start, and organisations can't fix weaknesses as quickly as they're being found.

## A practical takeaway

For the rest of us, the knock-on effect is stolen data. All these breaches mean a lot of personal information is now in criminal hands, and the BBC warns that the public will carry the risk of targeted scams and fraud for months and years to come. So expect convincing messages that use real details about you. DWP's own advice is a good rule for every organisation: it will never ask for personal or financial information by text or email.

And if you look after systems for a living, the question for this week isn't "do we have an AI defence?" It's the old one, asked more urgently: what have we not patched, which accounts don't have multi-factor authentication yet, and if something unusual happened at 2am tonight, who would see it, and what would they do?
