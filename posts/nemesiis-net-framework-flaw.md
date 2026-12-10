---
title: NemesIIS: a critical .NET flaw, and why patch day isn't the finish line
date: 2026-12-10
category: IT
readTime: 6
excerpt: Microsoft patched a critical flaw in .NET Framework on Tuesday, and attackers were using it within hours. Here's what it is, who's at risk, and why patching is only half the job.
---

On Tuesday 8 December, Microsoft released a fix for a critical security flaw in .NET Framework, the software that runs a huge number of older business websites and internal systems on Windows servers. By the next day, attackers were already using it.

The flaw has the catchy name NemesIIS and the less catchy reference CVE-2026-142748. It affects versions going all the way back to .NET Framework 3.5, which tells you how much ground it covers. From the operations side, this is exactly the kind of week that tests whether a patching process actually works, or just looks good on paper.

## What the flaw is, in plain words

Plenty of companies run websites and web-based tools built on what's now called "classic" ASP.NET, which runs on .NET Framework and is served by IIS, Microsoft's web server software built into Windows Server. NemesIIS is a weakness in that combination.

According to [Tenable's FAQ on the flaw](https://www.tenable.com/blog/cve-2026-142748-nemesiis-faq-remote-code-execution-in-microsoft-iis-asp-net-framework), an attacker doesn't need a username or password. A single specially crafted web request to a vulnerable server can let them run their own code on it. That's about as bad as it gets, which is why it's scored 9.8 out of 10 on the standard severity scale.

The affected versions are .NET Framework 3.5 and 4.6.2 through to 4.8.1, on Windows 10, Windows 11 and Windows Server 2016 through to 2025. Newer apps built on ASP.NET Core or .NET 5 and later aren't affected. Windows Server 2012 is affected too, and I'll come back to that, because it's the part of this story that worries me most.

The flaw was found by Adam Kues of Searchlight Cyber, working with OpenAI, who reported it to Microsoft on 2 December, as [SecurityWeek reported](https://www.securityweek.com/microsoft-nemesiis-vulnerability-exploited-within-hours-of-disclosure/). Searchlight gave it the NemesIIS name, a play on IIS.

## Exploited within hours

What turns this from a routine patch into a proper incident is how quickly it moved. Palo Alto Networks' [Unit 42 research team](https://unit42.paloaltonetworks.com/nemesiis-cve-2026-142748/) says it detected attempts to exploit the flaw within hours of it being made public. Other security firms reported the same, and Tenable notes that working proof-of-concept code, a demonstration that the attack works, was published on the same day as the fix.

On 9 December, CISA, the US government's cyber security agency, added the flaw to its list of vulnerabilities known to be exploited, giving US federal agencies until 12 December to deal with it. Security firm Bitdefender has reported several attempts to deploy ransomware through it on IIS servers.

The scale is the worrying part. Unit 42 says it saw more than 1.2 million ASP.NET instances exposed to the internet in the week before disclosure. Not all of them will be vulnerable, since it depends on patch levels and how each site is set up, but it gives a sense of how many doors attackers have to try. It also matters that Exchange and SharePoint, two of the most common Microsoft server products in businesses, share the affected code. SecurityWeek, citing OpenAI, says that on Exchange it can be used without logging in, while on SharePoint the attacker would need an account that can edit content.

## Why patching is only half the job

When a flaw like this lands, the obvious instruction is "patch now", and it's the right one. But from years of running infrastructure, I know the patch is where the work starts, not where it ends.

First, the fix needs a restart to take effect. Microsoft and every security firm covering this are clear on that. A server that has downloaded the update but hasn't been rebooted is still vulnerable, and on busy systems restarts are exactly the thing that gets postponed to "the next maintenance window". Tenable also notes that the .NET updates install separately from Windows' main monthly update, so a team that thinks "we've done Patch Tuesday" may have missed them.

Second, patching closes the door but doesn't remove anyone who has already walked through it. Unit 42 reports that attackers using this flaw have gone looking for the secret keys that ASP.NET sites use to protect their data. Tenable notes that the December updates don't change those keys, and that a stolen key could give an attacker a way back in even after the patch. So for any server that was exposed between Tuesday and the moment it was fixed, the sensible approach is to assume it might have been touched: check its logs, look for anything unusual and consider changing those keys.

Third, you can only patch what you know about. Every IT team I've known has had the odd forgotten server: an old intranet page, a test system that quietly became live, a box that nobody wants to restart because nobody is sure what it does. Those are exactly the systems attackers are scanning for this week.

## Windows Server 2012: affected, and no patch coming

This is the part I want to be explicit about. The researchers at Searchlight Cyber, who found the flaw, say Windows Server 2012 is vulnerable too. It doesn't appear on Microsoft's list of affected systems for a simple reason: it's no longer supported. As Tenable notes, the paid Extended Security Updates for Windows Server 2012 and 2012 R2 ended in October 2026, so Microsoft isn't releasing a fix for it. There is no patch for NemesIIS on Server 2012, and there won't be one.

That puts any Server 2012 machine running IIS and classic ASP.NET in a very difficult position, especially if it can be reached from the internet. Attackers are already scanning for vulnerable servers, a working attack has been published, and the one real fix isn't available. If you're in that position, I'd treat the server as highly likely to be compromised unless it's taken off the internet or protected in some other way, and check it for signs that someone has already got in.

Temporary measures, such as the firewall rules I mention below, or moving the server behind a VPN so it isn't exposed to the open internet, can reduce the risk in the short term. But they're a stopgap. The lasting answer is a plan to migrate every Server 2012 machine to a supported version of Windows Server, with a named owner, a date and a budget. Server 2012 has been on borrowed time for a while, and NemesIIS is the clearest sign yet that its time has run out. It won't be the last flaw that gets fixed on newer versions and left open on this one.

## Change control under pressure

There's a tension here that anyone in operations will recognise. Good change control says you test an update before rolling it out, schedule the restart and make sure you can roll it back. An actively exploited flaw on internet-facing servers says you don't have time for the full process.

The answer isn't to abandon change control, but to have an emergency route already agreed before you need it. That means knowing who can approve an urgent change at short notice, which systems get patched first, and how users will be told if a service has to restart in the middle of the working day. The organisations that handle weeks like this well are usually the ones that wrote that down during a quiet month.

Where a server genuinely can't be patched and restarted straight away, security firms suggest temporary protection, such as web application firewall rules that filter out the malicious requests. Microsoft has published rules of this kind for its Azure firewall. They buy time, but they're cover, not a cure.

## A practical takeaway

If you work somewhere with Windows servers, the question to ask your IT team or provider this week is simple: are our IIS and .NET Framework servers patched and restarted, and have we checked the ones that face the internet for signs that anyone got in first? It's a fair question, and a good IT team will be glad you asked.

And if you're the person running those servers, start with an honest list of everything you have that runs classic ASP.NET, including the old, the awkward and the unsupported. If any of them are still on Windows Server 2012, put the migration plan at the top of the list. You can't protect a server you've forgotten you own, and you can't patch one the vendor has stopped supporting.
