---
title: Is your email set up properly? Building a DNS health checker
date: 2026-12-07
category: Build log
readTime: 6
excerpt: MX, SPF, DKIM and DMARC explained in plain English, with the thing to fix first.
---

When email goes wrong it usually comes down to a few lines of DNS that nobody has looked at since the domain was set up. Mail goes to spam, or never arrives, or someone else sends as you. The [Email & DNS Health Checker](../tools/email-dns-checker/) is a first look at those records, written for someone who doesn't want to read an RFC.

## What it checks

You type a domain, or paste an email address, and it looks up the mail servers (MX), SPF, DKIM, DMARC, MTA-STS and TLS-RPT, then the DNS basics underneath: name servers, DNSSEC, CAA and the A, AAAA and www records. It spots the mail provider from the MX hostnames, so the advice can be specific to Google Workspace, Microsoft 365, and so on.

Every check gets one of four results: good, improve, fix or note. Each comes with a plain-English explanation, what to do about it, and the raw records so you can see what it saw. At the top is a count of problems and a line saying what to fix first.

## The bits that are harder than they look

SPF has a limit of ten DNS lookups, and it's easy to go over without noticing, because every `include:` can pull in more. The checker walks the whole record and counts them, and warns when you're at the limit, since adding one more service could silently break it.

DKIM is trickier. A DKIM key sits under a name chosen by your mail provider, and there's no way to ask DNS for a list. The checker tries about thirty-five of the common names and tells you plainly if it finds none, and you can type in your own selector if you know it. It also estimates the key length, because a 1024-bit key is the sort of thing worth flagging.

MTA-STS needs a policy file served over HTTPS, and a browser can't fetch it from another site. So the tool checks the DNS record and gives you the link to open the policy yourself, rather than pretending it checked something it didn't.

## What it doesn't do

It reads public records, and that's all. It doesn't connect to your mail servers, check blocklists or send a test message, so treat it as a first look and not an audit. The lookups go to Cloudflare's public DNS service, with Google's as a back-up, which means the domain you type is sent to them. Nothing else is, and the only thing kept is your last few domains, in your own browser.

## How it was built

Everything runs in the browser, with no server of my own. The part I'm happiest with is the example mode: it runs the whole checker against a made-up domain, so I could test every result type, good through to fix, without relying on whatever someone's real DNS looked like that day. I also ran it on real domains, including my own, which turned up a missing DKIM selector and made me add some other names to the list. A tool that checks other people's setups should be checked against a few real ones.
