# Nick Williams — flagship portfolio (v2)

A motion-rich second take on the portfolio: dark-first, a WebGL hero, a bento
grid of tools, a command palette (Ctrl/Cmd+K) and a Markdown blog. Plain
HTML/CSS/JS with no framework and no dependencies. The only build step is a
small Node script that turns `posts/*.md` into pages, and GitHub Actions runs
it on every push.

The tools themselves now live in this repo under `tools/<name>/` and are served at
`builtbynick.co.uk/tools/<name>/`. They share one stylesheet and script in
`tools/shared/`. The original site
([nick-williams-portfolio](https://github.com/RNDnick/nick-williams-portfolio)) is frozen;
its old tool addresses forward here. StageFlow lives here too (`tools/stageflow/`, with an
`import.html` page that takes projects across from its old address). SafeCouple, SubsPaid and
the two embedded apps (IT Service Desk and Tradesman CRM) are separate projects and stay where
they are.

## What's in it

| Feature | How |
| --- | --- |
| Hero background | `js/shader.js`: a WebGL2 fragment shader (domain-warped noise drawn as contour lines, light pulses travelling along them, a ripple under the cursor). Pauses off-screen, caps pixel count, falls back to a CSS pattern without WebGL2. |
| Command palette | `js/palette.js` on the native `<dialog>`. Ctrl/Cmd+K or `/`. Fed by `data/commands.json`; the build appends every blog post. |
| Theme | Dark by default, light via the toggle (remembered). Colours are `light-dark()` tokens at the top of `css/style.css`, and the shader re-reads them. |
| Motion | Word-by-word headline, text scramble, count-up stats, scroll-reveals, 3D card tilt with cursor spotlight, magnetic buttons, a rotating `@property` border on the main buttons, scroll-driven progress bar and timeline, cross-page view transitions. |
| Layout | Container queries (wide cards lay out sideways by their own width), `:has()` to dim neighbouring cards, flex-wrap on tablet so a lone card fills its row. |
| Accessibility | Skip link, focus styles, `prefers-reduced-motion` turns all of the above off (the shader draws one still frame), keyboard-operable palette. |

## Structure

```
index.html                  Homepage (edit directly)
css/style.css               All styling; design tokens at the top
js/main.js                  Theme, reveals, tilt, counters, etc.
js/shader.js                Hero WebGL shader
js/palette.js               Command palette
data/commands.json          Palette entries (tools, sections); posts are added by the build
tools/<name>/               One folder per tool (index.html plus its own css/js)
tools/shared/               Stylesheet and script the tool pages share
tests/hours-planner/        Browser test page for the hours planner's rules and storage (open tests.html; not deployed)
tests/patch-planner/        Node tests for Patch Planner's rules and collector (node --test tests/patch-planner/patch-planner.test.js; not deployed)
tests/downtime/             Browser test page for the downtime calculator's sums and storage (open tests.html; not deployed)
tests/recovery-runbook/     Node tests for the Recovery Runbook's rules and storage (node --test tests/recovery-runbook/recovery-runbook.test.js; not deployed)
assets/images/screens/      Tool screenshots on the cards
assets/images/og.png        Social share image (scripts/og.html is its source)
posts/*.md                  Blog posts
scripts/build.js            Builds posts + shared header/footer into dist/
scripts/patch-planner-collect.js  Collects Patch Planner's data (runs in the deploy workflow, on every push and every 6 hours)
scripts/templates/          Blog page templates, plus partials/header.html and footer.html
serve.ps1                   Tiny local web server for previewing
.github/workflows/          Build + deploy to GitHub Pages
```

## Patch Planner's monthly review

`tools/patch-planner/data.json` is collected automatically. `tools/patch-planner/review.json` is
kept by hand: after each Patch Tuesday, set `month`, rate each known issue `minor` or `serious`
(the keys are the issue ids in `data.json`), add any jobs that aren't updates, add `checks` (signs of attack, keyed by CVE, from official guidance
only) for any vulnerability CISA marks for forensic triage or ransomware use, then set
`"approved": true`. Until then the page ignores it and treats every known issue as serious.

## Adding a blog post

Add one Markdown file to `posts/`, commit and push. It's the same format as the
other site:

```markdown
---
title: My new post
date: 2026-04-01
category: Build log
readTime: 4
excerpt: One sentence that shows on the cards.
---

Body text in Markdown.
```

The build adds it to the blog, the homepage's latest three, the sitemap and the
command palette.

## Adding or changing a tool

Copy an existing `.cell` in `index.html` and put it first in its chapter: cards run
newest first. Every card is the same size, so keep the description to about 100
characters (three lines). Chapters are `.chapter` blocks coloured by `g-it`, `g-road`,
`g-biz` (a single cell can take `g-side`). Add the tool to `data/commands.json` so
it shows up in the palette, and refresh its screenshot (below).

## Header and footer

They live once in `scripts/templates/partials/`. `index.html` carries a copy
between the `HEADER_START/END` and `FOOTER_START/END` comments so it previews
without a build; the build refreshes those copies from the partials. Edit the
partials, not the copies.

## Screenshots

The images in `assets/images/screens/` were captured from the live tools. To
refresh them, run `scripts/capture-screenshots.ps1` in the original portfolio
repo and copy the PNGs across.

## Local preview

```powershell
powershell -ExecutionPolicy Bypass -File serve.ps1
```

Then open http://localhost:8952. This shows the homepage; the generated blog pages
only exist after a build (`node scripts/build.js` if you have Node, or just push and
let GitHub Actions do it).

## Before you share it widely

- [ ] Real LinkedIn and X URLs in `scripts/templates/partials/footer.html` (and the
      copy in `index.html`)
- [x] A real email in place of the `hello@example.com` placeholder (partials, `index.html`,
      `data/commands.json`)
- [x] `assets/cv/nick-williams-cv.pdf` (see `assets/cv/README.md`)
- [ ] A profile photo to replace the placeholder in the About section
- [x] Custom domain builtbynick.co.uk set in `SITE_URL` (`scripts/build.js`) and the
      canonical/OG URLs in `index.html`. The domain itself is set in the repo's Pages settings, so no `CNAME` file is needed

## Deployment

GitHub Pages via Actions (`.github/workflows/deploy.yml`) builds with
`node scripts/build.js` and publishes `dist/` on every push to `main`.
