import * as THREE from 'three';
import { CONFIG, selectQuality } from '../config.js';
import { clamp01, smootherstep } from '../utils/random.js';
import { createTree } from '../scene/Tree.js';
import { createGround } from '../scene/Ground.js';
import { createSnow } from '../scene/Snow.js';
import { createAurora } from '../scene/Aurora.js';
import { createPostProcessing } from '../scene/PostProcessing.js';
import { createInteraction } from './Interaction.js';

export class Experience {
  constructor({ canvas, onError }) {
    this.canvas = canvas;
    this.onError = onError;
    this.params = new URLSearchParams(window.location.search);
    this.record = this.params.get('record') === '1';
    this.reviewState = ['tree', 'scatter'].includes(this.params.get('state')) ? this.params.get('state') : null;
    this.motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.reducedMotion = this.motionQuery.matches;
    this.quality = selectQuality();
    this.raf = null;
    this.lastNow = 0;
    this.time = this.reducedMotion || this.reviewState ? 7.5 : 0;
    this.intro = !this.record && !this.reducedMotion && !this.reviewState;
    this.gather = this.reducedMotion || this.reviewState === 'tree' ? 1 : 0;
    this.targetGather = this.reviewState === 'scatter' ? 0 : 1;
    this.ready = false;
    this.disposed = false;
    this.failed = false;
    this.lastCssGather = -1;
    this.performance = { windows: [], frames: 0, elapsed: 0 };
    document.body.classList.toggle('is-record', this.record);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.setClearColor(new THREE.Color(CONFIG.palette.clear), 1);
    this.renderer.info.autoReset = false;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      CONFIG.camera.fov, 1, CONFIG.camera.near, CONFIG.camera.far,
    );
    this.aurora = createAurora(this.scene, this.quality);
    this.ground = createGround(this.scene, this.quality);
    this.tree = createTree(this.scene, this.quality);
    this.snow = createSnow(this.scene, this.quality);
    this.interaction = createInteraction({
      canvas,
      camera: this.camera,
      disabled: this.record,
      reducedMotion: this.reducedMotion,
      onToggle: () => this.toggle(),
    });

    this.resize();
    this.post = createPostProcessing(
      this.renderer, this.scene, this.camera,
      this.width, this.height, this.pixelRatio,
    );

    this.onResize = () => this.resize();
    this.onVisibility = () => this.handleVisibility();
    this.onMotionChange = (event) => this.handleMotionPreference(event.matches);
    this.onContextLost = (event) => {
      event.preventDefault();
      this.fail(new Error('WebGL context lost'), '图形上下文已中断。请关闭其他高负载页面后重新尝试。');
    };
    this.onPageHide = (event) => {
      if (!event.persisted) this.dispose();
    };
    window.addEventListener('resize', this.onResize, { passive: true });
    window.addEventListener('orientationchange', this.onResize, { passive: true });
    window.visualViewport?.addEventListener('resize', this.onResize, { passive: true });
    document.addEventListener('visibilitychange', this.onVisibility);
    this.motionQuery.addEventListener?.('change', this.onMotionChange);
    canvas.addEventListener('webglcontextlost', this.onContextLost);
    window.addEventListener('pagehide', this.onPageHide);

