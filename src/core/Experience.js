import * as THREE from 'three';
import { CONFIG, selectQuality } from '../config.js';
import { installLastCard } from './LastCard.js';
import { installFolio } from './Folio.js';
import { createStargaze } from './Stargaze.js';
import { installQuietMenu } from './QuietMenu.js';
import { createNightfall } from './Nightfall.js';
import { createCabinJourney } from './CabinJourney.js';
import { createWinterSound } from './WinterSound.js';
import { createViewMemory } from './ViewMemory.js';
import { smootherstep } from '../utils/random.js';
import { createTree } from '../scene/Tree.js';
import { createGround } from '../scene/Ground.js';
import { createSnow } from '../scene/Snow.js';
import { createAurora } from '../scene/Aurora.js';
import { createWinterEnvironment } from '../scene/WinterEnvironment.js';
import { createSnowfield } from '../scene/Snowfield.js';
import { createWind } from '../scene/Wind.js';
import { createNameReveal } from '../scene/NameReveal.js';
import { createSkyStory } from '../scene/SkyStory.js';
import { createPostProcessing } from '../scene/PostProcessing.js';
import { createInteraction } from './Interaction.js';
import { createPostcard } from './Postcard.js';
import { captureLayout, fontFor, words } from './PostcardLayout.js';
import { createWinterTour } from './WinterTour.js';
import { createLetterReading } from './LetterReading.js';
import { createLetterInvitation } from './LetterInvitation.js';

function percentile(sorted, ratio) {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * ratio))];
}

