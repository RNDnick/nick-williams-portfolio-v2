// Hero background: a flowing contour map rendered in a WebGL2 fragment shader.
// Domain-warped simplex noise gives the terrain; the lines are its iso-contours,
// with light pulses travelling along them and a ripple that follows the cursor.
// Returns null (so the caller can show a CSS fallback) if WebGL2 is unavailable.

const VERT = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
out vec4 outColor;

uniform vec2  uRes;
uniform float uTime;
uniform vec2  uMouse;     // 0..1, origin bottom-left
uniform float uMouseAmt;  // 0..1, eases in/out with the pointer
uniform float uScroll;
uniform vec3  uBg;
uniform vec3  uLine;
uniform vec3  uAccent;

vec3 permute(vec3 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }

// 2D simplex noise (Ashima Arts / Ian McEwan, MIT)
float snoise(vec2 v) {
  const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
  vec2 i  = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod(i, 289.0);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
  m = m * m; m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x  = a0.x * x0.x + h.x * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

float fbm(vec2 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 4; i++) {
    s += a * snoise(p);
    p = p * 2.03 + vec2(17.3, 9.1);
    a *= 0.5;
  }
  return s;
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  vec2 uv = frag / uRes;
  float asp = uRes.x / uRes.y;
  float shift = uScroll * 0.6;

  vec2 p = (uv - 0.5) * vec2(asp, 1.0) * 1.6;
  p.y -= shift;
  float t = uTime * 0.05;

  // terrain height: warp the domain with itself for that organic, folded look
  vec2 q = vec2(fbm(p + vec2(0.0, t)), fbm(p + vec2(5.2, 1.3) - t));
  float f = fbm(p + 1.7 * q + vec2(t * 0.6, 0.0));

  // cursor: a soft hill under the pointer
  vec2 m = (uMouse - 0.5) * vec2(asp, 1.0) * 1.6;
  m.y -= shift;
  float d = distance(p, m);
  float bump = exp(-d * d * 3.0) * uMouseAmt;
  f += bump * 0.28;

  // iso-contours, with every fifth line heavier (like a survey map)
  float lv = f * 7.0;
  float dist = abs(fract(lv + 0.5) - 0.5);
  float w = max(fwidth(lv), 1e-4);
  float line = 1.0 - smoothstep(w * 0.4, w * 1.4, dist);
  float idx = floor(lv + 0.5);
  float major = 1.0 - step(0.5, mod(idx, 5.0));
  float inten = line * (0.30 + 0.70 * major);

  // light pulses running along the contours, like packets on a route
  float pulse = pow(0.5 + 0.5 * sin(f * 34.0 - uTime * 1.2 + p.x * 1.6), 22.0);
  float glow = smoothstep(0.0, 1.0, bump * 2.2);

  // keep the lower-left calm so the headline stays readable
  float calm = 1.0 - 0.62 * smoothstep(1.1, 0.0, length((uv - vec2(0.12, 0.28)) * vec2(asp, 1.0)));

  vec3 lineCol = mix(uLine, uAccent, clamp(major * 0.12 + glow + pulse, 0.0, 1.0));
  vec3 col = mix(uBg, lineCol, inten * calm * (0.5 + pulse * 0.5 + glow * 0.4));
  col = mix(col, uAccent, bump * 0.08 * calm);

  // faint node grid, strongest on the high ground
  vec2 gp = fract(frag / 30.0) - 0.5;
  float node = smoothstep(0.09, 0.03, length(gp)) * 0.18 * smoothstep(-0.2, 0.6, f);
  col = mix(col, uLine, node * calm);

  // vignette and a touch of grain
  col = mix(uBg, col, smoothstep(1.3, 0.25, length((uv - 0.5) * vec2(asp * 0.8, 1.0))));
  col += (fract(sin(dot(frag + uTime, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.012;

  outColor = vec4(col, 1.0);
}`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    console.warn(gl.getShaderInfoLog(s));
    return null;
  }
  return s;
}

export function initHeroShader(canvas, { reduceMotion = false } = {}) {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "low-power" });
  if (!gl) return null;

  const vs = compile(gl, gl.VERTEX_SHADER, VERT);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);

  // one oversized triangle covers the screen
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "aPos");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  const u = (n) => gl.getUniformLocation(prog, n);
  const U = { res: u("uRes"), time: u("uTime"), mouse: u("uMouse"), amt: u("uMouseAmt"), scroll: u("uScroll"), bg: u("uBg"), line: u("uLine"), accent: u("uAccent") };

  // Resolve theme tokens (light-dark() etc.) to real RGB via a throwaway element
  const probe = document.createElement("i");
  probe.style.cssText = "position:absolute;width:0;height:0;visibility:hidden";
  document.body.append(probe);
  const token = (name) => {
    probe.style.color = `var(${name})`;
    const nums = getComputedStyle(probe).color.match(/[\d.]+/g).map(Number);
    return getComputedStyle(probe).color.startsWith("color(") ? nums.slice(0, 3) : nums.slice(0, 3).map((n) => n / 255);
  };
  const setColors = () => {
    gl.uniform3fv(U.bg, token("--bg"));
    gl.uniform3fv(U.line, token("--text-3"));
    gl.uniform3fv(U.accent, token("--accent"));
  };

  const mouse = { x: 0.7, y: 0.6, tx: 0.7, ty: 0.6, amt: 0, tamt: 0 };
  let raf = 0, last = 0, clock = 18;

  const resize = () => {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    // The layer now covers the whole page, so cap the pixel count to keep it light.
    // The contours are anti-aliased in the shader, so a slightly softer render still looks crisp.
    const scale = Math.min(dpr, Math.sqrt(1.5e6 / Math.max(1, r.width * r.height)));
    canvas.width = Math.max(2, Math.round(r.width * scale));
    canvas.height = Math.max(2, Math.round(r.height * scale));
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(U.res, canvas.width, canvas.height);
  };

  const draw = () => {
    gl.uniform1f(U.time, clock);
    gl.uniform2f(U.mouse, mouse.x, mouse.y);
    gl.uniform1f(U.amt, mouse.amt);
    // the terrain drifts as you scroll, so the page feels like it travels across the map
    gl.uniform1f(U.scroll, window.scrollY / Math.max(1, window.innerHeight) * 0.7);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const frame = (now) => {
    raf = 0;
    const dt = Math.min((now - last) / 1000 || 0, 0.05);
    last = now;
    clock += dt;
    mouse.x += (mouse.tx - mouse.x) * Math.min(1, dt * 6);
    mouse.y += (mouse.ty - mouse.y) * Math.min(1, dt * 6);
    mouse.amt += (mouse.tamt - mouse.amt) * Math.min(1, dt * 4);
    draw();
    if (!document.hidden) raf = requestAnimationFrame(frame);
  };
  const start = () => { if (!raf && !reduceMotion) { last = performance.now(); raf = requestAnimationFrame(frame); } };

  const point = (e) => {
    // the layer is fixed to the viewport, so the pointer maps straight onto it
    mouse.tx = Math.min(1, Math.max(0, e.clientX / window.innerWidth));
    mouse.ty = Math.min(1, Math.max(0, 1 - e.clientY / window.innerHeight));
    mouse.tamt = 1;
    if (reduceMotion) { mouse.x = mouse.tx; mouse.y = mouse.ty; mouse.amt = mouse.tamt; draw(); }
  };
  window.addEventListener("pointermove", point, { passive: true });
  document.documentElement.addEventListener("pointerleave", () => { mouse.tamt = 0; if (reduceMotion) { mouse.amt = 0; draw(); } });

  document.addEventListener("visibilitychange", () => { if (!document.hidden) start(); });
  new ResizeObserver(() => { resize(); draw(); }).observe(canvas);
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); cancelAnimationFrame(raf); raf = 0; });

  setColors();
  resize();
  draw();
  start();

  return { refresh() { setColors(); draw(); } };
}