    this.announcer = document.getElementById('announcer');
    this.installDiagnostics();
    this.start();
  }

  resize() {
    if (this.disposed || this.failed) return;
    const bounds = this.canvas.getBoundingClientRect();
    const width = Math.max(1, Math.round(bounds.width || window.innerWidth));
    const height = Math.max(1, Math.round(bounds.height || window.innerHeight));
    const pixelRatio = Math.min(Math.max(window.devicePixelRatio || 1, 1), this.quality.dprCap);
    this.width = width;
    this.height = height;
    this.pixelRatio = pixelRatio;

    const aspect = width / height;
    const halfFov = THREE.MathUtils.degToRad(CONFIG.camera.fov * 0.5);
    const fitWidth = CONFIG.tree.radius * 2 * CONFIG.camera.fitPadding;
    const fitHeight = (CONFIG.tree.height + 1.25) * CONFIG.camera.fitPadding;
    const widthDistance = fitWidth / (2 * Math.tan(halfFov) * aspect);
    const heightDistance = fitHeight / (2 * Math.tan(halfFov));
    this.baseDistance = Math.max(CONFIG.camera.distance, widthDistance, heightDistance);

    this.camera.aspect = aspect;
    this.camera.position.set(0, CONFIG.camera.height, this.baseDistance);
    this.camera.lookAt(0, CONFIG.camera.targetY, 0);
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height, false);
    this.post?.resize(width, height, pixelRatio);
    this.aurora.resize(width, height, pixelRatio);
    this.tree.setPixelRatio(pixelRatio, height);
    this.ground.setPixelRatio(pixelRatio, height);
    this.snow.setPixelRatio(pixelRatio, height);
    this.interaction?.controls.target.set(0, CONFIG.camera.targetY, 0);
    this.interaction?.controls.update();
  }

  toggle() {
    if (this.record || this.failed) return;
    this.intro = false;
    this.targetGather = this.gather > 0.5 ? 0 : 1;
    if (this.reducedMotion) this.gather = this.targetGather;
    if (this.announcer) this.announcer.textContent = this.targetGather ? '星尘汇聚成树' : '圣诞树散开为星尘';
  }

  recordGather(time) {
    const timeline = CONFIG.record;
    const t = time % timeline.duration;
    if (t < timeline.gatherEnd) return smootherstep(t / timeline.gatherEnd);
    if (t < timeline.holdEnd) return 1;
    if (t < timeline.scatterEnd) {
      return 1 - smootherstep((t - timeline.holdEnd) / (timeline.scatterEnd - timeline.holdEnd));
    }
    if (t < timeline.quietEnd) return 0;
    if (t < timeline.regatherEnd) {
      return smootherstep((t - timeline.quietEnd) / (timeline.regatherEnd - timeline.quietEnd));
    }
    return 1;
  }

  updateGather(delta) {
    if (this.record) {
      this.gather = this.recordGather(this.time);
      return;
    }
    if (this.reducedMotion || this.reviewState) {
      this.gather = this.targetGather;
      return;
    }
    if (this.intro) {
      this.gather = smootherstep(this.time / CONFIG.tree.introDuration);
      if (this.time >= CONFIG.tree.introDuration) {
        this.gather = 1;
        this.intro = false;
      }
      return;
    }
    const response = 1 - Math.exp(-CONFIG.tree.morphResponse * delta);
    this.gather += (this.targetGather - this.gather) * response;
    if (Math.abs(this.targetGather - this.gather) < 0.001) this.gather = this.targetGather;
  }

  updateCamera() {
    if (!this.record) {
      this.interaction.controls.update();
      return;
    }
    const orbit = Math.sin(this.time * 0.11) * CONFIG.record.cameraOrbit;
    const radius = this.baseDistance + Math.sin(this.time * 0.14) * CONFIG.record.cameraBreath;
    this.camera.position.set(
      Math.sin(orbit) * radius,
      CONFIG.camera.height + Math.sin(this.time * 0.09) * 0.08,
      Math.cos(orbit) * radius,
    );
    this.camera.lookAt(0, CONFIG.camera.targetY, 0);
  }

  start() {
    if (this.raf !== null || this.disposed || this.failed || document.hidden) return;
    this.lastNow = performance.now();
    this.raf = requestAnimationFrame((now) => this.frame(now));
  }

  stop() {
    if (this.raf !== null) cancelAnimationFrame(this.raf);
    this.raf = null;
  }

  handleVisibility() {
    if (document.hidden) this.stop();
    else this.start();
  }

  handleMotionPreference(reduced) {
    this.reducedMotion = reduced;
    this.interaction.setReducedMotion(reduced);
    if (reduced) {
      this.time = 7.5;
      this.intro = false;
      this.gather = this.targetGather;
    }
  }

  markReady() {
    if (this.ready) return;
    this.ready = true;
    window.__AURORA_READY__ = true;
    window.clearTimeout(window.__auroraBootGuard);
    document.body.classList.add('is-ready');
    const loading = document.getElementById('loading');
    loading?.classList.add('is-ready');
    window.setTimeout(() => { if (loading) loading.hidden = true; }, 800);
  }

  recordPerformance(rawDelta) {
    if (!this.ready || rawDelta <= 0 || rawDelta > CONFIG.motion.longFrame) return;
    const perf = this.performance;
    perf.frames += 1;
    perf.elapsed += rawDelta;
    if (perf.elapsed >= 1) {
      perf.windows.push(perf.frames / perf.elapsed);
      if (perf.windows.length > 120) perf.windows.shift();
      perf.frames = 0;
      perf.elapsed = 0;
    }
  }

  frame(now) {
    this.raf = null;
    if (this.disposed || this.failed || document.hidden) return;
    const rawDelta = Math.max(0, (now - this.lastNow) / 1000);
    this.lastNow = now;
    const delta = Math.min(rawDelta, CONFIG.motion.maxDelta);
    try {
      if (!this.reducedMotion) this.time += delta;
      this.updateGather(delta);
      const motionScale = this.reducedMotion ? 0 : 1;
      this.tree.update(this.time, this.gather, this.camera, motionScale);
      this.ground.update(this.time);
      this.snow.update(this.time);
      this.aurora.update(this.time);
      this.updateCamera();
      if (Math.abs(this.gather - this.lastCssGather) > 0.003) {
        document.documentElement.style.setProperty('--gather', this.gather.toFixed(3));
        this.lastCssGather = this.gather;
      }
      this.renderer.info.reset();
      this.post.render(this.time, delta);
      this.markReady();
      this.recordPerformance(rawDelta);
      this.raf = requestAnimationFrame((next) => this.frame(next));
    } catch (error) {
      this.fail(error, '雪景渲染遇到问题，已切换为静态画面。请重新尝试。');
    }
  }

  gpuDescription() {
    const gl = this.renderer.getContext();
    const extension = gl.getExtension('WEBGL_debug_renderer_info');
    return extension ? gl.getParameter(extension.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  }

  installDiagnostics() {
    window.__AURORA__ = {
      getDiagnostics: () => {
        const windows = this.performance.windows;
        const average = windows.length ? windows.reduce((sum, fps) => sum + fps, 0) / windows.length : 0;
        return {
          ready: this.ready,
          failed: this.failed,
          qualityTier: this.quality.tier,
          treeParticles: this.tree.count,
          groundParticles: this.ground.count,
          snowParticles: this.snow.count,
          dpr: this.pixelRatio,
          dprCap: this.quality.dprCap,
          viewport: { width: this.width, height: this.height },
          fpsAverage: Number(average.toFixed(2)),
          fpsMinimum: Number((windows.length ? Math.min(...windows) : 0).toFixed(2)),
          fpsWindows: windows.map((fps) => Number(fps.toFixed(2))),
          gather: Number(this.gather.toFixed(4)),
          state: this.gather > 0.995 ? 'tree' : this.gather < 0.005 ? 'scatter' : 'morphing',
          record: this.record,
          reducedMotion: this.reducedMotion,
          hidden: document.hidden,
          animationActive: this.raf !== null,
          time: Number(this.time.toFixed(3)),
          gpu: this.gpuDescription(),
          camera: {
            position: this.camera.position.toArray().map((value) => Number(value.toFixed(4))),
            distance: Number(this.camera.position.distanceTo(this.interaction.controls.target).toFixed(4)),
          },
          drawCalls: this.renderer.info.render.calls,
        };
      },
      resetPerformance: () => {
        this.performance.windows = [];
        this.performance.frames = 0;
        this.performance.elapsed = 0;
      },
    };
  }

  fail(error, message) {
    if (this.failed) return;
    this.failed = true;
    this.stop();
    this.onError(error, message);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.stop();
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onResize);
    window.visualViewport?.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.motionQuery.removeEventListener?.('change', this.onMotionChange);
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    window.removeEventListener('pagehide', this.onPageHide);
    this.interaction.dispose();
    this.tree.dispose();
    this.ground.dispose();
    this.snow.dispose();
    this.aurora.dispose();
    this.post.dispose();
    this.renderer.dispose();
  }
}