export class Experience {
  constructor({ canvas, onError, fontOverride = null, fontDecision = null, bootTimeline = null, markBoot = null }) {
    this.canvas = canvas;
    this.onError = onError;
    this.bootTimeline = bootTimeline;
    this.fontDecision = fontDecision;
    this.markBoot = markBoot || (() => {});
    this.params = new URLSearchParams(window.location.search);
    const mode = this.params.get('look')?.toUpperCase();
    this.look = ['A', 'B', 'C', 'F'].includes(mode) ? mode : 'NEW';
    const next = this.look === 'NEW' && this.params.get('edition') !== '01';
    const valley = next && !['01','02'].includes(this.params.get('edition')) && !mode;
    this.reply = { state:'idle', start:null, count:0, anchor:null, settle:null };
    this.valley = {
      active: valley, tree: valley && this.params.get('tree') !== 'off',
      world: valley && this.params.get('world') !== 'off',
      ui: valley && this.params.get('ui') !== 'classic',
      memory: valley && this.params.get('memory') !== 'off',
    };
    document.body.classList.toggle('valley', this.valley.ui);
    this.evening = this.valley.world && [null,'04','05','06','07','08','09','09g','10','10b','10c','10d','10e','10f'].includes(this.params.get('edition')) ? createNightfall(this.params) : null;
    this.visitEnabled = this.evening?.flags.cabin && this.valley.ui && this.params.get('edition')!=='04' &&
      this.params.get('journey')!=='off' && this.params.get('env')!=='off' && this.params.get('record')!=='1';
    this.atWindow = this.visitEnabled && this.params.get('visit')==='cabin';
    this.noteEnabled = !!this.visitEnabled && [null,'06','07','08','09','09g','10','10b','10c','10d','10e','10f'].includes(this.params.get('edition')) && this.params.get('note')!=='off';
    this.starsEnabled = !!this.evening && this.valley.ui && [null,'07','08','09','09g','10','10b','10c','10d','10e','10f'].includes(this.params.get('edition')) && this.params.get('stars')!=='off' && this.params.get('record')!=='1';
    this.photoEnabled = this.starsEnabled && [null,'08','09','09g','10','10b','10c','10d','10e','10f'].includes(this.params.get('edition'));
    this.lakeEnabled = this.photoEnabled && this.params.get('lake')!=='off' && this.params.get('env')!=='off';
    this.roamEnabled = this.lakeEnabled && [null,'09','09g','10','10b','10c','10d','10e','10f'].includes(this.params.get('edition')) && this.params.get('roam')!=='off';
    this.companion = this.roamEnabled && [null,'10','10b','10c','10d','10e','10f'].includes(this.params.get('edition'));
    this.atShore = this.roamEnabled && !this.atWindow && (this.params.get('view')==='shore'||(this.companion&&['together','snow'].includes(this.params.get('view'))));
    this.atLake = this.atShore || (this.lakeEnabled && !this.atWindow && this.params.get('view')==='lake');
    this.atStars = this.starsEnabled && !this.atWindow && (this.params.get('view')==='stars'||this.atLake);
    this.edition = {
      card: next && this.params.get('card') !== 'off',
      star: next && this.params.get('star') !== 'off',
      groundLight: next && this.params.get('groundLight') !== 'off',
    };
    this.landscapeDirection = this.params.get('landscape-direction') !== 'off';
    const requestedTreeStyle = this.params.get('tree-style');
    const requestedCrystalStyle = this.params.get('crystal-style');
    this.treeStyle = ['frost', 'sculpture', 'baseline'].includes(requestedTreeStyle) ? requestedTreeStyle : 'frost';
    this.crystalStyle = ['window', 'dendrite', 'baseline'].includes(requestedCrystalStyle) ? requestedCrystalStyle : 'window';
    this.vista = this.params.get('vista') !== 'off';
    const requestedForm = this.params.get('branch-form');
    this.branchForm = this.treeStyle !== 'frost' ? 'frost'
      : ['frost', 'stagger', 'fan'].includes(requestedForm) ? requestedForm : 'fan';
    this.controlsLayout = this.params.get('controls-layout') === 'split' ? 'split' : 'compact';
    document.body.dataset.controlsLayout = this.controlsLayout;
    document.body.classList.toggle('has-landscape-direction', this.landscapeDirection);
    this.record = this.params.get('record') === '1';
    this.reviewState = ['tree', 'scatter', 'xsy'].includes(this.params.get('state')) ? this.params.get('state') : null;
    this.reviewZoom = this.atWindow || this.atStars ? 'tree' : ['overview', 'tree', 'detail', 'threshold', 'flake', 'glyph', 'max'].includes(this.params.get('zoom')) ? this.params.get('zoom') : null;
    this.freezeTime = this.params.get('freeze') === '1';
    const requestedName = this.params.get('name');
    this.reviewName = requestedName === null ? null : requestedName === 'manual' ? 0 : THREE.MathUtils.clamp(Number(requestedName) || 0, 0, 1);
    this.reviewSeek = this.params.get('seek') === '1';
    this.reviewTime = null;
    const requestedDpr = Number(this.params.get('review-dpr'));
    this.reviewDpr = [1, 2, 3].includes(requestedDpr) && (this.reviewSeek || this.reviewState || this.reviewZoom || this.freezeTime || this.record) ? requestedDpr : null;
    const requestedStory = this.params.get('story');
    this.reviewStory = requestedStory === null ? null : requestedStory === 'manual' ? 0 : THREE.MathUtils.clamp(Number(requestedStory) || 0, 0, 1);
    this.motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.reducedMotion = this.motionQuery.matches;
    this.quality = selectQuality();
    this.raf = null;
    this.lastNow = 0;
    this.time = this.reducedMotion || this.reviewState || this.reviewZoom ? 7.5 : 0;
    this.gather = this.reviewState === 'scatter' ? 0 : 1;
    this.targetGather = this.gather;
    this.morphCursor = this.gather;
    this.turnSpeed = 1;
    const flow = this.params.get('resonance');
    this.resonance = flow === 'off' ? 'off' : flow === 'wave' ? 'wave' : 'arc';
    this.filigree = this.params.get('filigree') !== 'off';
    this.nameGather = this.reviewName ?? (this.reducedMotion || this.reviewState === 'xsy' || this.reviewZoom || this.freezeTime ? 1 : 0);
    this.nameSweep = 0;
    this.storyProgress = this.reviewStory ?? (this.reducedMotion || this.reviewState || this.reviewZoom || this.freezeTime ? 1 : 0);
    this.ready = false;
    this.disposed = false;
    this.failed = false;
    this.paused = false;
    this.lastCssGather = -1;
    this.pendingInputAt = null;
    this.renderedFrameCount = 0;
    this.performance = {
      windows: [], frames: 0, elapsed: 0, frameTimes: [], longTasks: [], inputLatencies: [], collecting: false,
    };
    document.body.classList.toggle('is-record', this.record);
    document.body.classList.toggle('is-review', this.freezeTime);
    this.openingPoster = document.getElementById('opening-poster');
    const posterAllowed = !this.record && !this.reviewState && !this.reviewZoom && !this.freezeTime && !this.reviewSeek;
    if (this.openingPoster) this.openingPoster.hidden = !posterAllowed;
    this.posterAudit = posterAllowed && this.params.get('poster-audit') === '1';

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: this.quality.tier === 'desktop',
      alpha: false,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.setClearColor(new THREE.Color(CONFIG.palette.clear), 1);
    this.renderer.info.autoReset = false;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(CONFIG.camera.fov, 1, CONFIG.camera.near, CONFIG.camera.far);
    this.aurora = createAurora(this.scene, this.quality, { evening: this.evening, valley: this.valley.world,
      structureEnabled: this.params.get('aurora-structure') !== 'off', veil: this.params.get('veil'),
      // The second folded curtain is a high-cost full-screen shader branch.
      // The primary curtain and valley glow keep the mobile sky rich.
      folds: this.quality.tier === 'desktop' && (this.look === 'C' || this.look === 'NEW'),
    });
    const ink = this.params.get('ink');
    this.letter = createLetterReading({
      mode: this.crystalStyle !== 'window' || ink === 'off' ? 'off' : ink === 'all' ? 'all' : 'sequence',
      hold: this.params.get('single') === 'hold',
    });
    this.wind = createWind(this.valley.world);
    const worldSnow = this.params.get('snowfield') !== 'off';
    const relief = this.params.get('relief');
    this.relief = !worldSnow || relief === 'off' ? 0 : relief === 'shade' ? 1 : 2;
    this.journey = this.visitEnabled ? createCabinJourney(this) : null;
    this.environment = createWinterEnvironment(this.scene, { journey:this.journey, evening: this.evening, valley: this.valley.world,
      enabled: this.params.get('env') !== 'off', worldSnow, vista: this.vista,
      moonlit: this.look === 'B' || this.look === 'NEW',
    });
    this.snowfield = createSnowfield(this.scene, { evening: this.evening, valley: this.valley.world, treeGlow: this.valley.tree,
      enabled: worldSnow, groundLight: this.edition.groundLight,
      wind: this.wind.state,
      creekEnabled: this.params.get('creek') !== 'off',
      reflectionEnabled: this.params.get('creek-reflection') === 'on',
      afterglowEnabled: this.params.get('creek-afterglow') !== 'off',
      vista: this.vista, relief: this.relief,
    });
    this.ground = createGround(this.scene, this.quality,this.valley.world);
    const starForm = this.valley.tree && this.edition.star ? (this.params.get('crown') || 'C') : 'A';
    this.tree = createTree(this.scene, this.quality, { spruce: this.valley.tree, evening: this.evening, starForm, starlight: this.edition.star, branchesEnabled: this.params.get('crown-branches') === 'on', rimeEnabled: this.params.get('rime') === 'on', sheddingEnabled: this.params.get('branch-shedding') === 'on', style: this.treeStyle, form: this.branchForm });
    this.snow = createSnow(this.scene, this.quality, { evening: this.evening, valley: this.valley.world,
      shapeEnabled: this.params.get('snow-shapes') === 'on', crystalStyle: this.crystalStyle,
      entry: this.params.get('snow-entry') !== 'off', filigree: this.filigree, fullShader: this.reviewSeek && this.params.get('crystal-loop') === 'full',
    });
    this.name = createNameReveal(this.scene, this.quality, { fontOverride: this.params.get('font') || fontOverride });
    this.skyStory = createSkyStory(this.scene, { enabled: this.params.get('sky-story') !== 'off' });
    this.actorBridge = {
      camera: this.camera,
      focusWeight: 0,
      focusIdentity: this.snow.focusIdentity,
      getFocusAnchor: this.snow.getFocusAnchor,
    };
    this.invitation = createLetterInvitation({
      canvas, params: this.params, requestRender: () => this.requestRender(),
      enabled: !this.record && !this.freezeTime && !this.reviewSeek && !this.reviewZoom && !this.reviewState &&
        this.quality.tier === 'mobile' && window.matchMedia('(pointer: coarse), (max-width: 700px)').matches,
    });
    this.interaction = createInteraction({
      canvas,
      camera: this.camera,
      disabled: this.record, cabin:this.journey,
      opening: posterAllowed && this.valley.tree && this.valley.world && !this.atWindow && !this.atStars && !this.atLake && !this.atShore && !this.reducedMotion &&
        this.reviewStory === null && this.reviewName === null && this.skyStory.state.enabled,
      reducedMotion: this.reducedMotion,
      onToggle: () => this.toggle(),
      onCrystalTap: () => {
        this.invitation.guided(this.time, this.nameSweep, this.reducedMotion);
        this.aimGather(1);
      },
      selectedArm: () => this.letter.arm,
      armOffset: this.snow.armOffset,
      onAlign: () => this.letter.align(this.time, this.freezeTime),
      allowPanActions: () => !this.pureMode && !this.tour.active && !this.record,
      canReadInk: () => this.letter.ready && !this.record && !this.tour.active && !this.pureMode,
      engravingAt: this.snow.engravingAt,
      readInk: arm => {
        this.letter.begin(arm, this.time);
        if (this.announcer) this.announcer.textContent = arm < 0 ? '重读雪晶：X、S、Y' : `读到 ${'XSY'[arm % 3]}`;
        this.requestRender();
      },
      canTap: () => !this.paused && !this.failed && !document.hidden && this.readingPanel?.hidden,
      // The last rendered cue already includes gather, name, projection and zoom.
      getSnowTarget: () => this.record ? null : this.snow.focusBounds,
      onPause: () => this.togglePause(),
      onInput: (inputAt) => this.requestRender(inputAt),
      onViewInput: kind => {
        this.handleReplyInput(kind);
        this.invitation.viewInput(kind); this.tour?.takeover();
      },
    });
    this.tour = createWinterTour({
      interaction: this.interaction,
      getReducedMotion: () => this.reducedMotion,
      onChange: () => this.updateTourUI(),
      onRequestRender: () => this.requestRender(),
    });
    if (this.reviewZoom) this.interaction.setReviewZoom(this.reviewZoom);
    this.sound = this.evening && this.valley.ui ? createWinterSound(this) : null;
    this.gaze = this.starsEnabled ? createStargaze(this) : null;
    if (this.valley.ui) this.disposeQuietMenu = installQuietMenu(this.evening, () => {
      const dark=this.evening.turn();
      if(this.announcer)this.announcer.textContent=(dark?'入夜':'回到暮色')+(this.paused?'，继续播放后生效':'');
      this.requestRender();
    },this.sound,this.journey,this.gaze);
    this.setupReadingPanel();
    this.setupPostcard();
    this.journey?.install();
    this.gaze?.install();
    this.viewingCard = false;
    this.viewMemory = this.valley.memory && this.edition.card ? createViewMemory(this) : null;
    if (this.look === 'F' || this.look === 'NEW') {
      const install = this.edition.card ? installFolio : installLastCard;
      this.keepsake = install(this.readingPanel, {
        album: this.valley.ui, memory: this.viewMemory,
        onTurn: () => this.sound?.rustle('paper'),
        onForget: () => { this.postcardCache = this.lastPostcard = null; },
        busy: () => this.postcardSaving || this.failed || this.disposed,
        onView: open => {
          if (open) this.interaction.cutRecall();
          this.viewingCard = open;
          this.sound?.sync();
          if (open) {
            if(this.reply.state==='returning')this.reply.state='idle';
            this.stop();
          }
          else this.start(); // requestRender respects pause, reduced motion and visibility.
        },
      });
    }

    this.lightLayout = { top: null, width: 0, height: 0 };
    this.lightCue = { star: 0, bounce: 0, gatheredAt: null, previous: this.gather, story: this.storyProgress };
    if (this.edition.groundLight && worldSnow) {
      this.kicker = document.querySelector('#identity-lockup .identity-kicker');
      this.measureFooter = () => {
        if (this.disposed) return;
        const rect = this.kicker?.getBoundingClientRect();
        this.lightLayout.top = rect?.width > 0 && rect.height > 0 && rect.top > 0 && rect.top < this.height ? rect.top : null;
        this.lightLayout.width = this.width; this.lightLayout.height = this.height;
      };
      if (this.kicker && window.ResizeObserver) {
        this.footerObserver = new ResizeObserver(this.measureFooter);
        this.footerObserver.observe(this.kicker.parentElement);
        this.footerObserver.observe(this.kicker);
      }
      document.fonts?.addEventListener('loadingdone',this.measureFooter);
    }
    this.resize();
    this.post = createPostProcessing(this.renderer, this.scene, this.camera, this.width, this.height, this.postPixelRatio, {
      mobile: this.quality.tier === 'mobile',
    });
    this.markBoot('warmup-done');

    this.onResize = () => this.resize();
    this.onVisibility = () => this.handleVisibility();
    this.onMotionChange = (event) => this.handleMotionPreference(event.matches);
    this.onContextLost = (event) => {
      event.preventDefault();
      this.fail(new Error('WebGL context lost'), '图形上下文已中断。请关闭其他高负载页面后重新尝试。');
    };
    this.onPageHide = (event) => { if (!event.persisted) this.dispose(); else this.onFreeze(); };
    this.onFreeze = () => {
      if(!this.evening || this.disposed)return;
      this.sleeping=true;
      this.handleVisibility();
    };
    this.onThaw = () => {
      if(!this.sleeping || this.disposed)return;
      this.sleeping=false;
      this.handleVisibility();
    };
    this.pauseButton = document.getElementById('pause-toggle');
    this.onPauseButton = () => this.togglePause();
    this.pauseButton?.addEventListener('click', this.onPauseButton);
    window.addEventListener('resize', this.onResize, { passive: true });
    window.addEventListener('orientationchange', this.onResize, { passive: true });
    window.visualViewport?.addEventListener('resize', this.onResize, { passive: true });
    document.addEventListener('visibilitychange', this.onVisibility);
    this.motionQuery.addEventListener?.('change', this.onMotionChange);
    canvas.addEventListener('webglcontextlost', this.onContextLost);
    window.addEventListener('pagehide', this.onPageHide);
    if(this.evening){
      document.addEventListener('freeze',this.onFreeze);
      document.addEventListener('resume',this.onThaw);
      window.addEventListener('pageshow',this.onThaw);
    }

    this.announcer = document.getElementById('announcer');
    this.setupLongTaskObserver();
    this.installDiagnostics();
    this.start();
  }

