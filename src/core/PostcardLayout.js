// All measurements and clearances below are in output pixels, not WebGL pixels.
export const words = ['A WINTER LETTER', 'XSY', 'Merry Christmas'];
const colors = ['rgba(209,229,239,.84)', 'rgba(235,244,248,.94)', 'rgba(246,242,235,.95)'];
const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));

function availableFonts(family) {
  // A failed web face can still pass a CSS fallback check. Use the loaded faces
  // and never override the title decision already made at scene startup.
  const loaded = new Set(Array.from(document.fonts).filter(f => f.status === 'loaded')
    .map(f => f.family.replace(/["']/g, '')));
  const sans = loaded.has('Inter') ? 'Inter' : 'Arial, sans-serif';
  return {
    sans,
    title: family === 'Cinzel' && loaded.has('Cinzel') ? 'Cinzel' : sans,
    script: loaded.has('Pinyon Script') ? '"Pinyon Script"' : 'Georgia, serif',
  };
}

export function fontFor(fonts, index, size) {
  if (index === 0) return `500 ${size}px ${fonts.sans}`;
  if (index === 1) return `${fonts.title === 'Cinzel' ? 450 : 500} ${size}px ${fonts.title}`;
  return `${fonts.script === 'Georgia, serif' ? 'italic ' : ''}400 ${size}px ${fonts.script}`;
}

// Snapshot only the geometry relevant to this frame. A paused scene may acquire
// a new script face or a different DOM lockup without advancing its clock.
export function captureLayout({ width, height, family, sceneTitle, bounds }) {
  if (!(width > 0 && height > 0)) throw new Error('当前画面尺寸无效');
  const scale = Math.min(2, 1600 / Math.max(width, height));
  const layout = { width: Math.round(width * scale), height: Math.round(height * scale),
    fonts: availableFonts(family), sceneTitle };
  if (bounds && !bounds.fullyOffscreen && !sceneTitle) {
    const sx = layout.width / bounds.viewportWidth, sy = layout.height / bounds.viewportHeight;
    layout.crystal = { x: bounds.centerX * sx, y: bounds.centerY * sy, r: bounds.diameter * Math.max(sx, sy) / 2 };
    return layout;
  }
  const lockup = document.getElementById('identity-lockup');
  const target = document.getElementById('xsy-target')?.getBoundingClientRect();
  const kicker = lockup?.querySelector('.identity-kicker')?.getBoundingClientRect();
  const script = lockup?.querySelector('.identity-script');
  if (!target || !kicker || !script) throw new Error('祝福锁版不可用');
  const rect = lockup.getBoundingClientRect();
  const middle = line => (line.top + line.height / 2) * scale;
  layout.wide = {
    x: (rect.left + rect.width / 2) * scale,
    tracking: document.body.classList.contains('valley') ? parseFloat(getComputedStyle(lockup.querySelector('.identity-kicker')).letterSpacing) * scale || 0 : 0,
    y: [middle(kicker), middle(target), middle(script.getBoundingClientRect())],
    sizes: [Math.max(9, kicker.height * .72 * scale), Math.max(34, target.height * .58 * scale),
      parseFloat(getComputedStyle(script).fontSize) * scale],
  };
  return layout;
}

function applyType(ctx, line) {
  ctx.font = line.font;
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${line.spacing}px`;
}

function measure(ctx, fonts, unit, scale, compact) {
  const sizes = [Math.max(14, unit * .025 * Math.sqrt(scale)), unit * .132 * scale,
    unit * (fonts.script === 'Georgia, serif' ? .078 : .094) * scale * compact];
  if (sizes[1] < 48 || sizes[2] < 28) return null;
  let height = 0;
  const lines = words.map((text, i) => {
    const line = { text, font: fontFor(fonts, i, sizes[i]), spacing: sizes[i] * [.18, .085, 0][i] };
    applyType(ctx, line);
    const m = ctx.measureText(text);
    const width = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
    const dx = (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2;
    const top = height + unit * scale * [0, .032, .024][i];
    const baseline = top + m.actualBoundingBoxAscent;
    height = baseline + m.actualBoundingBoxDescent;
    return { ...line, width, dx, top, baseline, bottom: height };
  });
  return { lines, width: Math.max(...lines.map(line => line.width)), height };
}

// Each line has its own ink rectangle. In a corner the short lines can sit
// closer to the crystal than the script's swashes without moving independently.
function clearance(lines, x, top, c) {
  return Math.min(...lines.map(line => Math.hypot(
    Math.max(0, Math.abs(x - c.x) - line.width / 2),
    Math.max(0, top + line.top - c.y, c.y - top - line.bottom),
  ) - c.r));
}

export function drawCrystalGreeting(ctx, { width: w, height: h, fonts, crystal: c }) {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const short = Math.min(w, h), unit = Math.min(short, 1000);
  const edge = short * .046, guard = edge + 1; // Allow for raster rounding at the ink boundary.
  const midX = w / 2, midY = h / 2;
  const oppositeX = clamp(midX + .36 * (midX - c.x), w * .34, w * .66);
  const oppositeY = clamp(midY + .36 * (midY - c.y), h * .34, h * .66);
  const north = c.y - c.r, south = h - c.y - c.r, west = c.x - c.r, east = w - c.x - c.r;
  let best = null;
  for (const scale of [1, .92, .84, .76, .68, .60, .52, .44, .36]) {
    for (const compact of [1, .82]) {
      const box = measure(ctx, fonts, unit, scale, compact);
      if (!box) continue;
      const a = edge + box.width / 2, b = edge + box.height / 2;
      if (!(a <= midX && b <= midY)) continue;
      function tryPosition(x, y, axis, room) {
        x = clamp(x, a, w - a);
        const top = clamp(y, b, h - b) - box.height / 2;
        const gap = clearance(box.lines, x, top, c);
        if (!(gap >= guard)) return;
        const preference = axis === 'corner' ? -.25 : (axis === 'vertical') === (h >= w) ? .13 : 0;
        const score = scale * 2 + compact * .4 + preference + .26 * clamp(room / short, 0, 1)
          + .13 * Math.min(gap / short, .3);
        if (!best || score > best.score + 1e-6) best = { lines: box.lines, x, top, score };
      }
      tryPosition(oppositeX, h - south * .51, 'vertical', south);
      tryPosition(oppositeX, north * .51, 'vertical', north);
      tryPosition(west * .51, oppositeY, 'horizontal', west);
      tryPosition(w - east * .51, oppositeY, 'horizontal', east);
      for (const x of [a, w - a]) for (const y of [h - b, b]) tryPosition(x, y, 'corner', 0);
    }
    // Even a perfect placement at the next smaller scale cannot improve this.
    if (best && best.score >= (scale - .08) * 2 + .4 + .13 + .26 + .039) break;
  }
  if (!best) throw new Error('当前画幅没有足够留白放下完整祝福，请调整画幅后再保存');
  best.lines.forEach((line, i) => {
    applyType(ctx, line);
    ctx.fillStyle = colors[i];
    ctx.fillText(line.text, best.x + line.dx, best.top + line.baseline);
  });
}
