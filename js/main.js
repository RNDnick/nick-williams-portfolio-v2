import { initHeroShader } from "./shader.js";
import { initPalette } from "./palette.js";

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = matchMedia("(hover: hover) and (pointer: fine)").matches;
const root = document.documentElement;

let hero = null; // shader handle, set below

/* ---------- Small helpers ---------- */
const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
$$("[data-kbd]").forEach((el) => { el.textContent = mac ? "⌘K" : "Ctrl K"; });
$$("[data-year]").forEach((el) => { el.textContent = new Date().getFullYear(); });

/* ---------- Theme (dark by default, remembered) ---------- */
$$("[data-theme-toggle]").forEach((btn) =>
  btn.addEventListener("click", () => {
    const next = (root.dataset.theme || "dark") === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    try { localStorage.setItem("theme", next); } catch {}
    $('meta[name="theme-color"]')?.setAttribute("content", next === "dark" ? "#08090B" : "#F4F1EA");
    hero?.refresh();
  })
);

/* ---------- Scroll progress + nav state ---------- */
const nav = $(".nav");
if (!CSS.supports("animation-timeline: scroll()")) {
  const bar = (y) => root.style.setProperty("--p", (y / Math.max(1, root.scrollHeight - innerHeight)).toFixed(4));
  addEventListener("scroll", () => requestAnimationFrame(() => bar(scrollY)), { passive: true });
}
addEventListener("scroll", () => nav?.classList.toggle("scrolled", scrollY > 40), { passive: true });

/* ---------- Hero headline: split into words that rise in ---------- */
function splitWords(el) {
  let i = 0;
  const walk = (node) => {
    [...node.childNodes].forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) {
        const frag = document.createDocumentFragment();
        child.textContent.split(/(\s+)/).forEach((part) => {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.append(" "); return; }
          const outer = document.createElement("span");
          outer.className = "w";
          const inner = document.createElement("span");
          inner.style.setProperty("--i", i++);
          inner.textContent = part;
          outer.append(inner);
          frag.append(outer);
        });
        child.replaceWith(frag);
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        walk(child);
      }
    });
  };
  el.setAttribute("aria-label", el.textContent.trim());
  walk(el);
}
$$("[data-split]").forEach(splitWords);

/* ---------- Text scramble (the role pill decodes on load) ---------- */
function scramble(el) {
  const final = el.textContent;
  const glyphs = "01<>/_-+=*#";
  const start = performance.now();
  const dur = 1100;
  const tick = (now) => {
    const t = Math.min(1, (now - start) / dur);
    el.textContent = [...final].map((ch, i) =>
      /\s|·/.test(ch) || i / final.length < t ? ch : glyphs[(Math.random() * glyphs.length) | 0]
    ).join("");
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
if (!reduceMotion) $$("[data-scramble]").forEach(scramble);

/* ---------- Reveal on scroll ---------- */
const reveals = $$(".reveal");
if ("IntersectionObserver" in window) {
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
  }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
  reveals.forEach((el) => io.observe(el));
} else {
  reveals.forEach((el) => el.classList.add("in"));
}

/* ---------- Count-up numbers ---------- */
$$("[data-count]").forEach((el) => {
  const target = +el.dataset.count;
  if (reduceMotion) return;
  el.textContent = "0";
  new IntersectionObserver(([e], obs) => {
    if (!e.isIntersecting) return;
    obs.disconnect();
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / 1500);
      el.textContent = Math.round(target * (1 - Math.pow(2, -10 * t)));
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }).observe(el);
});

/* ---------- Marquee: duplicate the track for a seamless loop ---------- */
$$(".marquee-track").forEach((track) => { track.innerHTML += track.innerHTML; });

/* ---------- Card spotlight + 3D tilt ---------- */
if (finePointer) {
  $$(".card").forEach((card) => {
    card.addEventListener("pointermove", (e) => {
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      const y = (e.clientY - r.top) / r.height;
      card.style.setProperty("--mx", `${x * 100}%`);
      card.style.setProperty("--my", `${y * 100}%`);
      if (!reduceMotion) {
        card.classList.add("is-live");
        card.style.setProperty("--ry", `${((x - 0.5) * 5).toFixed(2)}deg`);
        card.style.setProperty("--rx", `${((0.5 - y) * 4).toFixed(2)}deg`);
      }
    });
    card.addEventListener("pointerleave", () => {
      card.classList.remove("is-live");
      card.style.setProperty("--rx", "0deg");
      card.style.setProperty("--ry", "0deg");
    });
  });
}

/* ---------- Magnetic buttons ---------- */
if (finePointer && !reduceMotion) {
  $$("[data-magnetic]").forEach((el) => {
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      el.style.translate = `${(dx * 0.22).toFixed(1)}px ${(dy * 0.3).toFixed(1)}px`;
    });
    el.addEventListener("pointerleave", () => { el.style.translate = ""; });
  });
}

/* ---------- Hero shader (falls back to a CSS pattern) ---------- */
const canvas = $(".hero-canvas");
if (canvas) {
  hero = initHeroShader(canvas, { reduceMotion });
  if (!hero) {
    canvas.remove();
    $(".hero-fallback")?.removeAttribute("hidden");
  }
}

initPalette();
