---
title: Never forget a login again: building a starter and leaver checklist
date: 2026-12-06
category: Build log
readTime: 5
excerpt: A dated checklist for setting someone up, or switching them off, built around the part people forget.
---

Joiners are easy to remember. Someone is sitting at a desk waiting for a laptop. Leavers are the opposite: nobody is waiting, so the access that should have been switched off quietly stays on. The [Starter & Leaver Checklist Builder](../tools/starter-leaver/) is for both, with a bias towards the one people forget.

## Pick the systems, get the dates

You choose whether someone is joining or leaving, enter their name, role, manager and date, and tick what they use. There are 27 systems and bits of kit in six groups, with quick-start presets for an office worker, a field or mobile worker and a developer. Each one expands into the tasks it needs: create the account, assign the licence, add them to the group, collect the device, remove the access.

Every task gets a due date relative to the start or leaving date. Accounts and kit are set up before day one. For leavers, the tasks are spread across the last day and the days after: disable the account, revoke sessions and keys, collect the kit, remote wipe the phone, and later the clean-up that people put off. Tasks that would land on a weekend move to the Friday before or the Monday after, because a deadline nobody is at work to meet isn't a deadline.

## The sensitive exit

Not every leaver is a friendly one. There's a switch for a sensitive exit, which moves the access removal to straight away, before or during the conversation, rather than the end of the last day. Same checklist, different order. It's a small feature, but it's the one I'd most want available at the moment it's needed.

## Paper still matters

Most checklists of this sort live in a ticket or a spreadsheet, and I wanted something that would also work on paper. So it prints cleanly with a sign-off footer (completed by, signature, date), copies as text to paste into a ticket, and exports to CSV. You can add your own tasks and notes, and tick things off as you go, with a progress bar and a warning when something is overdue.

Everything is saved in your browser and nowhere else. That's a deliberate choice, since a checklist full of names and system access isn't something I want on a server I'd have to look after. The trade-off is that clearing your browser data removes it, so print or copy anything you need as a record.

## How it was built

Most of the work here was content rather than logic. The code that builds the checklist is short. The 27 systems, their tasks and their timing took the time, and they're data in one place, so adding a system is a few lines. If your setup has something I haven't listed, add it as an extra task, or tell me and it can become a proper entry.
