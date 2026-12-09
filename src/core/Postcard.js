function canvasBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('PNG 编码为空')), 'image/png');
  });
}

export async function createPostcard({ source, width, height, render }) {
  if (!source || width <= 0 || height <= 0) throw new Error('当前画面尺寸无效');
  await Promise.all([
    document.fonts.load('450 100px Cinzel'),
    document.fonts.load('500 16px Inter'),
    document.fonts.load('400 48px "Pinyon Script"'),
  ]);
  await document.fonts.ready;

  const outputScale = Math.min(2, 1600 / Math.max(width, height));
  const output = document.createElement('canvas');
  output.width = Math.round(width * outputScale);
  output.height = Math.round(height * outputScale);
  const context = output.getContext('2d', { alpha: false });
  if (!context) throw new Error('无法创建明信片画布');
  const sceneTitleVisible = render();
  context.drawImage(source, 0, 0, output.width, output.height);

  const lockup = document.getElementById('identity-lockup');
  const target = document.getElementById('xsy-target');
  const kicker = lockup?.querySelector('.identity-kicker');
  const script = lockup?.querySelector('.identity-script');
  const lockupRect = lockup?.getBoundingClientRect();
  const targetRect = target?.getBoundingClientRect();
  if (!lockupRect || !targetRect || !kicker || !script) throw new Error('祝福锁版不可用');

  // 只为明信片阅读补一层很淡的底部压暗，不改变主场景曝光。
  const shade = context.createLinearGradient(0, output.height * 0.64, 0, output.height);
  shade.addColorStop(0, 'rgba(2,6,14,0)');
  shade.addColorStop(1, 'rgba(2,6,14,.22)');
  context.fillStyle = shade;
  context.fillRect(0, output.height * 0.64, output.width, output.height * 0.36);

  const centerX = (lockupRect.left + lockupRect.width / 2) * outputScale;
  const kickerRect = kicker.getBoundingClientRect();
  const scriptRect = script.getBoundingClientRect();
  const scriptStyle = getComputedStyle(script);
  context.textAlign = 'center';
  context.textBaseline = 'middle';

  context.font = `500 ${Math.max(9, kickerRect.height * 0.72 * outputScale)}px Inter`;
  context.fillStyle = 'rgba(211,226,232,.72)';
  context.fillText('A WINTER LETTER', centerX, (kickerRect.top + kickerRect.height / 2) * outputScale);

  if (!sceneTitleVisible) {
    const titleSize = Math.max(34, targetRect.height * 0.58 * outputScale);
    context.font = `450 ${titleSize}px Cinzel`;
    context.fillStyle = 'rgba(229,238,240,.90)';
    context.fillText('XSY', centerX, (targetRect.top + targetRect.height / 2) * outputScale);
  }

  context.font = `400 ${parseFloat(scriptStyle.fontSize) * outputScale}px "Pinyon Script"`;
  context.fillStyle = 'rgba(237,242,243,.96)';
  context.fillText('Merry Christmas', centerX, (scriptRect.top + scriptRect.height / 2) * outputScale);

  const blob = await canvasBlob(output);
  return {
    blob,
    width: output.width,
    height: output.height,
    filename: 'XSY-winter-postcard.png',
    text: ['A WINTER LETTER', 'XSY', 'Merry Christmas'],
    titleSource: sceneTitleVisible ? 'scene-cinzel-particles' : 'local-cinzel-text',
  };
}
