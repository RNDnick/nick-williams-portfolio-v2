---
title: A CIS invoice tool that does the deduction maths properly
date: 2026-12-05
category: Build log
readTime: 5
excerpt: Why the CIS deduction isn't taken on the whole invoice, and how the tool keeps that straight.
---

For a CIS subcontractor the invoice is where it gets confusing. Adding up a bill is easy. Working out what actually gets deducted, what VAT does, and what you'll really be paid is not. So the [CIS & Invoice Tool](../tools/cis-invoice/) does one job: take a job's lines and show you the invoice and the net figure side by side.

## The deduction isn't on the whole invoice

The thing most people get wrong, and the first thing I wanted the tool to get right, is that your contractor doesn't take 20% off the total. The deduction applies to labour only. Materials you paid for, plant hire and consumables come off before the percentage is worked out.

So every line on the invoice has a type: labour, materials, plant, or fuel and consumables. Only the labour lines are charged CIS. The tool then shows the labour, the rate (20% if you're registered, 30% if you're not, 0% with gross payment status), the deduction, and what you'll be paid. If you're comparing it to your contractor's payment and deduction statement, the numbers line up line by line.

## VAT is the other trap

VAT is worked out on the whole invoice, apart from one case: the domestic reverse charge. If you're VAT registered, your customer is VAT registered and reports payments under CIS, and the work is standard or reduced rated, you don't add VAT at all. The customer accounts for it instead. The tool has the reverse charge as its own option, shows the VAT figure for information, leaves it out of the total, and puts the Section 55A wording at the foot of the invoice.

It also nudges you when your choices look odd. Pick the reverse charge for a customer who isn't a CIS contractor and it warns you. Charge normal VAT to a VAT-registered contractor and it tells you the reverse charge probably applies. It can't know your customer, so those are prompts, not rulings.

## Keeping it honest

Nothing leaves your browser. Your business details and saved invoices are stored locally, you can mark invoices paid, filter by tax year, and export a CSV with a running CIS total for your return. Print or save as PDF gives you a clean invoice. The catch with browser storage is that clearing your data removes everything, so the page says so and suggests an occasional CSV backup.

The page also says plainly that it isn't tax or VAT advice. I checked the rules against GOV.UK in December 2026, and I've linked the three pages I used so you can check them yourself. Rates and rules change, and your own situation may differ, so anything that matters should go past HMRC or an accountant.

## How it was built

Same approach as the other tools: one clear job, no sign-up, and the rules written down before the code. The difference with this one is that the rules are the product, so the effort went into the official guidance first and the screen second. If you want invoices, quotes and clients in one place, the [Tradesman CRM](../tools/tradesman-crm/) is the bigger version of the same idea.