  setupReadingPanel() {
    this.readingPanel = document.getElementById('reading-panel');
    this.readingToggle = document.getElementById('reading-toggle');
    this.readingPause = document.getElementById('reading-pause');
    this.readingReset = document.getElementById('reading-reset');
    this.readingQuery = window.matchMedia('(forced-colors: active)');
    this.controls = document.querySelector('.controls');
    this.readingManual = false;
    this.readingDismissed = false;
    this.onReadingToggle = () => {
      if(this.journey?.active || this.gaze?.active)return;
      this.readingManual = this.readingPanel.hidden;
      this.readingDismissed = !this.readingManual;
      this.updateReadingLayout();
    };
    this.onReadingPause = () => this.togglePause();
    this.onReadingReset = () => {
      document.getElementById('zoom-reset')?.click();
      this.updateReadingLayout();
    };
    this.onReadingViewport = () => this.updateReadingLayout();
    this.onReadingColorChange = () => this.updateReadingLayout();
    this.readingToggle?.addEventListener('click', this.onReadingToggle);
    this.readingPause?.addEventListener('click', this.onReadingPause);
    this.readingReset?.addEventListener('click', this.onReadingReset);
    window.visualViewport?.addEventListener('resize', this.onReadingViewport, { passive: true });
    window.visualViewport?.addEventListener('scroll', this.onReadingViewport, { passive: true });
    this.readingQuery.addEventListener?.('change', this.onReadingColorChange);
    this.tourToggle = document.getElementById('tour-toggle');
    this.tourExit = document.getElementById('tour-exit');
    this.tourLive = document.getElementById('tour-live');
    this.tourLiveToggle = document.getElementById('tour-live-toggle');
    this.tourLiveExit = document.getElementById('tour-live-exit');
    this.tourLiveStatus = document.getElementById('tour-live-status');
    this.tourDetails = document.getElementById('tour-details');
    this.tourStatus = document.getElementById('tour-status');
    this.tourChapterButtons = [...document.querySelectorAll('[data-tour-chapter]')];
    this.onTourToggle = () => {
      if(this.journey?.active || this.gaze?.active)return;
      if (this.paused) this.togglePause();
      this.tour.toggle();
    };
    this.onTourExit = () => { this.tour.exit(); };
    this.tourToggle?.addEventListener('click', this.onTourToggle);
    this.tourExit?.addEventListener('click', this.onTourExit);
    this.tourLiveToggle?.addEventListener('click', this.onTourToggle);
    this.tourLiveExit?.addEventListener('click', this.onTourExit);
    this.tourChapterHandlers = this.tourChapterButtons.map((button) => {
      const handler = () => this.tour.seekChapter(Number(button.dataset.tourChapter));
      button.addEventListener('click', handler);
      return [button, handler];
    });
    this.updateTourUI();
    this.updateReadingLayout();
  }

  updateTourUI() {
    if (!this.tour || !this.tourToggle) return;
    const state = this.tour.getDiagnostics();
    // A guided shot needs a tree. On exit keep that destination, not the stale scatter target.
    if (state.status === 'playing') this.aimGather(1);
    const labels = { idle: '冬日信导览', playing: '暂停导览', paused: '继续导览', takeover: '继续导览', complete: '重播导览' };
    const statusText = {
      idle: '导览未开始', playing: `第${state.chapterIndex + 1}章 · ${state.chapter}`,
      paused: '导览已暂停；继续时从当前位置播放', takeover: '已接管镜头；只有继续导览才恢复', complete: '导览已完成，可重播或自由探索',
    };
    this.tourToggle.textContent = labels[state.status];
    this.tourToggle.setAttribute('aria-label', labels[state.status]);
    const liveActive = ['playing', 'paused', 'takeover'].includes(state.status);
    if (state.status !== 'idle') {
      this.readingManual = false;
      this.readingDismissed = true;
    }
    if (this.tourLive) this.tourLive.hidden = !liveActive;
    if (this.tourLiveToggle) { this.tourLiveToggle.textContent = labels[state.status]; this.tourLiveToggle.setAttribute('aria-label', labels[state.status]); }
    if (this.tourLiveStatus) this.tourLiveStatus.textContent = statusText[state.status];
    if (this.tourExit) this.tourExit.hidden = state.status === 'idle';
    if (this.tourDetails) this.tourDetails.hidden = state.status === 'idle';
    if (this.tourStatus) this.tourStatus.textContent = statusText[state.status];
    for (const button of this.tourChapterButtons || []) {
      const current = Number(button.dataset.tourChapter) === state.chapterIndex && state.status !== 'idle';
      button.classList.toggle('is-current', current);
      if (current) button.setAttribute('aria-current', 'step'); else button.removeAttribute('aria-current');
    }
    document.body.classList.toggle('is-tour-active', state.status !== 'idle');
    this.updateReadingLayout();
  }

