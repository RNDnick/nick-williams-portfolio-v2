---
title: Who can drive what? Building a drivers' hours rota planner
date: 2026-12-08
category: Build log
readTime: 6
excerpt: Lay out a week or two of shifts and see straight away which drivers can legally take them.
---

A rota is easy to write and hard to check. Before you give a driver a Thursday shift you need to know what they've already driven this week, this fortnight, and how many long days they've used. The [Drivers' Hours Rota Planner](../tools/hours-planner/) does that sum for you as you build the rota.

## What it does

It's a grid with drivers down the side and days across the top, for one week or two. Click a cell, enter the start, the finish and the driving time, and the shift is checked straight away. Red means it breaks a rule and says which. Amber means it's legal but uses up something scarce, like the second long day of the week.

There's also a "who's free for this shift?" box. Enter a date, a time and the driving hours, and every driver is listed as fine, fine with a warning, or not able to take it, with the reason. One click puts the shift in the grid. Once the rota is ready you can print it for the notice board, print a sheet for each driver, or export it as a CSV.

## The rules, and a decision about blank days

It checks the retained EU rules: 9 hours' driving a day, 10 hours twice a week, 56 hours a week and 90 over two. It also checks the daily and weekly rests, including the reduced ones and how many you're allowed.

The one decision that mattered was blank days. I made a blank day count as rest, so once a rota is filled in, the gaps become rest days without anyone having to say so. It also means a driver with nothing entered looks completely fresh. The planner is only as good as the history in it, and it says so on the page.

## How it was built

The rules are the part that has to be right, so I wrote them first, as tests, in a separate file. The main limits each have a test at the exact figure and one a minute past it. The checking is a plain script with no screen attached, which is what let me test it that way. The grid sits on top of it.

Weeks run Monday to Sunday, and a shift belongs to the day it starts, even if it finishes after midnight. That's a simplification, and the page lists the others.

## What it doesn't do

It's a planning aid, not a legal record. It can't read tachograph downloads, so hours are typed in by hand. It doesn't check the 4.5-hour break rule or the Working Time Directive, which have their own calculators, and it ignores exemptions such as ferry crossings.

Everything is kept in your browser, with no accounts and no server, so a team can't share one rota. Back up and Import let you move it between computers. If it ever went live for a whole office it would need a database behind it, which is a different project.

There's an example mode, with demo drivers and a few deliberate breaches, so you can see how it behaves before entering anything. Open [the planner](../tools/hours-planner/?example) and have a look.
