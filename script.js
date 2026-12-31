// Draws the hero ring out of the skill names listed on the page.
// It reads them from the Skills section, so editing that list updates the ring.
(() => {
  const box = document.querySelector(".ring");
  const canvas = box?.querySelector("canvas");
  const label = box?.querySelector(".ring-label");
  const items = [...document.querySelectorAll(".skill-row li")];
  const ctx = canvas?.getContext("2d");
  if (!ctx || !items.length) return;

  const css = getComputedStyle(document.documentElement);
  const color = (name) => css.getPropertyValue(name).trim();
  const PAPER = color("--paper"), RED = color("--red"), MONO = color("--mono");
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const REACH = 60; // how far the pointer pushes letters, in px

  // One long run of letters, each remembering which skill it came from.
  const letters = items.flatMap((li, i) =>
    [...li.textContent.trim().toLowerCase().replace(/\s+/g, "-"), " "].map((ch) => ({ ch, i })));

  let glyphs = [], size = 0, cellW = 6, cellH = 8, pointer = null, hover = -1, queued = false;

  // The picture: a hash ring with eight nodes, one of them the leader, around the initials.
  function shape(paint, s, red) {
    const c = s / 2, r = s * 0.41;
    paint.fillStyle = paint.strokeStyle = "#fff";
    if (!red) {
      paint.lineWidth = s * 0.035;
      paint.beginPath(); paint.arc(c, c, r, 0, 7); paint.stroke();
      paint.lineWidth = s * 0.014;
      paint.beginPath(); paint.arc(c, c, s * 0.315, 0, 7); paint.stroke();
      paint.font = `700 ${s * 0.4}px "Redaction", Georgia, serif`;
      paint.textAlign = "center"; paint.textBaseline = "alphabetic";
      const m = paint.measureText("YI");
      paint.fillText("YI", c, c + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    }
    for (let n = 0; n < 8; n++) {
      const leader = n === 7;
      if (red !== leader) continue;
      const a = (n / 8) * Math.PI * 2;
      paint.beginPath();
      paint.arc(c + r * Math.cos(a), c + r * Math.sin(a), s * 0.066, 0, 7);
      paint.fill();
    }
  }

  function mask(red) {
    const m = document.createElement("canvas");
    m.width = m.height = Math.ceil(size);
    const paint = m.getContext("2d", { willReadFrequently: true });
    shape(paint, size, red);
    const { data, width } = paint.getImageData(0, 0, m.width, m.height);
    return (x, y) => data[(Math.floor(y) * width + Math.floor(x)) * 4 + 3] > 110;
  }

  function layout() {
    size = box.clientWidth;
    if (!size) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = canvas.height = Math.round(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cellW = Math.max(3.4, size / 100);
    cellH = cellW * 1.4;
    const white = mask(false), red = mask(true);
    glyphs = [];
    let k = 0;
    for (let y = cellH / 2; y < size; y += cellH) {
      for (let x = cellW / 2; x < size; x += cellW) {
        const isRed = red(x, y);
        if (!isRed && !white(x, y)) continue;
        glyphs.push({ x, y, red: isRed, ...letters[k++ % letters.length] });
      }
    }
    draw();
  }

  function draw() {
    queued = false;
    ctx.clearRect(0, 0, size, size);
    ctx.font = `${cellW * 1.6}px ${MONO}`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (const g of glyphs) {
      let { x, y } = g;
      const on = g.i === hover;
      if (pointer && !on && !calm.matches) {
        const dx = x - pointer.x, dy = y - pointer.y, d = Math.hypot(dx, dy) || 1;
        if (d < REACH) { const push = (1 - d / REACH) ** 2 * 12; x += (dx / d) * push; y += (dy / d) * push; }
      }
      ctx.fillStyle = on || g.red ? RED : PAPER;
      ctx.globalAlpha = on ? 1 : hover >= 0 ? 0.5 : 0.85;
      ctx.fillText(g.ch, x, y);
    }
    ctx.globalAlpha = 1;
  }
  const redraw = () => { if (!queued) { queued = true; requestAnimationFrame(draw); } };

  function aim(e) {
    const r = canvas.getBoundingClientRect();
    pointer = { x: e.clientX - r.left, y: e.clientY - r.top };
    let best = 14; hover = -1;
    for (const g of glyphs) {
      const d = Math.hypot(g.x - pointer.x, g.y - pointer.y);
      if (d < best && g.ch !== " ") { best = d; hover = g.i; }
    }
    label.hidden = hover < 0;
    canvas.style.cursor = hover < 0 ? "" : "pointer";
    if (hover >= 0) {
      label.textContent = items[hover].textContent;
      const x = Math.max(0, Math.min(pointer.x + 14, size - label.offsetWidth));
      label.style.transform = `translate(${x}px, ${Math.max(0, pointer.y - 38)}px)`;
    }
    redraw();
  }
  function leave() { pointer = null; hover = -1; label.hidden = true; redraw(); }

  canvas.addEventListener("pointermove", aim);
  canvas.addEventListener("pointerleave", leave);
  canvas.addEventListener("click", (e) => {
    aim(e);
    if (hover < 0) return;
    const li = items[hover];
    items.forEach((x) => x.classList.toggle("picked", x === li));
    li.scrollIntoView({ block: "center" });
    li.closest(".skill-row").querySelector("h3").dispatchEvent(new Event("scramble"));
    leave();
  });

  new ResizeObserver(layout).observe(box);
  document.fonts?.load('700 100px "Redaction"').then(layout, () => {});
  document.documentElement.classList.add("ring-ready");
})();

// Hovering a heading scrambles its letters, then they settle from left to right.
(() => {
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const LOWER = "abcdefghijklmnopqrstuvwxyz0123456789";
  const STEP = 28; // ms before each next letter settles
  const running = new WeakSet();

  const noise = (ch) => {
    if (!/[a-z0-9]/i.test(ch)) return ch;
    const r = LOWER[Math.floor(Math.random() * LOWER.length)];
    return ch === ch.toUpperCase() ? r.toUpperCase() : r;
  };

  function scramble(el) {
    if (calm.matches || running.has(el)) return;
    running.add(el);
    const text = el.textContent;
    el.setAttribute("aria-label", text);

    // Lock each word to its real width so the heading never re-wraps mid-animation.
    let at = 0;
    const words = text.split(" ").map((word) => {
      const span = document.createElement("span");
      span.className = "word";
      span.textContent = word;
      const part = { span, word, from: at };
      at += word.length + 1;
      return part;
    });
    el.replaceChildren(...words.flatMap((w, i) => (i ? [" ", w.span] : [w.span])));
    const widths = words.map((w) => w.span.getBoundingClientRect().width);
    words.forEach((w, i) => { w.span.style.width = `${widths[i]}px`; });

    const start = performance.now();
    const frame = (now) => {
      const settled = Math.floor((now - start) / STEP);
      if (settled >= text.length) {
        el.textContent = text;
        el.removeAttribute("aria-label");
        running.delete(el);
        return;
      }
      for (const { span, word, from } of words) {
        span.textContent = [...word].map((ch, i) => (from + i < settled ? ch : noise(ch))).join("");
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  for (const el of document.querySelectorAll("h1 span, h2, h3")) {
    el.addEventListener("pointerenter", () => scramble(el));
    el.addEventListener("scramble", () => scramble(el));
  }
})();

// Project names show a preview card that trails the pointer.
// Set the picture with data-peek="path/to/image" on the project's <h3>.
(() => {
  const card = document.querySelector(".peek");
  if (!card) return;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const mouse = matchMedia("(hover: hover) and (pointer: fine)");
  const goal = { x: 0, y: 0 }, pos = { x: 0, y: 0 };
  let frame = 0, edge = 0;

  function follow() {
    const ease = calm.matches ? 1 : 0.2;
    pos.x += (goal.x - pos.x) * ease;
    pos.y += (goal.y - pos.y) * ease;
    card.style.transform = `translate(${pos.x}px, ${pos.y}px)`;
    const moving = Math.abs(goal.x - pos.x) > 0.5 || Math.abs(goal.y - pos.y) > 0.5;
    frame = moving ? requestAnimationFrame(follow) : 0;
  }
  function aim(e) {
    const w = card.offsetWidth, h = card.offsetHeight;
    // Sit just past the end of the name so it stays readable, or as far right as fits.
    goal.x = Math.max(16, Math.min(Math.max(e.clientX, edge) + 32, innerWidth - 16 - w));
    goal.y = Math.min(Math.max(16, e.clientY - h / 2), innerHeight - 16 - h);
    frame ||= requestAnimationFrame(follow);
  }
  const hide = () => card.classList.remove("is-on");

  for (const name of document.querySelectorAll("[data-peek]")) {
    new Image().src = name.dataset.peek; // load ahead so the first hover isn't blank
    name.addEventListener("pointerenter", (e) => {
      if (!mouse.matches) return;
      const text = document.createRange();
      text.selectNodeContents(name);
      edge = text.getBoundingClientRect().right;
      card.style.backgroundImage = `url("${name.dataset.peek}")`;
      aim(e);
      Object.assign(pos, goal);
      card.classList.add("is-on");
    });
    name.addEventListener("pointermove", (e) => {
      if (!mouse.matches) return;
      aim(e);
      card.classList.add("is-on");
    });
    name.addEventListener("pointerleave", hide);
  }
  addEventListener("scroll", hide, { passive: true });
})();

// Space: small white dots drift slowly behind the page and part around the cursor.
(() => {
  const HOLE = 110;     // radius of the empty circle around the cursor, in px
  const REACH = 190;    // dots out to here are squeezed outward to make room
  const DENSITY = 4500; // one dot per this many square px
  const SPEED = 9;      // average drift, in px per second

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  canvas.className = "space";
  canvas.setAttribute("aria-hidden", "true");
  document.body.prepend(canvas);

  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  let w = 0, h = 0, dots = [], cursor = null, last = 0, frame = 0;

  // Nearer dots are bigger, brighter and faster, which gives the field some depth.
  function dot() {
    const near = Math.random() ** 2;
    const angle = -0.35 + (Math.random() - 0.5) * 1.2;
    const speed = SPEED * (0.5 + near * 1.6);
    return {
      x: Math.random() * w, y: Math.random() * h,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      r: 0.6 + near * 0.9, alpha: 0.3 + near * 0.5,
      dx: 0, dy: 0, // current push away from the cursor
    };
  }

  function resize() {
    const oldW = w, oldH = h;
    w = canvas.clientWidth; h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (oldW && oldH) for (const d of dots) { d.x *= w / oldW; d.y *= h / oldH; }
    const count = Math.min(600, Math.round((w * h) / DENSITY));
    dots.length = Math.min(dots.length, count);
    while (dots.length < count) dots.push(dot());
    paint(0);
  }

  function paint(dt) {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#fff";
    const ease = 1 - Math.exp(-dt * 9);
    for (const d of dots) {
      // Wrap a little outside the edges so dots never pop in or out of view.
      d.x = ((d.x + d.vx * dt + 10) % (w + 20) + w + 20) % (w + 20) - 10;
      d.y = ((d.y + d.vy * dt + 10) % (h + 20) + h + 20) % (h + 20) - 10;
      let gx = 0, gy = 0;
      if (cursor) {
        const ox = d.x - cursor.x, oy = d.y - cursor.y, dist = Math.hypot(ox, oy) || 0.01;
        if (dist < REACH) {
          const push = HOLE + dist * (1 - HOLE / REACH) - dist;
          gx = (ox / dist) * push; gy = (oy / dist) * push;
        }
      }
      d.dx += (gx - d.dx) * ease;
      d.dy += (gy - d.dy) * ease;
      // Pushed dots brighten, so the edge of the circle shows.
      ctx.globalAlpha = Math.min(1, d.alpha + Math.hypot(d.dx, d.dy) / HOLE * 0.6);
      ctx.beginPath();
      ctx.arc(d.x + d.dx, d.y + d.dy, d.r, 0, 7);
      ctx.fill();
    }
  }

  function tick(now) {
    paint(Math.min((now - last) / 1000, 0.05));
    last = now;
    frame = requestAnimationFrame(tick);
  }
  function start() {
    cancelAnimationFrame(frame);
    if (calm.matches) { cursor = null; for (const d of dots) d.dx = d.dy = 0; paint(0); return; }
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  const point = (e) => { cursor = { x: e.clientX, y: e.clientY }; };
  const release = () => { cursor = null; };
  addEventListener("pointermove", point, { passive: true });
  addEventListener("pointerdown", point, { passive: true });
  addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") release(); });
  addEventListener("pointercancel", release);
  document.documentElement.addEventListener("pointerleave", release);
  addEventListener("blur", release);

  new ResizeObserver(resize).observe(canvas);
  calm.addEventListener("change", start);
  start();
})();