  setupPostcard() {
    this.saveButton = document.getElementById('save-postcard');
    this.shareButton = document.getElementById('share-postcard');
    this.saveStatus = document.getElementById('save-status');
    this.postcardSaving = false;
    this.postcardOperation = null;
    this.postcardDownloadCount = 0;
    this.postcardShareCount = 0;
    this.postcardShareCancelCount = 0;
    this.lastPostcard = null;
    this.postcardCache = null;
    this.postcardCacheReuseCount = 0;
    this.lastShare = null;
    this.lastShareError = null;
    this.shareAvailable = typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && typeof File === 'function';
    if (this.shareButton) this.shareButton.hidden = !this.shareAvailable;
    this.postcardUrl = null;
    this.pureMode = false;
    this.onSavePostcard = () => { this.saveCurrentPostcard(); };
    this.onSharePostcard = () => { this.shareCurrentPostcard(); };
    this.onPureKey = (event) => {
      if(this.journey?.active || this.gaze?.active)return;
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target?.isContentEditable) return;
      if (event.key.toLowerCase() === 'h') {
        event.preventDefault();
        this.journey?.cancel();
        this.interaction.cancelPointers();
        this.pureMode = !this.pureMode;
        if (this.pureMode) this.invitation.interrupt();
        document.body.classList.toggle('is-pure', this.pureMode);
      } else if (event.key === 'Escape' && this.pureMode) {
        this.pureMode = false;
        document.body.classList.remove('is-pure');
      } else return;
      if (!this.pureMode) this.interaction.resizePan();
      this.requestRender();
    };
    this.saveButton?.addEventListener('click', this.onSavePostcard);
    this.shareButton?.addEventListener('click', this.onSharePostcard);
    window.addEventListener('keydown', this.onPureKey);
  }

  async createCurrentPostcard() {
    if (!this.post || this.failed || this.disposed) throw new Error('当前场景不可导出');
    const zoom = this.interaction.getDiagnostics();
    const stable = this.nameGather > 0.995;
    const layout = captureLayout({
      width: this.width, height: this.height, family: this.name.font.family,
      sceneTitle: stable && zoom.lockupDetail < 0.05,
      bounds: zoom.zoom >= CONFIG.camera.focusFull ? this.snow.focusBounds : null,
    });
    // Use the composition being copied, never the camera at PNG completion.
    const kind = layout.crystal && zoom.focusWeight > .95 && this.snow.focusBounds?.diameter > 0
      ? 'crystal' : layout.wide && this.gather > .995 && zoom.zoom < CONFIG.camera.presets.detail ? 'tree' : 'scene';
    // The PNG has its own font metrics. Use the more conservative of the two
    // landmarks and convert to CSS units before drawing. No per-frame DOM reads.
    let printTop = null;
    if (this.edition.groundLight && layout.wide && this.lightLayout.top != null) {
      const meter = document.createElement('canvas').getContext('2d');
      if (meter) {
        meter.font = fontFor(layout.fonts, 0, layout.wide.sizes[0]);
        meter.textBaseline = 'middle';
        const top = (layout.wide.y[0] - meter.measureText(words[0]).actualBoundingBoxAscent) * this.height / layout.height;
        if (Number.isFinite(top)) printTop = Math.min(this.lightLayout.top,top);
      }
    }
    const light = this.evening?.snapshot();
    const key = JSON.stringify({
      light, reply: this.evening ? this.reply : undefined,
      layout, kind, printTop, star: this.tree.topStar.rays, bounce: this.lightCue.bounce,
      width: this.width, height: this.height, pixelRatio: this.pixelRatio,
      time: this.time, gather: this.gather, name: this.nameGather, sweep: this.nameSweep,
      story: this.storyProgress, paused: this.paused, ink: this.snow.inkFrame,
      camera: this.camera.position.toArray(), target: this.interaction.target.toArray(),
      zoom: zoom.zoom,
    });
    if (this.postcardCache?.key === key) {
      this.postcardCacheReuseCount += 1;
      return this.postcardCache.result;
    }
    // Copy the current composition before yielding. The encoder may finish after
    // a resize, font arrival or camera move; it still belongs to this key.
    const view = this.viewMemory?.snapshot(kind);
    let pending;
    try {
      this.snowfield.setRoom(printTop);
      this.post.render(this.time, 0, { detail: zoom.detailPost, nameStable: stable ? 1 : 0 });
      pending = createPostcard(this.canvas, layout);
    } finally {
      this.snowfield.setRoom(this.lightLayout.top);
    }
    const result = { ...await pending, kind, light };
    if (!result.blob?.size || result.blob.type !== 'image/png') throw Error('图片生成失败，请重试');
    if (!this.disposed && !this.failed) {
      this.viewMemory?.bind(result,view);
      this.postcardCache = { key, result };
    }
    return result;
  }

  async saveCurrentPostcard() {
    if (this.postcardSaving || this.journey?.active || this.gaze?.active) return null;
    this.postcardSaving = true;
    const ticket = this.keepsake?.begin?.();
    this.postcardOperation = 'download';
    if (this.saveButton) this.saveButton.disabled = true;
    if (this.shareButton) this.shareButton.disabled = true;
    if (this.saveStatus) this.saveStatus.textContent = '正在生成当前画面的明信片…';
    try {
      const result = await this.createCurrentPostcard();
      if (this.failed || this.disposed || this.keepsake?.current?.(ticket) === false) return null;
      if (this.postcardUrl) URL.revokeObjectURL(this.postcardUrl);
      const url = URL.createObjectURL(result.blob);
      this.postcardUrl = url;
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = result.filename;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      this.postcardDownloadCount += 1;
      const message = this.keepsake?.remember(result, ticket);
      this.lastPostcard = { width: result.width, height: result.height, filename: result.filename, text: result.text, titleSource: result.titleSource, light: result.light };
      if (this.saveStatus) this.saveStatus.textContent = message || '已生成 PNG 下载';
      this.announcer.textContent = '已生成当前画面的 PNG 明信片下载';
      this.postcardUrlTimer = window.setTimeout(() => {
        if (this.postcardUrl === url) {
          URL.revokeObjectURL(url);
          this.postcardUrl = null;
        }
      }, 1500);
      return result;
    } catch (error) {
      if (this.saveStatus) this.saveStatus.textContent = `保存失败：${error.message}`;
      this.announcer.textContent = `明信片保存失败：${error.message}`;
      return null;
    } finally {
      this.postcardSaving = false;
      this.postcardOperation = null;
      if (this.saveButton) this.saveButton.disabled = false;
      if (this.shareButton) this.shareButton.disabled = !this.shareAvailable;
    }
  }

  async shareCurrentPostcard() {
    if (this.postcardSaving || !this.shareAvailable || this.journey?.active || this.gaze?.active) return null;
    this.postcardSaving = true;
    this.postcardOperation = 'share';
    this.lastShareError = null;
    if (this.saveButton) this.saveButton.disabled = true;
    if (this.shareButton) this.shareButton.disabled = true;
    if (this.saveStatus) this.saveStatus.textContent = '正在准备当前画面的系统分享…';
    try {
      const result = await this.createCurrentPostcard();
      const file = new File([result.blob], result.filename, { type: 'image/png' });
      if (!navigator.canShare({ files: [file] })) {
        this.shareAvailable = false;
        if (this.shareButton) this.shareButton.hidden = true;
        if (this.saveStatus) this.saveStatus.textContent = '当前环境不支持文件分享，请使用保存明信片';
        return null;
      }
      await navigator.share({ files: [file] });
      this.postcardShareCount += 1;
      this.lastShare = { filename: result.filename, width: result.width, height: result.height, text: result.text, titleSource: result.titleSource };
      this.lastPostcard = this.lastShare;
      if (this.saveStatus) this.saveStatus.textContent = '已交给系统';
      this.announcer.textContent = '当前明信片已交给系统分享';
      return result;
    } catch (error) {
      if (error?.name === 'AbortError') {
        this.postcardShareCancelCount += 1;
        this.lastShareError = null;
        if (this.saveStatus) this.saveStatus.textContent = '已取消分享';
      } else {
        this.lastShareError = error?.name || 'ShareError';
        const message = error?.name === 'NotAllowedError' ? '系统未允许打开分享，请使用保存明信片'
          : error?.name === 'DataError' ? '图片数据未被系统接受，请使用保存明信片'
            : `分享未完成：${error?.message || '请使用保存明信片'}`;
        if (this.saveStatus) this.saveStatus.textContent = message;
        this.announcer.textContent = message;
      }
      return null;
    } finally {
      this.postcardSaving = false;
      this.postcardOperation = null;
      if (this.saveButton) this.saveButton.disabled = false;
      if (this.shareButton) this.shareButton.disabled = !this.shareAvailable;
    }
  }

  updateReadingLayout() {
    if (!this.readingPanel) return;
    const viewport = window.visualViewport;
    const scale = viewport?.scale || 1;
    const magnified = scale >= 1.75;
    const auto = magnified || this.readingQuery?.matches;
    if (!auto || (magnified && !this.wasMagnified)) this.readingDismissed = false;
    this.wasMagnified = magnified;
    const visible = !this.gaze?.active && !this.journey?.active && (this.readingManual || (auto && !this.readingDismissed));
    if (visible && this.readingPanel.hidden) {
      this.gaze?.cancel();this.journey?.cancel();
      this.interaction.cancelPointers();
      this.invitation.interrupt();
    }
    this.readingPanel.hidden = !visible;
    this.readingToggle?.setAttribute('aria-expanded', String(Boolean(visible)));
    this.readingToggle?.setAttribute('aria-label', visible ? '关闭文字阅读' : '打开文字阅读');
    // Keep the same six buttons and their keyboard bindings at high magnification.
    const inline = visible && magnified;
    document.body.classList.toggle('is-reading-zoom', inline);
    if (inline && !this.readingPanel.contains(this.controls)) this.readingPanel.append(this.controls);
    if (!inline && this.readingPanel.contains(this.controls)) {
      this.readingPanel.before(this.controls);
      this.interaction.resizePan();
      this.requestRender();
    }
    if (!visible) return;
    const style = getComputedStyle(this.readingPanel);
    const inset = side => Math.max(12, (parseFloat(style.getPropertyValue(`--inset-${side}`)) || 0) / scale);
    const left = (viewport?.offsetLeft || 0) + inset('l');
    const top = (viewport?.offsetTop || 0) + inset('t');
    const right = (viewport?.offsetLeft || 0) + (viewport?.width || window.innerWidth) - inset('r');
    const controlsLeft = inline ? right : this.controls.getBoundingClientRect().left - 8;
    const width = Math.min(330, Math.min(right, controlsLeft) - left);
    const height = (viewport?.height || window.innerHeight) - inset('t') - inset('b');
    this.readingPanel.style.left = `${left}px`;
    this.readingPanel.style.top = `${top}px`;
    this.readingPanel.style.width = `${width}px`;
    this.readingPanel.style.maxHeight = `${height}px`;
    if (this.readingPause) {
      this.readingPause.textContent = this.paused ? '继续' : '暂停';
      this.readingPause.setAttribute('aria-label', this.paused ? '继续动画' : '暂停动画');
      this.readingPause.removeAttribute('aria-pressed');
    }
  }

  setupLongTaskObserver() {
    if (!window.PerformanceObserver || !PerformanceObserver.supportedEntryTypes?.includes('longtask')) return;
    this.longTaskObserver = new PerformanceObserver((list) => {
      if (!this.performance.collecting) return;
      for (const entry of list.getEntries()) this.performance.longTasks.push(entry.duration);
    });
    this.longTaskObserver.observe({ entryTypes: ['longtask'] });
  }

  resize() {
    if (this.disposed || this.failed) return;
    const bounds = this.canvas.getBoundingClientRect();
    const width = Math.max(1, Math.round(bounds.width || window.innerWidth));
    const height = Math.max(1, Math.round(bounds.height || window.innerHeight));
    const pixelRatio = this.reviewDpr ?? Math.min(Math.max(window.devicePixelRatio || 1, 1), this.quality.dprCap);
    // The scene stays relatively crisp while the expensive full-screen
    // compositor runs at a smaller internal target on mobile. Review modes
    // keep their requested DPR so screenshots and measurements stay stable.
    const postPixelRatio = this.reviewDpr ?? Math.min(pixelRatio, this.quality.postDprCap ?? pixelRatio);
    if (this.width !== width || this.height !== height) {this.gaze?.cancel();this.journey?.cancel();this.interaction.cancelPointers();}
    this.width = width;
    this.height = height;
    this.pixelRatio = pixelRatio;
    this.postPixelRatio = postPixelRatio;

    const aspect = width / height;
    const halfFov = THREE.MathUtils.degToRad(CONFIG.camera.fov * 0.5);
    const fitWidth = CONFIG.tree.radius * 2 * CONFIG.camera.fitPadding;
    const fitHeight = (CONFIG.tree.height + 1.25) * CONFIG.camera.fitPadding;
    const widthDistance = fitWidth / (2 * Math.tan(halfFov) * aspect);
    const heightDistance = fitHeight / (2 * Math.tan(halfFov));
    this.baseDistance = Math.max(CONFIG.camera.distance, widthDistance, heightDistance);
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height, false);
    this.interaction.resizePan(width,height);
    this.invitation.resize();
    this.interaction.setBaseDistance(this.baseDistance);
    this.interaction.setVistaComposition(this.vista ? 1 : 0);
    const shortViewport = 1 - smootherstep((height - 390) / 140);
    const wideViewport = smootherstep((aspect - 1.45) / 0.55);
    this.interaction.setLandscapeComposition(this.landscapeDirection ? shortViewport * wideViewport : 0);
    this.snow.updateFocus(this.time);
    this.interaction.update(this.ready ? 0 : 1, this.time, this.snow.focusPosition, true);
    this.post?.resize(width, height, postPixelRatio);
    this.aurora.resize(width, height, pixelRatio);
    this.environment.resize(width, height);
    this.tree.setPixelRatio(pixelRatio, height);
    this.ground.setPixelRatio(pixelRatio, height);
    this.snow.setPixelRatio(pixelRatio, height);
    this.name.resize(width, height, pixelRatio);
    this.skyStory.resize(width, height, pixelRatio);
    this.measureFooter?.();
    this.updateReadingLayout();
    if(this.paused&&this.gaze?.active)this.paintPausedReturn();else this.requestRender();
  }

  toggle() {
    if (this.record || this.failed || this.journey?.active || this.gaze?.active) return;
    this.tour?.takeover();
    this.aimGather(1 - this.targetGather);
    if (this.announcer) this.announcer.textContent = this.targetGather ? '星尘汇聚成树' : '圣诞树散开为星尘';
    this.requestRender();
  }

  togglePause() {
    if (this.record || this.failed) return;
    this.journey?.cancel();
    this.interaction.cancelPointers();
    this.interaction.cutRecall();
    this.paused = !this.paused;
    this.journey?.paused(this.paused);
    this.gaze?.pause();
    this.sound?.sync();
    if (this.paused) this.tour?.pause();
    document.body.classList.toggle('is-paused', this.paused);
    if (this.pauseButton) {
      this.pauseButton.setAttribute('aria-label', this.paused ? '继续动画' : '暂停动画');
      this.pauseButton.classList.toggle('is-paused', this.paused);
      this.pauseButton.removeAttribute('aria-pressed');
    }
    this.updateReadingLayout();
    if (this.announcer) this.announcer.textContent = this.paused ? '雪景已暂停' : '雪景继续播放';
    if (this.paused) {
      this.pendingInputAt = null;
      this.stop();
    } else this.start();
  }

  recordGather(time) {
    const timeline = CONFIG.record;
    if (time < timeline.gatherEnd) return smootherstep(time / timeline.gatherEnd);
    if (time < timeline.holdEnd) return 1;
    if (time < timeline.scatterEnd) return 1 - smootherstep((time - timeline.holdEnd) / (timeline.scatterEnd - timeline.holdEnd));
    if (time < timeline.quietEnd) return 0;
    if (time < timeline.regatherEnd) return smootherstep((time - timeline.quietEnd) / (timeline.regatherEnd - timeline.quietEnd));
    return 1;
  }

  aimGather(target) {
    // Reverse on the next sample without rewinding a particle or chasing a wall clock.
    if (target !== this.targetGather) this.turnSpeed = this.morphCursor > 0 && this.morphCursor < 1 ? 0 : 1;
    this.targetGather = target;
    if (this.reducedMotion || this.reviewState) this.morphCursor = this.gather = target;
  }

  updateGather(delta) {
    if (this.record) {
      this.morphCursor = this.gather = this.recordGather(this.time);
      this.targetGather = this.time >= CONFIG.record.holdEnd && this.time < CONFIG.record.quietEnd ? 0 : 1;
      return;
    }
    if (this.reducedMotion || this.reviewState) {
      this.morphCursor = this.gather = this.targetGather;
      return;
    }
    if (this.tour.status === 'paused' || this.morphCursor === this.targetGather) return;
    const duration = this.targetGather ? 1.82 : 1.56;
    // Ease into the new direction over 90ms. The lost distance is intentional.
    const previous = this.turnSpeed;
    this.turnSpeed = Math.min(1, previous + delta / .09);
    const distance = delta * (previous + this.turnSpeed) * .5 / duration;
    const x = THREE.MathUtils.clamp(this.morphCursor + (this.targetGather ? distance : -distance), 0, 1);
    this.morphCursor = x;
    // Monotone, slow at the ends and during the crossing; no second animation clock.
    const phase = 2 * Math.PI * x;
    this.gather = x === 0 || x === 1 ? x : x - (.42 * Math.sin(phase) + .27 * Math.sin(2 * phase)) / (2 * Math.PI);
  }

  handleReplyInput(kind) {
    const r=this.reply;
    if(!this.valley.tree || r.count || this.reducedMotion || this.freezeTime || this.record)return;
    const z=this.interaction.getDiagnostics();
    if(kind==='focus' || kind==='guided') {
      r.state=z.mode==='tree' && z.zoom<=.14 && !this.tour.active ? 'reading' : 'idle';
    } else if(kind==='return') {
      r.state=r.state==='read' && z.zoom>=.62 && z.viewReturn.saved?.zoom<=.14 ? 'returning' : 'idle';
      r.settle=null;
    } else if(kind!=='view'||z.zoom<.61||r.state==='returning')r.state='idle';
  }

  advanceReply(ink,z) {
    const r=this.reply;
    if (!this.valley.tree) return;
    if(this.reducedMotion || this.freezeTime || this.record || this.tour.active || z.recalling || this.targetGather!==1){
      r.state=r.count?'done':'idle';this.tree.setAnswerAge(-1);return;
    }
    if(r.state==='reading' && !this.readingPanel.hidden)return;
    if(r.state==='reading' && ink.arm===-1 && ink.age>=1.48 && ink.strength>.96 &&
      Math.min(ink.levels[0],ink.levels[1],ink.levels[2])>.81 && !this.snow.focusBounds?.fullyOffscreen)r.state='read';
    if(r.state==='read' && z.zoom<.61)r.state='idle';
    if(r.state==='returning'){
      if(!this.readingPanel.hidden || z.pointerCount || this.viewingCard){r.state='idle';return;}
      if(!z.settled || z.mode!=='tree' || this.gather<.998)return;
      r.settle??=this.time;
      if(this.time-r.settle<.18)return;
      r.anchor=this.tree.answerAt(this.camera);
      if(!r.anchor){r.state='idle';return;}
      r.start=this.time;r.state='falling';r.count++;
    }
    if(r.state==='falling'){
      const age=this.time-r.start;
      if(age>2.56||z.zoom>.25){r.state='done';this.tree.setAnswerAge(-1);}
      else this.tree.setAnswerAge(age);
    }
  }

  updateWinterLight(zoom) {
    const cue = this.lightCue;
    // A single arrival accent, driven by the same time as the particles. The
    // return on the ground comes later, with a longer tail, never on a timer.
    const arrived = (cue.previous < .975 && this.gather >= .975) || (cue.story < .965 && this.storyProgress >= .965);
    if (arrived) cue.gatheredAt = this.time;
    if (this.reducedMotion || this.freezeTime || this.record || this.gather < .55 || (cue.gatheredAt !== null && this.time < cue.gatheredAt)) cue.gatheredAt = null;
    cue.previous = this.gather; cue.story = this.storyProgress;
    const age = cue.gatheredAt === null ? 10 : this.time - cue.gatheredAt;
    const far = 1 - smootherstep((zoom - CONFIG.camera.presets.tree) / (CONFIG.camera.presets.detail - CONFIG.camera.presets.tree));
    const light = far * smootherstep((this.gather-.79)/.21) * smootherstep((this.storyProgress-.86)/.14);
    const flash = smootherstep(age/.33) * (1-smootherstep((age-.42)/1.18));
    const echo = smootherstep((age-.16)/.71) * (1-smootherstep((age-.93)/1.55));
    cue.star = this.edition.star ? light * (.88 + .62*flash) : 0;
    cue.bounce = this.edition.groundLight ? light * (.91 + .25*echo) : 0;
  }

  updateNameGather() {
    if (this.tour?.active) {
      this.nameGather = this.tour.narrative.name;
      this.nameSweep = 0;
      return;
    }
    if (this.reviewStory !== null && this.reviewName === null) {
      this.nameGather = this.storyProgress >= 1 ? 1 : 0;
      this.nameSweep = 0;
      return;
    }
    if (this.reviewName !== null) {
      this.nameGather = this.reviewName;
      this.nameSweep = 0;
      return;
    }
    if (this.reducedMotion || this.reviewState === 'xsy' || this.reviewZoom || this.freezeTime) {
      this.nameGather = 1;
      this.nameSweep = 0;
      return;
    }
    const start = this.record ? CONFIG.name.recordStart : CONFIG.name.start;
    const duration = this.record ? CONFIG.name.recordDuration : CONFIG.name.duration;
    this.nameGather = smootherstep((this.time - start) / duration);
    const sweepStart = start + duration + CONFIG.name.sweepDelay;
    this.nameSweep = smootherstep((this.time - sweepStart) / CONFIG.name.sweepDuration);
  }

  updateStoryProgress() {
    if (this.tour?.active) {
      this.storyProgress = this.tour.narrative.story;
      return;
    }
    if (this.reviewStory !== null) {
      this.storyProgress = this.reviewStory;
      return;
    }
    if (this.reducedMotion || this.reviewState || this.reviewZoom || this.freezeTime) {
      this.storyProgress = 1;
      return;
    }
    this.storyProgress = smootherstep(this.time / (this.record ? 4.2 : 5.4));
  }

  updateCamera(delta) {
    if (!this.record) {
      this.interaction.update(delta, this.time, this.snow.focusPosition, false, this.storyProgress);
      return;
    }
    const orbit = Math.sin(this.time * 0.11) * CONFIG.record.cameraOrbit;
    const opening = 1 - smootherstep(this.time / CONFIG.record.gatherEnd);
    const overviewDistance = Math.max(CONFIG.camera.overviewDistance, this.baseDistance * 1.6);
    const radius = (THREE.MathUtils.lerp(this.baseDistance, overviewDistance, opening)
      + Math.sin(this.time * 0.14) * CONFIG.record.cameraBreath) * this.interaction.vistaDistanceFactor((1 - opening) * CONFIG.camera.presets.tree);
    const lift = this.interaction.compositionOffset(radius);
    this.camera.position.set(
      Math.sin(orbit) * radius,
      CONFIG.camera.height + Math.sin(this.time * 0.09) * 0.08 - lift,
      Math.cos(orbit) * radius,
    );
    this.camera.lookAt(0, CONFIG.camera.targetY - lift, 0);
    this.camera.updateMatrixWorld();
  }

  start() {
    if (this.paused) return;
    this.requestRender();
  }

  requestRender(inputAt) {
    if (typeof inputAt === 'number') this.pendingInputAt = inputAt;
    if (this.raf !== null || this.disposed || this.failed || document.hidden || this.sleeping || this.paused || this.viewingCard) return;
    this.lastNow = performance.now();
    this.raf = requestAnimationFrame((now) => this.frame(now));
  }

  stop() {
    if (this.raf !== null) cancelAnimationFrame(this.raf);
    this.raf = null;
  }

  handleVisibility() {
    this.sound?.sync();
    if (document.hidden || this.sleeping) {
      this.gaze?.cancel();this.journey?.cancel();
      this.interaction.cancelPointers();
      this.stop();
    } else this.start();
  }

  handleMotionPreference(reduced) {
    this.invitation.interrupt();
    this.reducedMotion = reduced;
    this.interaction.setReducedMotion(reduced);
    if (reduced && !this.record) this.aimGather(this.targetGather);
    if (reduced && !this.tour?.active && !this.record) {
      this.time = (this.gaze?.active || this.noteEnabled && this.journey?.active) ? Math.max(this.time,7.5) : 7.5;
      this.nameGather = 1;
      this.nameSweep = 0;
      this.storyProgress = 1;
    }
    this.requestRender();
  }

  markReady() {
    if (this.ready) return;
    this.ready = true;
    window.__AURORA_READY__ = true;
    window.clearTimeout(window.__auroraBootGuard);
    document.body.classList.add('is-ready');
    if (this.openingPoster) this.openingPoster.hidden = true;
    this.markBoot('poster-handoff');
    const loading = document.getElementById('loading');
    loading?.classList.add('is-ready');
    this.readyTimer = window.setTimeout(() => { if (loading) loading.hidden = true; }, 800);
  }

  recordPerformance(rawDelta) {
    if (!this.ready || !this.performance.collecting || rawDelta <= 0) return;
    const perf = this.performance;
    const milliseconds = rawDelta * 1000;
    if (perf.frameTimes.length < CONFIG.motion.maxFrameSamples) perf.frameTimes.push(milliseconds);
    perf.frames += 1;
    perf.elapsed += rawDelta;
    if (perf.elapsed >= 1) {
      perf.windows.push(perf.frames / perf.elapsed);
      if (perf.windows.length > 120) perf.windows.shift();
      perf.frames = 0;
      perf.elapsed = 0;
    }
  }

  performanceSummary() {
    const sorted = [...this.performance.frameTimes].sort((a, b) => a - b);
    const windows = this.performance.windows;
    const inputSorted = [...this.performance.inputLatencies].sort((a, b) => a - b);
    const average = windows.length ? windows.reduce((sum, fps) => sum + fps, 0) / windows.length : 0;
    return {
      samples: sorted.length,
      fpsAverage: Number(average.toFixed(2)),
      frameMsP50: Number(percentile(sorted, 0.50).toFixed(3)),
      frameMsP95: Number(percentile(sorted, 0.95).toFixed(3)),
      frameMsP99: Number(percentile(sorted, 0.99).toFixed(3)),
      longFramesOver50Ms: sorted.filter((value) => value > CONFIG.motion.longFrameMs).length,
      longestFrameMs: Number((sorted.at(-1) || 0).toFixed(3)),
      longTaskCount: this.performance.longTasks.length,
      longestLongTaskMs: Number(Math.max(0, ...this.performance.longTasks).toFixed(3)),
      inputLatencySamples: inputSorted.length,
      inputToRenderP50Ms: Number(percentile(inputSorted, 0.50).toFixed(3)),
      inputToRenderP95Ms: Number(percentile(inputSorted, 0.95).toFixed(3)),
      inputToRenderMaxMs: Number((inputSorted.at(-1) || 0).toFixed(3)),
      inputLatencyMeaning: '输入事件到下一次包含新状态的 render 完成，不是屏幕显示或 GPU 独立耗时',
      includesFramesOver250Ms: true,
    };
  }

  paintPausedReturn() {
    if(this.paused && !this.failed && !this.disposed){this.lastNow=performance.now();this.frame(this.lastNow,true);}
  }

  frame(now,still=false) {
    this.raf = null;
    if (this.disposed || this.failed || document.hidden || this.sleeping || (this.paused&&!still)) return;
    const rawDelta = Math.max(0, (now - this.lastNow) / 1000);
    this.lastNow = now;
    const delta = Math.min(rawDelta, CONFIG.motion.maxDelta);
    try {
      if (this.reviewTime !== null) this.time = this.reviewTime;
      if (this.ready && !this.reducedMotion && !this.freezeTime) this.time += delta;
      this.gaze?.step(delta);
      this.journey?.step(delta);
      const walk = this.journey?.progress || 0;
      if (!this.record && !this.journey?.active && !this.gaze?.active) this.tour.update(delta);
      this.updateGather(delta);
      this.updateNameGather();
      this.updateStoryProgress();
      this.wind.update(this.time);
      this.snow.updateFocus(this.time, this.wind.state);
      this.updateCamera(delta);
      const zoom = this.interaction.getDiagnostics();
      if (this.record) {
        const opening = 1 - smootherstep(this.time / CONFIG.record.gatherEnd);
        zoom.environmentWeight = Math.max(zoom.environmentWeight, THREE.MathUtils.lerp(CONFIG.environment.scaleWeights[1][1], 1, opening));
      }
      this.evening?.advance(this.ready && !this.freezeTime && !this.gaze?.active ? delta : 0,zoom.zoom,this.reducedMotion && !this.gaze?.active);
      const motionScale = this.reducedMotion ? 0 : 1;
      this.skyStory.update(this.storyProgress, this.camera, this.time);
      const skyState = this.skyStory.state;
      const activeSkyStory = skyState.enabled && skyState.storyProgress < 0.9999 ? skyState : null;
      // The XSY star gets one restrained crown flare after it reaches the tree.
      const openingStarPulse = activeSkyStory
        ? smootherstep((this.storyProgress - .86) / .04)
          * (1 - smootherstep((this.storyProgress - .95) / .06)) * .22
        : 0;
      // Reuse the existing crown sprites for a single restrained firework-like
      // bloom as XSY lands. The envelope is brief and costs no new draw call.
      const openingBurst = activeSkyStory
        ? smootherstep((this.storyProgress - .865) / .035)
          * (1 - smootherstep((this.storyProgress - .925) / .045))
          * (.86 + .14 * Math.sin(this.time * 8.0))
        : 0;
      this.updateWinterLight(zoom.zoom);
      this.tree.update(this.time, this.gather, this.camera, motionScale, zoom.microDetail, zoom.detailPost, activeSkyStory, zoom.zoom, {
        wind: this.wind.state, resonance: this.resonance, starLight: this.lightCue.star + openingStarPulse,
        openingBurst,
        gatheredAt: this.lightCue.gatheredAt,
        openingSweep: activeSkyStory ? 1.10 - 1.44 * smootherstep(this.time / 1.6) : null,
        // Let the existing lamp wave trail the silver pass from crown to roots.
        openingGatheredAt: activeSkyStory ? .24 : null,
        away: THREE.MathUtils.smootherstep(walk,.235,.39),
        allow: !this.reducedMotion && this.storyProgress >= 0.9999 && this.nameGather >= 0.995 && this.gather > 0.96 && zoom.zoom < CONFIG.camera.presets.flake,
      });
      const shelter = this.relief ? smootherstep((this.gather - .15) / .83) * (1 - zoom.detailPost) : 0;
      this.ground.update(this.time, this.wind.state, shelter);
      const reveal = this.record ? 0 : smootherstep((this.nameGather - .85) / .15)
        * smootherstep((this.gather - .75) / .25) * (1 - smootherstep((zoom.zoom - .38) / .10));
      const ink = this.letter.update(this.time, zoom.zoom, this.reducedMotion, this.freezeTime, this.record || this.tour.active);
      this.snow.setInk(ink);
      const replies = this.reply.count;
      if(!this.gaze?.active)this.advanceReply(ink,zoom);
      if(this.evening){
        if(this.gaze?.active)this.evening.holdGlimpse(this.reducedMotion||this.freezeTime?0:delta);
        else this.evening.glimpse(this.time,!this.journey?.active && zoom.settled && zoom.zoom<=.15 && !zoom.pointerCount &&
          this.gather>.998 && this.nameGather>.998 && this.targetGather===1 &&
          this.readingPanel.hidden && !this.tour.active && !zoom.recalling &&
          ['idle','done'].includes(this.reply.state),this.reducedMotion||this.freezeTime||this.record);
        this.sound?.update(this.wind.state,this.evening.amount,zoom.focusWeight);
        if(this.reply.count>replies)this.sound?.rustle('powder');
      }
      this.snow.update(this.time, this.camera, zoom.focusWeight, this.wind.state, reveal);
      this.interaction.updateActions();
      const blocked = this.gaze?.active || this.journey?.active || this.record || this.tour.active || this.pureMode || !this.readingPanel.hidden || this.targetGather !== 1;
      this.invitation.update(this.time, zoom, this.snow.focusBounds, this.nameGather, this.nameSweep, this.reducedMotion, blocked);
      if (!this.freezeTime && !this.record) this.invitation.reading(ink, !blocked && !this.reducedMotion && this.height > 440);
      this.timelineSweep = this.nameSweep;
      this.nameSweep = this.invitation.light.evaluate(this.time, this.timelineSweep, zoom);
      this.snowfield.update(this.time, zoom.environmentWeight*(1-THREE.MathUtils.smootherstep(Math.max(walk,this.gaze?.progress||0),.10,.27)), skyState.aftermathWeight, this.camera, shelter,
        activeSkyStory ? 1.10 - 1.44 * smootherstep(this.time / 1.6) : -1);
      this.snowfield.setLight(this.lightCue.bounce, this.lightLayout, this.snow.focusBounds);
      this.environment.update(zoom, this.camera, this.gather);
      this.aurora.update(this.time, zoom.environmentWeight, this.wind.state, this.camera);
      this.actorBridge.focusWeight = zoom.focusWeight;
      this.journey?.direct();
      this.gaze?.direct(zoom);
      const away=Math.max(this.journey?.progress||0,this.gaze?.progress||0);
      this.name.update(this.nameGather, Math.max(zoom.lockupDetail,THREE.MathUtils.smootherstep(away,0,.13)), this.nameSweep, this.actorBridge);
      this.invitation.sample(this.time, this.nameSweep, this.name.opacity);
      if (Math.abs(this.gather - this.lastCssGather) > 0.003 || (this.gather === this.targetGather && this.gather !== this.lastCssGather)) {
        document.documentElement.style.setProperty('--gather', this.gather.toFixed(3));
        this.lastCssGather = this.gather;
      }
      this.renderer.info.reset();
      this.post.render(this.time, delta, { detail: zoom.detailPost, nameStable: this.nameGather > 0.995 ? 1 : 0 });
      if (this.posterAudit && !this.ready) this.firstCompositeImage = this.canvas.toDataURL('image/png');
      this.markBoot('first-composite-frame');
      this.renderedFrameCount += 1;
      this.gaze?.presented(this.renderedFrameCount,zoom.detailPost,this.nameGather>.995?1:0);
      if (this.pendingInputAt !== null) {
        this.performance.inputLatencies.push(performance.now() - this.pendingInputAt);
        this.pendingInputAt = null;
      }
      this.markReady();
      this.recordPerformance(rawDelta);
      if (this.raf===null && (!this.reducedMotion || this.tour.playing || this.gaze?.needsFrame) && !this.paused) this.raf = requestAnimationFrame((next) => this.frame(next));
    } catch (error) {
      this.fail(error, '雪景渲染遇到问题，已切换为静态作品。请重新尝试。');
    }
  }

  compositionDiagnostics() {
    const project = (world) => {
      const point = world.clone().project(this.camera);
      return {
        x: Number(((point.x * 0.5 + 0.5) * this.width).toFixed(3)),
        y: Number(((-point.y * 0.5 + 0.5) * this.height).toFixed(3)),
        depth: Number(point.z.toFixed(4)),
        visible: point.z >= -1 && point.z <= 1 && Math.abs(point.x) <= 1 && Math.abs(point.y) <= 1,
      };
    };
    const starWorld = this.tree.topStar.group.getWorldPosition(new THREE.Vector3());
    const baseWorld = new THREE.Vector3(0, CONFIG.tree.baseY, 0);
    const outline = [];
    for (const [y, radius] of [[CONFIG.tree.baseY, CONFIG.tree.radius], [CONFIG.tree.baseY + CONFIG.tree.height * 0.45, CONFIG.tree.radius * 0.72], [CONFIG.tree.baseY + CONFIG.tree.height, 0.08]]) {
      outline.push(project(new THREE.Vector3(-radius, y, 0)), project(new THREE.Vector3(radius, y, 0)), project(new THREE.Vector3(0, y, -radius)), project(new THREE.Vector3(0, y, radius)));
    }
    return {
      topStar: project(starWorld),
      treeTop: project(new THREE.Vector3(0, CONFIG.tree.baseY + CONFIG.tree.height, 0)),
      treeBase: project(baseWorld),
      treeOutline: {
        left: Math.min(...outline.map((point) => point.x)),
        right: Math.max(...outline.map((point) => point.x)),
        top: Math.min(...outline.map((point) => point.y)),
        bottom: Math.max(...outline.map((point) => point.y)),
        interpretation: '保守几何轮廓，不是逐粒子真实包围盒',
      },
      viewport: { width: this.width, height: this.height },
    };
  }

  gpuDescription() {
    const gl = this.renderer.getContext();
    const extension = gl.getExtension('WEBGL_debug_renderer_info');
    return extension ? gl.getParameter(extension.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  }

  installDiagnostics() {
    window.__AURORA__ = {
      getMorphState: () => ({ frame: this.renderedFrameCount, time: this.time, cursor: this.morphCursor,
        gather: this.gather, target: this.targetGather, paused: this.paused, tour: this.tour.status }),
      getDiagnostics: () => ({
        ready: this.ready,
        boot: {
          timeline: this.bootTimeline,
          posterVisible: Boolean(this.openingPoster && !this.openingPoster.hidden),
          openingState: { gather: 1, name: this.reducedMotion ? 1 : 0, story: this.reducedMotion ? 1 : 0 },
          fontDecision: this.fontDecision,
        },
        failed: this.failed,
        failureReason: this.failureReason || null,
        qualityTier: this.quality.tier,
        treeParticles: this.tree.count,
        visualSelection: { treeStyle: this.treeStyle, branchForm: this.branchForm, controls: this.controlsLayout, crystalStyle: this.crystalStyle, vista: this.vista },
        signatureVisualStyle: this.snow.signatureVisualStyle,
        tree: this.tree.getDiagnostics(),
        microCapacity: this.tree.microCapacity,
        activeMicroParticles: this.tree.activeMicroParticles,
        effectiveMicroParticles: Number(this.tree.effectiveMicroParticles.toFixed(2)),
        visibleMicroClusters: this.tree.visibleMicroClusters,
        groundParticles: this.ground.count,
        snowParticles: this.snow.count,
        environment: this.environment.getDiagnostics(),
        ordinarySnow: this.snow.getDiagnostics(),
        aurora: this.aurora.getDiagnostics(),
        snowfield: this.snowfield.getDiagnostics(),
        skyStory: this.skyStory.getDiagnostics(),
        composition: this.compositionDiagnostics(),
        wind: {
          direction: this.wind.state.direction.toArray().map((value) => Number(value.toFixed(4))),
          gust: Number(this.wind.state.gust.toFixed(4)),
          near: Number(this.wind.state.near.toFixed(4)),
          air: Number(this.wind.state.air.toFixed(4)),
          sky: Number(this.wind.state.sky.toFixed(4)),
          receivers: {
            ground: this.ground.windReceiver,
            snow: this.snow.windReceiver,
            snowfield: this.snowfield.getDiagnostics(),
            aurora: this.aurora.windReceiver,
          },
        },
        signatureSnowflakes: this.snow.signatureCount,
        signatureLodCounts: this.snow.lodCounts,
        culledSignatures: this.snow.culledSignatures,
        signatureAtlasPixels: this.snow.textureSize,
        signatureTextureMemory: this.snow.textureMemory,
        focusBounds: this.snow.focusBounds,
        focusIdentity: this.snow.focusIdentity,
        signatureSemanticDetail: this.snow.semanticDetail,
        nameParticles: this.name.count,
        nameCanvasPixels: this.name.canvasSize,
        nameGather: Number(this.nameGather.toFixed(4)),
        nameStable: this.name.stable,
        nameOpacity: this.name.opacity,
        nameFont: this.name.font,
        nameLetterCounts: this.name.letterCounts,
        nameLetterProgress: this.name.letterProgress.map((value) => Number(value.toFixed(4))),
        nameSweep: Number(this.nameSweep.toFixed(4)),
        nameSweepPlayed: this.name.sweepPlayed,
        timelineSweep: this.timelineSweep,
        actors: this.name.actorDiagnostics,
        tour: { ...this.tour.getDiagnostics(), liveControlsVisible: Boolean(this.tourLive && !this.tourLive.hidden) },
        postcard: {
          saving: this.postcardSaving,
          operation: this.postcardOperation,
          downloadCount: this.postcardDownloadCount,
          shareAvailable: this.shareAvailable,
          shareCount: this.postcardShareCount,
          shareCancelCount: this.postcardShareCancelCount,
          lastShare: this.lastShare,
          lastShareError: this.lastShareError,
          last: this.lastPostcard,
          activeObjectUrls: this.postcardUrl ? 1 : 0,
          cachedPostcards: this.postcardCache ? 1 : 0,
          cacheReuseCount: this.postcardCacheReuseCount,
          pureMode: this.pureMode,
        },
        dpr: this.pixelRatio,
        dprCap: this.quality.dprCap,
        postDpr: this.postPixelRatio,
        postDprCap: this.quality.postDprCap ?? this.quality.dprCap,
        viewport: { width: this.width, height: this.height },
        performance: this.performanceSummary(),
        gather: Number(this.gather.toFixed(4)),
        morphCursor: this.morphCursor, targetGather: this.targetGather,
        winter: { resonance: this.resonance, filigree: this.filigree && this.crystalStyle === 'window', relief: this.relief },
        letter: this.letter.diagnostics, inkFrame: this.snow.inkFrame,
        reply: {...this.reply}, valley: {...this.valley},
        evening: this.evening?.diagnostics(), sound: this.sound?.diagnostics(),
        cabin: this.journey?.diagnostics(), gaze:this.gaze?.diagnostics(),
        invitation: this.invitation.diagnostics,
        state: this.gather > 0.995 ? 'tree' : this.gather < 0.005 ? 'scatter' : 'morphing',
        record: this.record,
        paused: this.paused,
        reducedMotion: this.reducedMotion,
        reading: {
          visible: Boolean(this.readingPanel && !this.readingPanel.hidden),
          manual: this.readingManual,
          pageScale: window.visualViewport?.scale || 1,
          forcedColors: Boolean(this.readingQuery?.matches),
          viewport: window.visualViewport ? {
            width: window.visualViewport.width,
            height: window.visualViewport.height,
            offsetLeft: window.visualViewport.offsetLeft,
            offsetTop: window.visualViewport.offsetTop,
          } : null,
        },
        hidden: document.hidden,
        animationActive: this.raf !== null,
        activeLoopCount: this.raf !== null ? 1 : 0,
        renderedFrameCount: this.renderedFrameCount,
        resources: { ...this.renderer.info.memory },
        renderTargets: this.post.targetCount,
        time: Number(this.time.toFixed(3)),
        gpu: this.gpuDescription(),
        camera: {
          position: this.camera.position.toArray().map((value) => Number(value.toFixed(4))),
          target: this.interaction.target.toArray().map((value) => Number(value.toFixed(4))),
          distance: Number(this.camera.position.distanceTo(this.interaction.target).toFixed(4)),
        },
        zoom: this.interaction.getDiagnostics(),
        drawCalls: this.renderer.info.render.calls,
      }),
      seekStory: (value) => {
        if (this.reviewStory === null || !Number.isFinite(value)) return false;
        this.reviewStory = THREE.MathUtils.clamp(value, 0, 1);
        this.requestRender();
        return true;
      },
      seekName: (value) => {
        if (this.reviewName === null || !Number.isFinite(value)) return false;
        this.reviewName = THREE.MathUtils.clamp(value, 0, 1);
        this.nameSweep = 0;
        this.requestRender();
        return true;
      },
      seekTime: (value) => {
        if (!this.reviewSeek || !Number.isFinite(value)) return false;
        this.time = Math.max(0, value);
        if (this.freezeTime) this.reviewTime = this.time;
        this.updateNameGather();
        if (this.freezeTime) {
          this.stop();
          this.frame(performance.now());
        } else this.requestRender();
        return true;
      },
      seekLetter: age => {
        if (!this.reviewSeek || !this.freezeTime || this.paused || !this.letter.seek(age)) return false;
        this.requestRender();
        return true;
      },
      seekOrbit: (value) => {
        if (!this.reviewSeek || !Number.isFinite(value)) return false;
        const accepted = this.interaction.setReviewOrbit(value);
        this.requestRender();
        return accepted;
      },
      seekZoom: (name) => {
        if (!this.reviewSeek || !this.interaction.setReviewZoom(name)) return false;
        this.requestRender();
        return true;
      },
      getFirstCompositeFrame: () => this.posterAudit ? this.firstCompositeImage || null : null,
      resetPerformance: () => {
        this.performance.windows = [];
        this.performance.frames = 0;
        this.performance.elapsed = 0;
        this.performance.frameTimes = [];
        this.performance.longTasks = [];
        this.performance.inputLatencies = [];
        this.performance.collecting = true;
      },
    };
  }

  fail(error, message) {
    if (this.failed) return;
    this.failed = true;
    this.gaze?.dispose();
    this.journey?.dispose();
    this.sound?.dispose();
    this.keepsake?.dispose();
    this.failureReason = error?.message || String(error);
    if (this.openingPoster) this.openingPoster.hidden = false;
    this.stop();
    this.onError(error, message);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.gaze?.dispose();
    this.journey?.dispose();
    this.sound?.dispose();
    this.keepsake?.dispose();
    this.disposeQuietMenu?.();
    this.footerObserver?.disconnect();
    if (this.measureFooter) document.fonts?.removeEventListener('loadingdone',this.measureFooter);
    this.stop();
    window.clearTimeout(this.readyTimer);
    this.longTaskObserver?.disconnect();
    this.invitation.dispose();
    this.pauseButton?.removeEventListener('click', this.onPauseButton);
    this.readingToggle?.removeEventListener('click', this.onReadingToggle);
    this.readingPause?.removeEventListener('click', this.onReadingPause);
    this.readingReset?.removeEventListener('click', this.onReadingReset);
    this.tourToggle?.removeEventListener('click', this.onTourToggle);
    this.tourExit?.removeEventListener('click', this.onTourExit);
    this.tourLiveToggle?.removeEventListener('click', this.onTourToggle);
    this.tourLiveExit?.removeEventListener('click', this.onTourExit);
    for (const [button, handler] of this.tourChapterHandlers || []) button.removeEventListener('click', handler);
    this.saveButton?.removeEventListener('click', this.onSavePostcard);
    this.shareButton?.removeEventListener('click', this.onSharePostcard);
    window.removeEventListener('keydown', this.onPureKey);
    window.clearTimeout(this.postcardUrlTimer);
    if (this.postcardUrl) URL.revokeObjectURL(this.postcardUrl);
    this.postcardUrl = null;
    this.postcardCache = null;
    window.visualViewport?.removeEventListener('resize', this.onReadingViewport);
    window.visualViewport?.removeEventListener('scroll', this.onReadingViewport);
    this.readingQuery?.removeEventListener?.('change', this.onReadingColorChange);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onResize);
    window.visualViewport?.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.motionQuery.removeEventListener?.('change', this.onMotionChange);
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    window.removeEventListener('pagehide', this.onPageHide);
    document.removeEventListener('freeze',this.onFreeze);
    document.removeEventListener('resume',this.onThaw);
    window.removeEventListener('pageshow',this.onThaw);
    this.interaction.dispose();
    document.body.classList.remove('has-landscape-direction');
    this.name.dispose();
    this.skyStory.dispose();
    this.tree.dispose();
    this.ground.dispose();
    this.snow.dispose();
    this.snowfield.dispose();
    this.environment.dispose();
    this.aurora.dispose();
    this.post.dispose();
    this.renderer.dispose();
  }
}
