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
    leave();
  });

  new ResizeObserver(layout).observe(box);
  document.fonts?.load('700 100px "Redaction"').then(layout, () => {});
  document.documentElement.classList.add("ring-ready");
})();
