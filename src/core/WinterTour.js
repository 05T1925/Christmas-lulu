import { CONFIG } from '../config.js';
import { smootherstep } from '../utils/random.js';

const CHAPTERS = [
  { title: '雪原全景', duration: 3.2, hold: 2.0, zoom: 0 },
  { title: '主树细粒', duration: 4.0, hold: 2.0, zoom: CONFIG.camera.presets.detail },
  { title: 'XSY 签名雪', duration: 5.5, hold: 3.0, zoom: CONFIG.camera.presets.flake },
  { title: '同源聚字与祝福', duration: 7.0, hold: 1.2, zoom: CONFIG.camera.presets.tree },
];

export function createWinterTour({ interaction, getReducedMotion, onChange, onRequestRender }) {
  let status = 'idle';
  let chapterIndex = 0;
  let elapsed = 0;
  let story = 0;
  let name = 0;
  let entrySnapshot = null;

  function updateNarrative() {
    if (chapterIndex < 3) { story = 0; name = 0; return; }
    story = smootherstep(elapsed / 4.2);
    name = smootherstep((elapsed - 4.2) / 1.6);
  }
  function viewTarget() {
    return {
      zoom: CHAPTERS[chapterIndex].zoom,
      yaw: CONFIG.camera.defaultYaw,
      pitch: CONFIG.camera.defaultPitch,
      anchor: [0, CONFIG.camera.targetY, 0],
      pan: [0, 0, 0],
    };
  }
  function changed() {
    updateNarrative();
    onChange?.();
    onRequestRender?.();
  }
  function start() {
    if (!entrySnapshot) entrySnapshot = interaction.captureView();
    status = 'playing'; chapterIndex = 0; elapsed = 0; story = 0; name = 0;
    interaction.applyTourTarget(viewTarget(), getReducedMotion());
    changed();
  }
  function pause() {
    if (status !== 'playing') return;
    status = 'paused'; changed();
  }
  function resume() {
    if (!['paused', 'takeover'].includes(status)) return;
    status = 'playing'; changed();
  }
  function takeover() {
    if (!['playing', 'paused'].includes(status)) return false;
    status = 'takeover'; changed(); return true;
  }
  function exit() {
    if (status === 'idle' || !entrySnapshot) return false;
    interaction.restoreView(entrySnapshot);
    entrySnapshot = null; status = 'idle'; chapterIndex = 0; elapsed = 0; story = 0; name = 0;
    changed(); return true;
  }

  return {
    get status() { return status; },
    get active() { return status !== 'idle'; },
    get playing() { return status === 'playing'; },
    get narrative() { return { story, name }; },
    toggle() {
      if (status === 'idle' || status === 'complete') start();
      else if (status === 'playing') pause();
      else resume();
    },
    pause,
    resume,
    takeover,
    exit,
    seekChapter(index) {
      if (!Number.isInteger(index) || index < 0 || index >= CHAPTERS.length) return false;
      if (!entrySnapshot) entrySnapshot = interaction.captureView();
      chapterIndex = index; elapsed = 0; status = 'playing';
      interaction.applyTourTarget(viewTarget(), getReducedMotion());
      changed(); return true;
    },
    update(delta) {
      if (status !== 'playing') return;
      const previousStatus = status, previousChapter = chapterIndex;
      elapsed = Math.min(CHAPTERS[chapterIndex].duration, elapsed + delta);
      if (elapsed >= CHAPTERS[chapterIndex].duration) {
        if (chapterIndex < CHAPTERS.length - 1) { chapterIndex += 1; elapsed = 0; }
        else { status = 'complete'; story = 1; name = 1; }
      }
      updateNarrative();
      if (status === 'playing') interaction.applyTourTarget(viewTarget(), getReducedMotion());
      if (status !== previousStatus || chapterIndex !== previousChapter) onChange?.();
    },
    getDiagnostics() {
      const chapter = CHAPTERS[chapterIndex];
      return {
        status, chapterIndex, chapter: chapter.title, chapterCount: CHAPTERS.length,
        elapsed: Number(elapsed.toFixed(4)), duration: chapter.duration,
        holding: elapsed >= Math.min(1.2, chapter.duration - chapter.hold),
        cameraAuthority: status === 'playing' ? 'director' : 'user',
        entrySnapshotExists: Boolean(entrySnapshot), story, name,
        reducedMotion: getReducedMotion(),
      };
    },
  };
}
