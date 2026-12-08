import * as THREE from 'three';

export function createRadialTexture({ size = 128, rays = false } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  const center = size / 2;
  const gradient = context.createRadialGradient(center, center, 0, center, center, center);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  if (rays) {
    gradient.addColorStop(0.045, 'rgba(255,255,255,.82)');
    gradient.addColorStop(0.15, 'rgba(255,255,255,.07)');
    gradient.addColorStop(0.42, 'rgba(255,255,255,0)');
  } else {
    gradient.addColorStop(0.12, 'rgba(255,255,255,.88)');
    gradient.addColorStop(0.38, 'rgba(255,255,255,.22)');
  }
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);

  if (rays) {
    context.globalCompositeOperation = 'lighter';
    for (let index = 0; index < 4; index += 1) {
      context.save();
      context.translate(center, center);
      context.rotate((index * Math.PI) / 4);
      const beam = context.createLinearGradient(-center, 0, center, 0);
      beam.addColorStop(0, 'rgba(255,255,255,0)');
      beam.addColorStop(0.46, 'rgba(255,255,255,.05)');
      beam.addColorStop(0.5, 'rgba(255,255,255,.82)');
      beam.addColorStop(0.54, 'rgba(255,255,255,.05)');
      beam.addColorStop(1, 'rgba(255,255,255,0)');
      context.fillStyle = beam;
      const width = index % 2 === 0 ? 1.2 : 0.65;
      context.fillRect(-center, -width / 2, size, width);
      context.restore();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}
