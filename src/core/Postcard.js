import { drawCrystalGreeting, fontFor, words } from './PostcardLayout.js';

function canvasBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('PNG 编码为空')), 'image/png');
  });
}

// Wide shots keep the original DOM anchors, bottom grade and particle title.
function drawWide(ctx, { width, height, wide, fonts, sceneTitle }) {
  const shade = ctx.createLinearGradient(0, height * .64, 0, height);
  shade.addColorStop(0, 'rgba(2,6,14,0)');
  shade.addColorStop(1, 'rgba(2,6,14,.22)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, height * .64, width, height * .36);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const colors = ['rgba(211,226,232,.72)', 'rgba(229,238,240,.90)', 'rgba(237,242,243,.96)'];
  words.forEach((text, i) => {
    if (i === 1 && sceneTitle) return;
    const size = wide.sizes[i];
    ctx.font = fontFor(fonts, i, size);
    if (wide.tracking && 'letterSpacing' in ctx) ctx.letterSpacing = `${i === 0 ? wide.tracking : 0}px`;
    if (i === 2 && fonts.script === 'Georgia, serif') {
      const m = ctx.measureText(text);
      const ink = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
      if (ink > width * .91) ctx.font = fontFor(fonts, i, size * width * .91 / ink);
    }
    ctx.fillStyle = colors[i];
    ctx.fillText(text, wide.x, wide.y[i]);
  });
}

export async function createPostcard(source, layout) {
  const { width, height, fonts, sceneTitle } = layout;
  const output = document.createElement('canvas');
  output.width = width;
  output.height = height;
  const context = output.getContext('2d', { alpha: false });
  if (!context) throw new Error('无法创建明信片画布');
  context.drawImage(source, 0, 0, width, height);
  if (layout.crystal) drawCrystalGreeting(context, layout);
  else drawWide(context, layout);

  const blob = await canvasBlob(output);
  const family = fonts.title === 'Cinzel' ? 'cinzel' : fonts.title === 'Inter' ? 'inter' : 'system';
  return {
    blob, width, height,
    filename: 'XSY-winter-postcard.png',
    text: [...words],
    titleSource: sceneTitle ? `scene-${family}-particles` : `local-${family}-text`,
  };
}
