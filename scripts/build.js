#!/usr/bin/env node
/**
 * Zero-dependency static site builder.
 *
 * Reads posts/*.md (front matter + markdown body), renders them through the
 * templates in scripts/templates/, and writes a deployable copy of the whole
 * site into dist/ — the homepage's "Latest posts" list, shared header/footer and
 * the command-palette data included.
 *
 * Usage: node scripts/build.js
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const POSTS_DIR = path.join(ROOT, 'posts');
const TEMPLATES_DIR = path.join(__dirname, 'templates');
const DIST_DIR = path.join(ROOT, 'dist');

// TODO: update once a custom domain is live — used for canonical URLs,
// Open Graph tags, and the generated sitemap.
const SITE_URL = 'https://builtbynick.co.uk';

// ---------------------------------------------------------------------------
// Front matter
// ---------------------------------------------------------------------------
function parseFrontMatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return { data: {}, body: raw };

  const data = {};
  match[1].split(/\r?\n/).forEach((line) => {
    const idx = line.indexOf(':');
    if (idx === -1) return;
    const key = line.slice(0, idx).trim();
    let value = line.slice(idx + 1).trim();
    value = value.replace(/^["']|["']$/g, '');
    data[key] = value;
  });

  return { data, body: match[2] };
}

// ---------------------------------------------------------------------------
// Tiny markdown -> HTML converter (headings, bold/italic, links, lists,
// blockquotes, fenced code, paragraphs). Enough for blog-post prose without
// pulling in a dependency.
// ---------------------------------------------------------------------------
function inline(text) {
  return text
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, url) => {
      // Links to other sites open in a new tab so readers don't lose this one;
      // links within builtbynick.co.uk (or relative ones) stay in the same tab.
      const external = /^https?:\/\//i.test(url) && !/^https?:\/\/(www\.)?builtbynick\.co\.uk(\/|$)/i.test(url);
      return external
        ? `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`
        : `<a href="${url}">${label}</a>`;
    });
}

function mdToHtml(md) {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const html = [];
  let i = 0;
  let listType = null; // 'ul' | 'ol' | null
  let paragraph = [];

  function flushParagraph() {
    if (paragraph.length) {
      html.push(`<p>${inline(paragraph.join(' '))}</p>`);
      paragraph = [];
    }
  }

  function closeList() {
    if (listType) {
      html.push(`</${listType}>`);
      listType = null;
    }
  }

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    if (/^```/.test(line)) {
      flushParagraph();
      closeList();
      const code = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) {
        code.push(lines[i]);
        i++;
      }
      html.push(`<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`);
      i++;
      continue;
    }

    // Headings
    const heading = line.match(/^(#{1,3})\s+(.*)$/);
    if (heading) {
      flushParagraph();
      closeList();
      const level = heading[1].length + 1; // start body headings at h2
      html.push(`<h${level}>${inline(heading[2])}</h${level}>`);
      i++;
      continue;
    }

    // Blockquote
    if (/^>\s?/.test(line)) {
      flushParagraph();
      closeList();
      const quote = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) {
        quote.push(lines[i].replace(/^>\s?/, ''));
        i++;
      }
      html.push(`<blockquote><p>${inline(quote.join(' '))}</p></blockquote>`);
      continue;
    }

    // Unordered list
    if (/^[-*]\s+/.test(line)) {
      flushParagraph();
      if (listType !== 'ul') { closeList(); html.push('<ul>'); listType = 'ul'; }
      html.push(`<li>${inline(line.replace(/^[-*]\s+/, ''))}</li>`);
      i++;
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(line)) {
      flushParagraph();
      if (listType !== 'ol') { closeList(); html.push('<ol>'); listType = 'ol'; }
      html.push(`<li>${inline(line.replace(/^\d+\.\s+/, ''))}</li>`);
      i++;
      continue;
    }

    // Blank line
    if (line.trim() === '') {
      flushParagraph();
      closeList();
      i++;
      continue;
    }

    // Paragraph text
    paragraph.push(line.trim());
    i++;
  }

  flushParagraph();
  closeList();
  return html.join('\n');
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// Safe to inline inside a double-quoted JSON string in a <script> tag.
function jsonEscape(str) {
  return JSON.stringify(str).slice(1, -1);
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function formatDate(iso) {
  const d = new Date(iso + 'T00:00:00');
  if (isNaN(d)) return iso;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

function render(template, values) {
  return Object.keys(values).reduce(
    (out, key) => out.split(`{{${key}}}`).join(values[key]),
    template
  );
}

function copyRecursive(src, dest) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      copyRecursive(path.join(src, entry), path.join(dest, entry));
    }
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

// ---------------------------------------------------------------------------
// Load posts
// ---------------------------------------------------------------------------
function loadPosts() {
  if (!fs.existsSync(POSTS_DIR)) return [];

  return fs
    .readdirSync(POSTS_DIR)
    .filter((f) => f.endsWith('.md'))
    .map((file) => {
      const slug = file.replace(/\.md$/, '');
      const raw = fs.readFileSync(path.join(POSTS_DIR, file), 'utf8');
      const { data, body } = parseFrontMatter(raw);

      return {
        slug,
        title: data.title || slug,
        date: data.date || '1970-01-01',
        dateDisplay: formatDate(data.date || '1970-01-01'),
        category: data.category || 'General',
        excerpt: data.excerpt || '',
        readTime: data.readTime || '5',
        image: data.image || '',
        contentHtml: mdToHtml(body),
      };
    })
    .sort((a, b) => (a.date < b.date ? 1 : -1));
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------
const read = (...p) => fs.readFileSync(path.join(TEMPLATES_DIR, ...p), 'utf8');

// The header/footer live once in templates/partials and are injected into
// every page. index.html carries a copy between HEADER_/FOOTER_ markers (so it
// previews without a build); the build refreshes those copies.
function partial(name, root) {
  return render(read('partials', `${name}.html`), { ROOT: root }).trimEnd();
}

function rowValues(post, href) {
  return {
    HREF: href,
    TITLE: escapeHtml(post.title),
    CATEGORY: escapeHtml(post.category),
    READ_TIME: escapeHtml(String(post.readTime)),
    EXCERPT: escapeHtml(post.excerpt),
  };
}

function swapBlock(html, name, replacement) {
  const re = new RegExp(`<!-- ${name}_START[^>]*-->[\\s\\S]*?<!-- ${name}_END -->`);
  if (!re.test(html)) throw new Error(`index.html: ${name}_START/END block not found`);
  const note = name === 'LATEST_POSTS'
    ? ': regenerated by scripts/build.js from posts/*.md, do not hand-edit'
    : ': injected by scripts/build.js from scripts/templates/partials';
  return html.replace(re, () => `<!-- ${name}_START${note} -->\n${replacement}\n<!-- ${name}_END -->`);
}

function build() {
  const posts = loadPosts();

  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  fs.mkdirSync(path.join(DIST_DIR, 'blog'), { recursive: true });

  for (const entry of ['css', 'js', 'assets', 'data', 'tools']) {
    const src = path.join(ROOT, entry);
    if (fs.existsSync(src)) copyRecursive(src, path.join(DIST_DIR, entry));
  }

  const rowTpl = read('post-row.html');
  const rows = (href) => posts.map((p) => render(rowTpl, rowValues(p, href(p)))).join('\n');
  const empty = '<p class="empty-state">No posts yet — add a Markdown file to <code>posts/</code>.</p>';

  // --- Homepage: refresh header/footer copies and the 3 latest posts ----------
  let home = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  home = swapBlock(home, 'HEADER', partial('header', './'));
  home = swapBlock(home, 'FOOTER', partial('footer', './'));
  const latest = posts.slice(0, 3).map((p) => render(rowTpl, rowValues(p, `blog/${p.slug}.html`))).join('\n');
  home = swapBlock(home, 'LATEST_POSTS', posts.length ? `      <div class="posts">\n${latest}\n      </div>` : empty);
  fs.writeFileSync(path.join(DIST_DIR, 'index.html'), home);

  // --- Blog index -------------------------------------------------------------
  fs.writeFileSync(
    path.join(DIST_DIR, 'blog', 'index.html'),
    render(read('blog-index.html'), {
      SITE_URL,
      HEADER: partial('header', '../'),
      FOOTER: partial('footer', '../'),
      POSTS: posts.length ? `<div class="posts">\n${rows((p) => `${p.slug}.html`)}\n</div>` : empty,
    })
  );

  // --- Individual posts -------------------------------------------------------
  const postTpl = read('post.html');
  for (const post of posts) {
    fs.writeFileSync(
      path.join(DIST_DIR, 'blog', `${post.slug}.html`),
      render(postTpl, {
        SITE_URL,
        HEADER: partial('header', '../'),
        FOOTER: partial('footer', '../'),
        SLUG: post.slug,
        TITLE: escapeHtml(post.title),
        TITLE_JSON: jsonEscape(post.title),
        CATEGORY: escapeHtml(post.category),
        READ_TIME: escapeHtml(String(post.readTime)),
        DATE_DISPLAY: post.dateDisplay,
        DATE_ISO: post.date,
        EXCERPT: escapeHtml(post.excerpt),
        EXCERPT_JSON: jsonEscape(post.excerpt),
        CONTENT: post.contentHtml,
      })
    );
  }

  // --- Command palette data: the hand-kept list plus every post --------------
  const commands = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'commands.json'), 'utf8'));
  posts.forEach((p) => commands.push({ group: 'Blog posts', title: p.title, desc: p.excerpt, href: `blog/${p.slug}.html`, c: 'accent', kw: p.category }));
  fs.writeFileSync(path.join(DIST_DIR, 'data', 'commands.json'), JSON.stringify(commands));

  // --- robots.txt + sitemap.xml ----------------------------------------------
  fs.writeFileSync(path.join(DIST_DIR, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${SITE_URL}/sitemap.xml\n`);
  const toolDirs = fs.readdirSync(path.join(ROOT, 'tools'), { withFileTypes: true }).filter((d) => d.isDirectory() && fs.existsSync(path.join(ROOT, 'tools', d.name, 'index.html'))).map((d) => d.name).sort();
  const urls = [`${SITE_URL}/`, `${SITE_URL}/blog/`, ...posts.map((p) => `${SITE_URL}/blog/${p.slug}.html`), ...toolDirs.map((n) => `${SITE_URL}/tools/${n}/`)];
  fs.writeFileSync(
    path.join(DIST_DIR, 'sitemap.xml'),
    ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">', ...urls.map((u) => `  <url><loc>${u}</loc></url>`), '</urlset>', ''].join('\n')
  );

  console.log(`Built ${posts.length} post(s) into dist/`);
}

build();
