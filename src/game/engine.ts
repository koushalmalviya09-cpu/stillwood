import { SoundEngine } from './audio';
import { getSkin, MOON_UNLOCK_CODE } from './skins';
import { appendEndlessChunk, buildStage } from './stages';
import {
  AnimalEntity,
  ControlMode,
  FloatText,
  GamePhase,
  HudSnapshot,
  MusicTrackId,
  Particle,
  Platform,
  RagdollNode,
  RagdollStick,
  RollingLog,
  SkinId,
  StageData,
  SurfaceKind,
  Vec2,
} from './types';

const STILT_LEN = 118;
const MAX_STRIDE = STILT_LEN * 0.86; // comfortable wide athletic step without unfair split deaths
const BASE_GRAVITY = 1180;
const FIXED_DT = 1 / 120;
const PARTICLE_POOL_SIZE = 180;
const TEXT_POOL_SIZE = 24;
const PX_PER_METER = 48;

interface StiltAttachment {
  type: 'platform' | 'log';
  platformId?: string;
  logId?: string;
  localOffset: number;
  lastWorldX: number;
  lastWorldY: number;
}

interface StiltState {
  hipOffset: number;
  tipX: number;
  tipY: number;
  topX: number;
  topY: number;
  planted: boolean;
  stamping: boolean;
  attach: StiltAttachment | null;
  lastSurface: SurfaceKind | 'log';
  angle: number;
}

interface ScarfNode {
  x: number;
  y: number;
  ox: number;
  oy: number;
}

interface BgMote {
  x: number;
  y: number;
  r: number;
  speed: number;
  drift: number;
  phase: number;
  alpha: number;
}

interface WindStreak {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
}

interface StarDot {
  x: number;
  y: number;
  r: number;
  phase: number;
  speed: number;
}

interface SurfaceHit {
  hit: boolean;
  x: number;
  y: number;
  nx: number;
  ny: number;
  surface: SurfaceKind | 'log';
  platform?: Platform;
  log?: RollingLog;
  localOffset: number;
}

interface StickInput {
  active: boolean;
  x: number; // -1..1
  y: number; // -1..1
}

const STORAGE_BEST_KEY = 'stiltwood_best_v1';
const STORAGE_SKIN_KEY = 'stiltwood_skin_v1';
const STORAGE_MUSIC_KEY = 'stiltwood_music_v1';
const STORAGE_CTRL_KEY = 'stiltwood_ctrl_v1';
const STORAGE_MOON_KEY = 'stiltwood_moon_unlocked_v1';

export class StiltwoodEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private onHud: (snapshot: HudSnapshot) => void;
  public audio: SoundEngine;

  private rafId: number | null = null;
  private lastFrameTime = 0;
  private accumulator = 0;
  private worldTime = 0;
  private hudEmitTimer = 0;
  private viewW = 1280;
  private viewH = 720;
  private dpr = 1;
  private camX = 0;
  private camY = 0;
  private camZoom = 1;
  private shakeMag = 0;
  private hitstopTimer = 0;

  private backdrops: Record<'meadow' | 'jungle' | 'moon', { img: HTMLImageElement; loaded: boolean }>;

  private phase: GamePhase = 'title';
  private stageIndex = 0;
  private stage!: StageData;
  private endlessCursorX = 0;
  private endlessCursorY = 470;
  private endlessChunkCount = 6;
  private bestScores: Record<number, number> = {};
  private maxDistance = 0;
  private collectedAcorns = 0;
  private totalAcorns = 0;
  private stepCount = 0;
  private checkpointX = 0;
  private checkpointY = 0;
  private hasCheckpoint = false;
  private wipeoutReason: HudSnapshot['wipeoutReason'] = null;
  private wipeoutTimer = 0;
  private toastText: string | null = null;
  private toastKey = 0;
  private toastTimer = 0;

  // Preferences & unlock
  private skinId: SkinId = 'goat';
  private musicTrack: MusicTrackId = 'auto';
  private controlMode: ControlMode = 'sticks';
  private moonUnlocked = false;

  // Player state (true Walk Master inverted pendulum with persistent pivotAngVel!)
  private hipX = 160;
  private hipY = 360;
  private hipVX = 0;
  private hipVY = 0;
  private pivotAngle = 0;
  private pivotAngVel = 0;
  private bodyTilt = 0;
  private bodyTiltVel = 0;
  private squash = 1;
  private squashVel = 0;
  private bellSwing = 0;
  private bellSwingVel = 0;
  private blinkTimer = 2.4;
  private isBlinking = false;
  private airborne = false;
  private airGrace = 0;
  private facing = 1;

  private stilts: [StiltState, StiltState];
  private plantedIdx: 0 | 1 = 1;
  private bothPlanted = true;
  private activeFreeIdx: 0 | 1 = 0;
  private swingTargetX = 0;
  private swingTargetY = 0;
  private isDraggingStep = false;
  private plantCooldown = 0;
  private activeStickSide: 0 | 1 | null = null;

  // Dual joystick state
  private leftStick: StickInput = { active: false, x: 0, y: 0 };
  private rightStick: StickInput = { active: false, x: 0, y: 0 };

  // Ragdoll state on wipeout
  private ragdollActive = false;
  private ragdollNodes: RagdollNode[] = [];
  private ragdollSticks: RagdollStick[] = [];
  private ragdollWaterSplashed = false;

  // Scarf cloth
  private scarf: ScarfNode[] = [];

  // Canvas drag & keyboard inputs
  private pointerDown = false;
  private pointerId: number | null = null;
  private pointerStartX = 0;
  private pointerStartY = 0;
  private dragOffsetX = 0;
  private dragOffsetY = 0;
  private keysHeld = new Set<string>();
  private keySteppingDir = 0;
  private keyStepTimer = 0;
  private lastTouchWasDrag = false;
  private currentWindForce = 0;

  // Pooled FX
  private particles: Particle[] = [];
  private floatTexts: FloatText[] = [];
  private bgMotes: BgMote[] = [];
  private windStreaks: WindStreak[] = [];
  private stars: StarDot[] = [];

  private handleResizeBound: () => void;
  private handlePointerDownBound: (e: PointerEvent) => void;
  private handlePointerMoveBound: (e: PointerEvent) => void;
  private handlePointerUpBound: (e: PointerEvent) => void;
  private handleKeyDownBound: (e: KeyboardEvent) => void;
  private handleKeyUpBound: (e: KeyboardEvent) => void;
  private handleBlurBound: () => void;

  constructor(canvas: HTMLCanvasElement, onHud: (snapshot: HudSnapshot) => void) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Could not initialize 2D context');
    this.ctx = context;
    this.onHud = onHud;

    const savedMuted = this.readStorage('stiltwood_muted') === '1';
    this.audio = new SoundEngine(savedMuted);
    this.loadBestScores();

    this.moonUnlocked = this.readStorage(STORAGE_MOON_KEY) === '1';
    const savedSkin = this.readStorage(STORAGE_SKIN_KEY) as SkinId | null;
    if (savedSkin && ['goat', 'fox', 'stag', 'frog', 'astro'].includes(savedSkin)) {
      this.skinId = savedSkin === 'astro' && !this.moonUnlocked ? 'goat' : savedSkin;
    }
    const savedMusic = this.readStorage(STORAGE_MUSIC_KEY) as MusicTrackId | null;
    if (savedMusic && ['auto', 'meadow', 'jungle', 'lunar'].includes(savedMusic)) {
      this.musicTrack = savedMusic;
    }
    const savedCtrl = this.readStorage(STORAGE_CTRL_KEY) as ControlMode | null;
    if (savedCtrl === 'sticks' || savedCtrl === 'drag') {
      this.controlMode = savedCtrl;
    }

    this.backdrops = {
      meadow: this.loadBackdrop('/src/assets/images/stiltwood_sky_backdrop_1798196728955.jpg'),
      jungle: this.loadBackdrop('/src/assets/images/stiltwood_jungle_backdrop_1798197846924.jpg'),
      moon: this.loadBackdrop('/src/assets/images/stiltwood_moon_backdrop_1798197848972.jpg'),
    };

    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 4,
        life: 0,
        maxLife: 1,
        color: '#fff',
        alpha: 1,
        gravity: 400,
        rot: 0,
        vrot: 0,
        shape: 'circle',
      });
    }
    for (let i = 0; i < TEXT_POOL_SIZE; i++) {
      this.floatTexts.push({
        active: false,
        x: 0,
        y: 0,
        vy: -40,
        text: '',
        color: '#FAF0DA',
        life: 0,
        maxLife: 1,
      });
    }
    for (let i = 0; i < 38; i++) {
      this.bgMotes.push({
        x: Math.random(),
        y: Math.random(),
        r: 1.5 + Math.random() * 2.8,
        speed: 0.008 + Math.random() * 0.018,
        drift: (Math.random() - 0.5) * 0.01,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.25 + Math.random() * 0.45,
      });
    }
    for (let i = 0; i < 16; i++) {
      this.windStreaks.push({
        x: Math.random() * 1400,
        y: 80 + Math.random() * 520,
        len: 40 + Math.random() * 75,
        speed: 320 + Math.random() * 220,
        alpha: 0.14 + Math.random() * 0.22,
      });
    }
    for (let i = 0; i < 90; i++) {
      this.stars.push({
        x: Math.random(),
        y: Math.random() * 0.72,
        r: 0.7 + Math.random() * 1.9,
        phase: Math.random() * Math.PI * 2,
        speed: 1.2 + Math.random() * 2.4,
      });
    }

    this.stilts = [this.makeEmptyStilt(-6), this.makeEmptyStilt(6)];
    this.loadStage(0, true);

    this.handleResizeBound = this.handleResize.bind(this);
    this.handlePointerDownBound = this.onPointerDown.bind(this);
    this.handlePointerMoveBound = this.onPointerMove.bind(this);
    this.handlePointerUpBound = this.onPointerUp.bind(this);
    this.handleKeyDownBound = this.onKeyDown.bind(this);
    this.handleKeyUpBound = this.onKeyUp.bind(this);
    this.handleBlurBound = this.onBlur.bind(this);

    this.attachEvents();
    this.handleResize();
    this.emitHud();
    this.startLoop();
  }

  private loadBackdrop(src: string): { img: HTMLImageElement; loaded: boolean } {
    const entry = { img: new Image(), loaded: false };
    entry.img.onload = () => {
      entry.loaded = true;
    };
    entry.img.src = src;
    return entry;
  }

  private readStorage(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  private writeStorage(key: string, val: string): void {
    try {
      localStorage.setItem(key, val);
    } catch {
      // ignore quota errors
    }
  }

  private makeEmptyStilt(hipOffset: number): StiltState {
    return {
      hipOffset,
      tipX: 0,
      tipY: 0,
      topX: 0,
      topY: 0,
      planted: false,
      stamping: false,
      attach: null,
      lastSurface: 'grass',
      angle: 0,
    };
  }

  private loadBestScores(): void {
    try {
      const raw = localStorage.getItem(STORAGE_BEST_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          this.bestScores = parsed;
        }
      }
    } catch {
      this.bestScores = {};
    }
  }

  private saveBestScore(): void {
    const prev = this.bestScores[this.stageIndex] ?? 0;
    if (this.maxDistance > prev) {
      this.bestScores[this.stageIndex] = this.maxDistance;
      this.writeStorage(STORAGE_BEST_KEY, JSON.stringify(this.bestScores));
    }
  }

  private currentGravity(): number {
    return BASE_GRAVITY * (this.stage.gravityScale ?? 1);
  }

  private syncMusicTrack(): void {
    if (this.musicTrack === 'auto') {
      if (this.stage.isMoon) this.audio.setTrack('lunar');
      else if (this.stage.isJungle) this.audio.setTrack('jungle');
      else this.audio.setTrack('meadow');
    } else {
      this.audio.setTrack(this.musicTrack);
    }
  }

  // ---- Public API ----

  public setSkin(skinId: SkinId): void {
    this.audio.unlock();
    if (skinId === 'astro' && !this.moonUnlocked) return;
    this.skinId = skinId;
    this.writeStorage(STORAGE_SKIN_KEY, skinId);
    this.audio.playButtonClick();
    this.emitHud();
  }

  public setMusicTrack(track: MusicTrackId): void {
    this.audio.unlock();
    this.musicTrack = track;
    this.writeStorage(STORAGE_MUSIC_KEY, track);
    this.syncMusicTrack();
    this.audio.playButtonClick();
    this.emitHud();
  }

  public setControlMode(mode: ControlMode): void {
    this.audio.unlock();
    this.controlMode = mode;
    this.writeStorage(STORAGE_CTRL_KEY, mode);
    this.clearInputs();
    this.audio.playButtonClick();
    this.emitHud();
  }

  public tryUnlockMoon(code: string): boolean {
    this.audio.unlock();
    if (code.trim() === MOON_UNLOCK_CODE) {
      this.moonUnlocked = true;
      this.writeStorage(STORAGE_MOON_KEY, '1');
      this.audio.playUnlockFanfare();
      this.showToast('Moon Mode & Lunar Kid unlocked!');
      this.emitHud();
      return true;
    }
    return false;
  }

  public setJoystickInput(side: 'left' | 'right', active: boolean, nx: number, ny: number): void {
    this.audio.unlock();
    const stick = side === 'left' ? this.leftStick : this.rightStick;
    const wasActive = stick.active;
    stick.active = active;
    stick.x = Math.max(-1, Math.min(1, nx));
    stick.y = Math.max(-1, Math.min(1, ny));

    if (this.phase !== 'playing' || this.ragdollActive) return;

    const sideIdx: 0 | 1 = side === 'left' ? 0 : 1;
    const otherIdx: 0 | 1 = side === 'left' ? 1 : 0;

    if (active && !wasActive && !this.airborne) {
      if (this.activeStickSide === null || this.activeStickSide === sideIdx) {
        this.beginSpecificStep(sideIdx);
        this.activeStickSide = sideIdx;
      }
    } else if (!active && wasActive) {
      if (this.activeStickSide === sideIdx) {
        this.releaseStepToPlant();
        this.activeStickSide = null;
        const otherStick = otherIdx === 0 ? this.leftStick : this.rightStick;
        if (otherStick.active && !this.airborne) {
          this.beginSpecificStep(otherIdx);
          this.activeStickSide = otherIdx;
        }
      }
    }
  }

  private beginSpecificStep(legIdx: 0 | 1): void {
    if (this.airborne || this.ragdollActive) return;
    const otherIdx: 0 | 1 = legIdx === 0 ? 1 : 0;
    const other = this.stilts[otherIdx];

    if (!this.bothPlanted && !other.planted) return;

    // If the player switches directly to the other leg while previous leg wasn't planted yet, plant old leg cleanly if near ground
    if (!this.bothPlanted && this.activeFreeIdx !== legIdx) {
      const prevFree = this.stilts[this.activeFreeIdx];
      const quickHit = this.sampleSurfaceAt(prevFree.tipX, prevFree.tipY - 24, prevFree.tipY + 56, 12);
      if (quickHit.hit) {
        this.plantStiltAt(this.activeFreeIdx, quickHit);
      } else {
        return;
      }
    }

    this.activeFreeIdx = legIdx;
    this.plantedIdx = otherIdx;
    this.bothPlanted = false;

    const free = this.stilts[legIdx];
    const planted = this.stilts[otherIdx];
    free.planted = false;
    free.stamping = false;
    free.attach = null;
    this.isDraggingStep = true;
    this.plantCooldown = 0.06;

    // Initialize persistent pendulum state smoothly from hip relative to planted tip
    this.pivotAngle = Math.atan2(this.hipX - planted.tipX, Math.max(12, planted.tipY - this.hipY));
    this.pivotAngVel = Math.max(-1.6, Math.min(1.6, this.hipVX / STILT_LEN * 0.55));

    this.swingTargetX = free.tipX;
    this.swingTargetY = free.tipY - 34;
    this.audio.playStiltLift();
  }

  private attachEvents(): void {
    window.addEventListener('resize', this.handleResizeBound);
    window.addEventListener('blur', this.handleBlurBound);
    window.addEventListener('keydown', this.handleKeyDownBound);
    window.addEventListener('keyup', this.handleKeyUpBound);
    this.canvas.addEventListener('pointerdown', this.handlePointerDownBound);
    window.addEventListener('pointermove', this.handlePointerMoveBound);
    window.addEventListener('pointerup', this.handlePointerUpBound);
    window.addEventListener('pointercancel', this.handlePointerUpBound);
  }

  public dispose(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('resize', this.handleResizeBound);
    window.removeEventListener('blur', this.handleBlurBound);
    window.removeEventListener('keydown', this.handleKeyDownBound);
    window.removeEventListener('keyup', this.handleKeyUpBound);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDownBound);
    window.removeEventListener('pointermove', this.handlePointerMoveBound);
    window.removeEventListener('pointerup', this.handlePointerUpBound);
    window.removeEventListener('pointercancel', this.handlePointerUpBound);
    this.audio.dispose();
  }

  private handleResize(): void {
    const rect = this.canvas.getBoundingClientRect();
    this.viewW = Math.max(320, rect.width || window.innerWidth);
    this.viewH = Math.max(320, rect.height || window.innerHeight);
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.viewW * this.dpr);
    this.canvas.height = Math.round(this.viewH * this.dpr);

    const isPortrait = this.viewH > this.viewW;
    if (isPortrait) {
      this.camZoom = Math.max(0.58, Math.min(0.86, this.viewW / 600));
    } else {
      this.camZoom = Math.max(0.76, Math.min(1.06, Math.min(this.viewW / 1060, this.viewH / 640)));
    }
  }

  public startGame(stageIdx?: number): void {
    this.audio.unlock();
    const target = typeof stageIdx === 'number' ? stageIdx : this.stageIndex;
    if (target === 6 && !this.moonUnlocked) return;
    this.audio.playButtonClick();
    this.loadStage(target, true);
    this.phase = 'playing';
    this.emitHud();
  }

  public selectStage(stageIdx: number): void {
    this.audio.unlock();
    if (stageIdx === 6 && !this.moonUnlocked) return;
    this.audio.playButtonClick();
    this.loadStage(stageIdx, true);
    this.emitHud();
  }

  public restartFull(): void {
    this.audio.unlock();
    this.audio.playButtonClick();
    this.loadStage(this.stageIndex, true);
    this.phase = 'playing';
    this.emitHud();
  }

  public retryCheckpoint(): void {
    this.audio.unlock();
    this.audio.playButtonClick();
    if (this.hasCheckpoint) {
      this.resetDynamicHazards();
      this.placePlayerOnStilts(this.checkpointX, this.checkpointY);
      this.phase = 'playing';
      this.wipeoutReason = null;
      this.ragdollActive = false;
      this.emitHud();
    } else {
      this.restartFull();
    }
  }

  public togglePause(): void {
    this.audio.unlock();
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.clearInputs();
      this.emitHud();
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.emitHud();
    }
  }

  public returnToTitle(): void {
    this.audio.unlock();
    this.audio.playButtonClick();
    this.loadStage(this.stageIndex, true);
    this.phase = 'title';
    this.emitHud();
  }

  public nextStage(): void {
    const nextIdx = this.stageIndex === 5 && !this.moonUnlocked ? 0 : (this.stageIndex + 1) % 7;
    this.startGame(nextIdx);
  }

  public toggleMute(): boolean {
    this.audio.unlock();
    const muted = this.audio.toggleMute();
    this.writeStorage('stiltwood_muted', muted ? '1' : '0');
    this.emitHud();
    return muted;
  }

  private loadStage(index: number, keepPhase = false): void {
    this.stageIndex = index;
    this.stage = buildStage(index);
    this.syncMusicTrack();
    this.maxDistance = 0;
    this.collectedAcorns = 0;
    this.totalAcorns = this.stage.acorns.length;
    this.stepCount = 0;
    this.hasCheckpoint = false;
    this.checkpointX = this.stage.startX;
    this.checkpointY = this.stage.startY;
    this.wipeoutReason = null;
    this.wipeoutTimer = 0;
    this.ragdollActive = false;
    this.shakeMag = 0;
    this.hitstopTimer = 0;
    this.clearParticles();

    if (this.stage.endless) {
      const rightmost = this.stage.platforms.reduce((m, p) => Math.max(m, p.x + p.w), 340);
      this.endlessCursorX = rightmost;
      this.endlessCursorY = this.stage.platforms[this.stage.platforms.length - 1]?.y ?? this.stage.startY;
      this.endlessChunkCount = 6;
    }

    this.placePlayerOnStilts(this.stage.startX, this.stage.startY);
    this.camX = this.hipX - (this.viewW * 0.34) / this.camZoom;
    this.camY = this.hipY - (this.viewH * 0.46) / this.camZoom;
    if (!keepPhase) this.phase = 'playing';
  }

  private resetDynamicHazards(): void {
    for (const p of this.stage.platforms) {
      if (p.kind === 'crumble') {
        p.triggered = false;
        p.crumbleTimer = 0;
        p.fallen = false;
        p.fallVelY = 0;
        p.y = p.baseY;
      }
      if (p.kind === 'seesaw') {
        p.angle = 0;
        p.angVel = 0;
      }
      if (p.kind === 'raft') {
        p.dip = 0;
        p.dipVel = 0;
      }
    }
  }

  private placePlayerOnStilts(x: number, groundY: number): void {
    this.clearInputs();
    const halfSpan = 22;
    const leftTipX = x - halfSpan;
    const rightTipX = x + halfSpan;
    const legH = Math.sqrt(Math.max(400, STILT_LEN * STILT_LEN - halfSpan * halfSpan));

    this.hipX = x;
    this.hipY = groundY - legH;
    this.hipVX = 0;
    this.hipVY = 0;
    this.pivotAngle = 0;
    this.pivotAngVel = 0;
    this.bodyTilt = 0;
    this.bodyTiltVel = 0;
    this.squash = 1;
    this.squashVel = 0;
    this.bellSwing = 0;
    this.bellSwingVel = 0;
    this.airborne = false;
    this.airGrace = 0;
    this.plantCooldown = 0;
    this.bothPlanted = true;
    this.plantedIdx = 1;
    this.activeFreeIdx = 0;
    this.isDraggingStep = false;
    this.activeStickSide = null;
    this.facing = 1;

    const hitL = this.sampleSurfaceAt(leftTipX, groundY - 26, groundY + 52, 8);
    const hitR = this.sampleSurfaceAt(rightTipX, groundY - 26, groundY + 52, 8);

    this.stilts[0] = {
      hipOffset: -6,
      tipX: leftTipX,
      tipY: hitL.hit ? hitL.y : groundY,
      topX: this.hipX - 6,
      topY: this.hipY,
      planted: true,
      stamping: false,
      attach: hitL.hit
        ? {
            type: hitL.log ? 'log' : 'platform',
            platformId: hitL.platform?.id,
            logId: hitL.log?.id,
            localOffset: hitL.localOffset,
            lastWorldX: leftTipX,
            lastWorldY: hitL.y,
          }
        : null,
      lastSurface: hitL.hit ? hitL.surface : 'grass',
      angle: Math.atan2(this.hipX - leftTipX, (hitL.hit ? hitL.y : groundY) - this.hipY),
    };

    this.stilts[1] = {
      hipOffset: 6,
      tipX: rightTipX,
      tipY: hitR.hit ? hitR.y : groundY,
      topX: this.hipX + 6,
      topY: this.hipY,
      planted: true,
      stamping: false,
      attach: hitR.hit
        ? {
            type: hitR.log ? 'log' : 'platform',
            platformId: hitR.platform?.id,
            logId: hitR.log?.id,
            localOffset: hitR.localOffset,
            lastWorldX: rightTipX,
            lastWorldY: hitR.y,
          }
        : null,
      lastSurface: hitR.hit ? hitR.surface : 'grass',
      angle: Math.atan2(this.hipX - rightTipX, (hitR.hit ? hitR.y : groundY) - this.hipY),
    };

    this.swingTargetX = leftTipX;
    this.swingTargetY = groundY;

    this.scarf = [];
    for (let i = 0; i < 8; i++) {
      this.scarf.push({
        x: this.hipX - i * 8,
        y: this.hipY - 38,
        ox: this.hipX - i * 8,
        oy: this.hipY - 38,
      });
    }
  }

  private clearInputs(): void {
    this.pointerDown = false;
    this.pointerId = null;
    this.dragOffsetX = 0;
    this.dragOffsetY = 0;
    this.keysHeld.clear();
    this.keySteppingDir = 0;
    this.isDraggingStep = false;
    this.leftStick = { active: false, x: 0, y: 0 };
    this.rightStick = { active: false, x: 0, y: 0 };
    this.activeStickSide = null;
  }

  // ---- Input Handlers ----

  private onPointerDown(e: PointerEvent): void {
    this.audio.unlock();
    if (this.phase === 'wipeout') {
      if (this.wipeoutTimer > 0.35) this.retryCheckpoint();
      return;
    }
    if (this.phase !== 'playing' || this.controlMode !== 'drag') return;
    if (this.pointerDown) return;

    this.pointerDown = true;
    this.pointerId = e.pointerId;
    this.pointerStartX = e.clientX;
    this.pointerStartY = e.clientY;
    this.dragOffsetX = 0;
    this.dragOffsetY = 0;
    this.lastTouchWasDrag = false;
    this.canvas.setPointerCapture?.(e.pointerId);
  }

  private onPointerMove(e: PointerEvent): void {
    if (!this.pointerDown || e.pointerId !== this.pointerId) return;
    if (this.phase !== 'playing' || this.controlMode !== 'drag') return;

    this.dragOffsetX = e.clientX - this.pointerStartX;
    this.dragOffsetY = e.clientY - this.pointerStartY;
    if (!this.isDraggingStep && Math.hypot(this.dragOffsetX, this.dragOffsetY) > 7 && !this.airborne) {
      this.lastTouchWasDrag = true;
      this.beginStep(this.dragOffsetX >= -6 ? 1 : -1);
    }
  }

  private onPointerUp(e: PointerEvent): void {
    if (!this.pointerDown || e.pointerId !== this.pointerId) return;
    this.pointerDown = false;
    this.pointerId = null;

    if (this.phase === 'playing' && this.controlMode === 'drag') {
      if (!this.lastTouchWasDrag && !this.airborne) {
        const tapDir = e.clientX >= this.viewW * 0.36 ? 1 : -1;
        this.beginStep(tapDir);
        const planted = this.stilts[this.plantedIdx];
        this.swingTargetX = planted.tipX + tapDir * 86;
        this.swingTargetY = planted.tipY - 22;
        this.stilts[this.activeFreeIdx].stamping = true;
        this.isDraggingStep = false;
      } else if (this.isDraggingStep) {
        this.releaseStepToPlant();
      }
    }

    this.dragOffsetX = 0;
    this.dragOffsetY = 0;
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.repeat) {
      this.keysHeld.add(e.code);
      return;
    }
    this.audio.unlock();

    if (e.code === 'KeyM') {
      this.toggleMute();
      return;
    }
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.phase === 'playing' || this.phase === 'paused') this.togglePause();
      return;
    }
    if (e.code === 'KeyR') {
      if (this.phase === 'playing' || this.phase === 'wipeout' || this.phase === 'paused') {
        this.retryCheckpoint();
      }
      return;
    }
    if (this.phase === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
      e.preventDefault();
      this.startGame();
      return;
    }
    if (this.phase === 'wipeout' && (e.code === 'Enter' || e.code === 'Space')) {
      e.preventDefault();
      if (this.wipeoutTimer > 0.25) this.retryCheckpoint();
      return;
    }
    if (this.phase === 'clear' && (e.code === 'Enter' || e.code === 'Space')) {
      e.preventDefault();
      this.nextStage();
      return;
    }

    if (this.phase !== 'playing') return;
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    this.keysHeld.add(e.code);

    if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      this.keySteppingDir = 1;
      this.keyStepTimer = 0;
      if (!this.airborne) this.beginStep(1);
    } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      this.keySteppingDir = -1;
      this.keyStepTimer = 0;
      if (!this.airborne) this.beginStep(-1);
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.keysHeld.delete(e.code);
    if (this.phase !== 'playing') return;

    if ((e.code === 'ArrowRight' || e.code === 'KeyD') && this.keySteppingDir === 1) {
      if (this.keysHeld.has('ArrowLeft') || this.keysHeld.has('KeyA')) {
        this.keySteppingDir = -1;
        this.keyStepTimer = 0;
        this.beginStep(-1);
      } else {
        this.keySteppingDir = 0;
        if (this.isDraggingStep) this.releaseStepToPlant();
      }
    } else if ((e.code === 'ArrowLeft' || e.code === 'KeyA') && this.keySteppingDir === -1) {
      if (this.keysHeld.has('ArrowRight') || this.keysHeld.has('KeyD')) {
        this.keySteppingDir = 1;
        this.keyStepTimer = 0;
        this.beginStep(1);
      } else {
        this.keySteppingDir = 0;
        if (this.isDraggingStep) this.releaseStepToPlant();
      }
    }
  }

  private onBlur(): void {
    this.clearInputs();
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.emitHud();
    }
  }

  private beginStep(dir: number): void {
    if (this.airborne || this.ragdollActive) return;

    if (this.bothPlanted) {
      const rearIdx: 0 | 1 = this.stilts[0].tipX <= this.stilts[1].tipX ? 0 : 1;
      const frontIdx: 0 | 1 = rearIdx === 0 ? 1 : 0;
      this.activeFreeIdx = dir >= 0 ? rearIdx : frontIdx;
      this.plantedIdx = this.activeFreeIdx === 0 ? 1 : 0;
      this.bothPlanted = false;
    } else {
      this.activeFreeIdx = this.plantedIdx === 0 ? 1 : 0;
    }

    const free = this.stilts[this.activeFreeIdx];
    const planted = this.stilts[this.plantedIdx];
    free.planted = false;
    free.stamping = false;
    free.attach = null;
    this.isDraggingStep = true;
    this.plantCooldown = 0.06;
    this.pivotAngle = Math.atan2(this.hipX - planted.tipX, Math.max(12, planted.tipY - this.hipY));
    this.pivotAngVel = Math.max(-1.6, Math.min(1.6, this.hipVX / STILT_LEN * 0.55));
    this.swingTargetX = free.tipX;
    this.swingTargetY = free.tipY - 30;
    this.facing = dir >= 0 ? 1 : -1;
    this.audio.playStiltLift();
  }

  private releaseStepToPlant(): void {
    this.isDraggingStep = false;
    const free = this.stilts[this.activeFreeIdx];
    if (!free.planted) {
      free.stamping = true;
    }
  }

  // ---- Main RAF Loop ----

  private startLoop(): void {
    this.lastFrameTime = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastFrameTime) / 1000;
      this.lastFrameTime = now;
      const dt = Math.min(rawDt, 0.05);

      if (this.phase !== 'paused') {
        if (this.hitstopTimer > 0) {
          this.hitstopTimer -= dt;
        } else {
          this.accumulator += dt;
          while (this.accumulator >= FIXED_DT) {
            this.fixedUpdate(FIXED_DT);
            this.accumulator -= FIXED_DT;
          }
        }
      }

      this.render();

      this.hudEmitTimer += dt;
      if (this.hudEmitTimer >= 0.08) {
        this.hudEmitTimer = 0;
        this.emitHud();
      }

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private fixedUpdate(dt: number): void {
    this.worldTime += dt;
    this.shakeMag = Math.max(0, this.shakeMag - dt * 36);
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastText = null;
    }

    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0) {
      this.isBlinking = !this.isBlinking;
      this.blinkTimer = this.isBlinking ? 0.11 : 2.2 + Math.random() * 2.6;
    }

    // Little travel bell physics on hero's backpack
    const bellForce = -this.bellSwing * 95 - this.bellSwingVel * 6.5 - this.bodyTiltVel * 0.45;
    this.bellSwingVel += bellForce * dt;
    this.bellSwing = Math.max(-0.7, Math.min(0.7, this.bellSwing + this.bellSwingVel * dt));

    this.updateWorldObjects(dt);
    this.updateParticles(dt);
    this.updateFloatTexts(dt);

    for (const m of this.bgMotes) {
      m.x -= m.speed * dt + (this.currentWindForce > 0 ? 0.025 * dt : this.currentWindForce < 0 ? -0.025 * dt : 0);
      m.y += Math.sin(this.worldTime * 0.8 + m.phase) * m.drift * dt;
      if (m.x < -0.05) m.x = 1.05;
      if (m.x > 1.05) m.x = -0.05;
      if (m.y < 0.05) m.y = 0.9;
      if (m.y > 0.95) m.y = 0.1;
    }

    if (this.phase === 'title') {
      this.bodyTilt = Math.sin(this.worldTime * 1.4) * 0.045;
      this.hipX = this.stage.startX + Math.sin(this.worldTime * 1.1) * 4;
      const half = 22;
      const legH = Math.sqrt(STILT_LEN * STILT_LEN - half * half);
      this.hipY = this.stage.startY - legH + Math.sin(this.worldTime * 2.2) * 1.8;
      this.updateScarf(dt, 40 + Math.sin(this.worldTime * 1.6) * 20);
      this.updateCamera(dt, true);
      return;
    }

    if (this.phase === 'wipeout') {
      this.wipeoutTimer += dt;
      this.updateRagdoll(dt);
      this.updateScarf(dt, this.currentWindForce * 0.6);
      this.updateCamera(dt, false);
      return;
    }

    if (this.phase === 'clear') {
      this.bodyTilt = Math.sin(this.worldTime * 3.5) * 0.06;
      this.squash = 1 + Math.abs(Math.sin(this.worldTime * 5)) * 0.08;
      this.updateScarf(dt, 75);
      this.updateCamera(dt, true);
      return;
    }

    this.updateWind();
    if (this.plantCooldown > 0) this.plantCooldown -= dt;
    if (this.airGrace > 0) this.airGrace -= dt;

    const sqForce = (1 - this.squash) * 190 - this.squashVel * 14;
    this.squashVel += sqForce * dt;
    this.squash += this.squashVel * dt;

    if (this.airborne) {
      this.updateAirborne(dt);
    } else {
      this.updateWalking(dt);
    }

    for (const st of this.stilts) {
      st.topX = this.hipX + st.hipOffset;
      st.topY = this.hipY;
      st.angle = Math.atan2(st.topX - st.tipX, st.tipY - st.topY);
    }

    this.checkInteractions();

    if (this.stage.endless && this.hipX > this.endlessCursorX - 1100) {
      const next = appendEndlessChunk(
        this.stage,
        this.endlessCursorX,
        this.endlessCursorY,
        this.endlessChunkCount++
      );
      this.endlessCursorX = next.x;
      this.endlessCursorY = next.y;
    }

    const dist = Math.max(0, Math.floor((this.hipX - this.stage.startX) / PX_PER_METER));
    if (dist > this.maxDistance) {
      this.maxDistance = dist;
      this.saveBestScore();
    }

    this.updateScarf(dt, -this.hipVX * 0.4 + this.currentWindForce * 0.8 + (this.stage.isMoon ? 8 : 18));
    this.updateCamera(dt, false);
  }

  private updateWorldObjects(dt: number): void {
    for (const p of this.stage.platforms) {
      if (p.kind === 'moving' || p.kind === 'raft' || p.kind === 'moon_float') {
        const speed = p.moveSpeed ?? 1;
        const phase = p.movePhase ?? 0;
        if (p.moveAmpX) p.x = p.baseX + Math.sin(this.worldTime * speed + phase) * p.moveAmpX;
        let targetY = p.baseY;
        if (p.moveAmpY) targetY += Math.sin(this.worldTime * speed + phase) * p.moveAmpY;
        else if (p.kind === 'moon_float') targetY += Math.sin(this.worldTime * 1.1 + p.baseX * 0.01) * 5;
        if (p.kind === 'raft') {
          targetY += Math.sin(this.worldTime * 2.2 + p.baseX * 0.01) * 4.5;
          const dipForce = -(p.dip ?? 0) * 85 - (p.dipVel ?? 0) * 7;
          p.dipVel = (p.dipVel ?? 0) + dipForce * dt;
          p.dip = (p.dip ?? 0) + p.dipVel * dt;
          targetY += p.dip;
        }
        p.y = targetY;
      }
      if (p.kind === 'seesaw') {
        const ang = p.angle ?? 0;
        const restore = -ang * 12.5 - (p.angVel ?? 0) * 3.8;
        p.angVel = (p.angVel ?? 0) + restore * dt;
        p.angle = Math.max(-(p.maxAngle ?? 0.36), Math.min(p.maxAngle ?? 0.36, ang + p.angVel * dt));
      }
      if (p.kind === 'crumble' && p.triggered) {
        p.crumbleTimer = (p.crumbleTimer ?? 0) + dt;
        if (p.crumbleTimer > 0.65 && !p.fallen) {
          p.fallen = true;
          p.fallVelY = 40;
          this.audio.playCrumbleCrack();
          this.spawnBurst(p.x + p.w * 0.5, p.y + 8, 12, '#C8B899', 'rect', 180);
        }
        if (p.fallen) {
          p.fallVelY = (p.fallVelY ?? 0) + 920 * dt;
          p.y += p.fallVelY * dt;
        }
      }
    }
    for (const l of this.stage.logs) {
      l.angle += l.angVel * dt;
      l.angVel += (l.baseSpin - l.angVel) * Math.min(1, dt * 1.4);
    }
    for (const m of this.stage.mushrooms) {
      const f = -m.compress * 190 - m.compressVel * 11;
      m.compressVel += f * dt;
      m.compress = Math.max(-0.4, Math.min(0.65, m.compress + m.compressVel * dt));
    }
    for (const pend of this.stage.pendulums) {
      pend.angle = Math.sin(this.worldTime * pend.speed + pend.phase) * pend.maxAngle;
      pend.bobX = pend.pivotX + Math.sin(pend.angle) * pend.length;
      pend.bobY = pend.pivotY + Math.cos(pend.angle) * pend.length;
    }
    for (const ani of this.stage.animals) {
      if (ani.kind === 'toucan') {
        const s = Math.sin(this.worldTime * ani.speed + ani.phase);
        const newX = ani.baseX + s * ani.patrolW;
        ani.dir = newX >= ani.x ? 1 : -1;
        ani.x = newX;
        ani.y = ani.baseY + Math.sin(this.worldTime * 3.1 + ani.phase) * 20;
      } else if (ani.kind === 'croc') {
        const s = Math.sin(this.worldTime * ani.speed + ani.phase);
        const newX = ani.baseX + s * ani.patrolW;
        ani.dir = newX >= ani.x ? 1 : -1;
        ani.x = newX;
        ani.y = ani.baseY + Math.sin(this.worldTime * 2.2 + ani.phase) * 3;
      } else if (ani.kind === 'butterfly') {
        const s = Math.sin(this.worldTime * ani.speed + ani.phase);
        const newX = ani.baseX + s * ani.patrolW;
        ani.dir = newX >= ani.x ? 1 : -1;
        ani.x = newX;
        ani.y = ani.baseY + Math.cos(this.worldTime * 2.8 + ani.phase) * 26;
      }
    }
    for (const ac of this.stage.acorns) {
      if (!ac.collected) ac.y = ac.baseY + Math.sin(this.worldTime * 3.1 + ac.bobPhase) * 6;
    }
    for (const cp of this.stage.checkpoints) {
      if (cp.lit && cp.glow < 1) cp.glow = Math.min(1, cp.glow + dt * 2.5);
    }
  }

  private updateWind(): void {
    let target = 0;
    for (const w of this.stage.winds) {
      if (this.hipX >= w.x && this.hipX <= w.x + w.w) {
        target += w.force * (0.65 + 0.35 * Math.sin(this.worldTime * 1.4 + w.phase));
      }
    }
    this.currentWindForce += (target - this.currentWindForce) * 0.08;
    for (const s of this.windStreaks) {
      const dir = this.currentWindForce >= 0 ? 1 : -1;
      const spd = Math.max(40, Math.abs(this.currentWindForce) * 3.8);
      s.x += dir * (spd + s.speed * 0.3) * FIXED_DT;
      if (s.x > this.camX + this.viewW / this.camZoom + 120) {
        s.x = this.camX - 120;
        s.y = this.camY + Math.random() * (this.viewH / this.camZoom);
      } else if (s.x < this.camX - 140) {
        s.x = this.camX + this.viewW / this.camZoom + 120;
        s.y = this.camY + Math.random() * (this.viewH / this.camZoom);
      }
    }
  }

  private getAttachedPoint(attach: StiltAttachment): {
    x: number;
    y: number;
    ok: boolean;
    surface: SurfaceKind | 'log';
    platform?: Platform;
    log?: RollingLog;
  } {
    if (attach.type === 'platform' && attach.platformId) {
      const p = this.stage.platforms.find((it) => it.id === attach.platformId);
      if (!p || p.fallen) {
        return { x: attach.lastWorldX, y: attach.lastWorldY, ok: false, surface: 'wood' };
      }
      if (p.kind === 'seesaw') {
        const cx = p.x + p.w * 0.5;
        const cy = p.y + p.h * 0.5;
        const ang = p.angle ?? 0;
        const lx = Math.max(-p.w * 0.48, Math.min(p.w * 0.48, attach.localOffset));
        const ly = -p.h * 0.5;
        const wx = cx + lx * Math.cos(ang) - ly * Math.sin(ang);
        const wy = cy + lx * Math.sin(ang) + ly * Math.cos(ang);
        return { x: wx, y: wy, ok: true, surface: 'seesaw', platform: p };
      }
      const lx = Math.max(-p.w * 0.5 + 4, Math.min(p.w * 0.5 - 4, attach.localOffset));
      const t = (lx + p.w * 0.5) / p.w;
      const wx = p.x + p.w * 0.5 + lx;
      const wy = p.y + (p.slopeY ?? 0) * t;
      return { x: wx, y: wy, ok: true, surface: p.kind, platform: p };
    }

    if (attach.type === 'log' && attach.logId) {
      const l = this.stage.logs.find((it) => it.id === attach.logId);
      if (!l) return { x: attach.lastWorldX, y: attach.lastWorldY, ok: false, surface: 'log' };
      const theta = l.angle + attach.localOffset;
      const wx = l.x + Math.cos(theta) * l.radius;
      const wy = l.y + Math.sin(theta) * l.radius;
      const ok = Math.sin(theta) < -0.15;
      return { x: wx, y: wy, ok, surface: 'log', log: l };
    }

    return { x: attach.lastWorldX, y: attach.lastWorldY, ok: false, surface: 'grass' };
  }

  private plantStiltAt(idx: 0 | 1, hit: SurfaceHit): void {
    const s = this.stilts[idx];
    const prevY = s.tipY;
    s.tipX = hit.x;
    s.tipY = hit.y;
    s.planted = true;
    s.stamping = false;
    s.lastSurface = hit.surface;
    s.attach = {
      type: hit.log ? 'log' : 'platform',
      platformId: hit.platform?.id,
      logId: hit.log?.id,
      localOffset: hit.localOffset,
      lastWorldX: hit.x,
      lastWorldY: hit.y,
    };

    const impactSpeed = Math.max(90, Math.abs(hit.y - prevY) * 14);
    this.plantedIdx = idx;
    this.activeFreeIdx = idx === 0 ? 1 : 0;
    this.bothPlanted = this.stilts[this.activeFreeIdx].planted;
    this.stepCount++;
    this.pivotAngle = Math.atan2(this.hipX - s.tipX, Math.max(12, s.tipY - this.hipY));
    this.pivotAngVel = Math.max(-1.2, Math.min(1.2, this.pivotAngVel * 0.35));

    this.squash = 0.85;
    this.squashVel = 1.9;
    this.bellSwingVel += (hit.x > this.hipX ? -3.2 : 3.2);
    this.shakeMag = Math.max(this.shakeMag, Math.min(4.8, impactSpeed / 150));
    this.audio.playStiltPlant(hit.surface, Math.min(1.05, impactSpeed / 300));

    if (hit.platform?.kind === 'raft') {
      hit.platform.dipVel = (hit.platform.dipVel ?? 0) + 120;
      this.spawnBurst(hit.x, hit.y + 8, 8, '#D8F1F5', 'droplet', 165);
    } else if (hit.surface === 'moon_rock' || hit.surface === 'moon_float') {
      this.spawnBurst(hit.x, hit.y, 12, '#CBE0EB', 'circle', 90, 105);
    } else if (hit.surface === 'ice') {
      this.spawnBurst(hit.x, hit.y, 7, '#E6F5FA', 'spark', 120);
    } else if (hit.surface === 'grass' || hit.surface === 'jungle_stone') {
      this.spawnBurst(hit.x, hit.y, 7, '#8AB568', 'leaf', 105);
    } else {
      this.spawnBurst(hit.x, hit.y, 7, '#D8CCB4', 'circle', 105);
    }

    if (hit.log) {
      hit.log.angVel += (this.hipVX >= 0 ? 0.2 : -0.2);
    }
  }

  private updateWalking(dt: number): void {
    const g = this.currentGravity();
    const planted = this.stilts[this.plantedIdx];
    const free = this.stilts[this.activeFreeIdx];

    // 1. Keep planted stilt anchored to moving/tilting/spinning platform
    if (planted.attach) {
      const pt = this.getAttachedPoint(planted.attach);
      if (!pt.ok) {
        this.airborne = true;
        this.bothPlanted = false;
        planted.planted = false;
        planted.attach = null;
        this.airGrace = 0.08;
        return;
      }

      if (pt.surface === 'ice' && pt.platform && !this.bothPlanted) {
        if (Math.abs(this.pivotAngle) > 0.16) {
          planted.attach.localOffset -= Math.sin(this.pivotAngle) * 115 * dt;
          if (Math.random() < 0.2) {
            this.spawnParticle(pt.x, pt.y, -Math.sin(this.pivotAngle) * 40, -30, 3, 0.25, '#DCEFF5', 220, 'spark');
          }
          if (Math.abs(planted.attach.localOffset) > pt.platform.w * 0.5 + 8) {
            this.airborne = true;
            planted.planted = false;
            planted.attach = null;
            return;
          }
        }
      }

      if (pt.surface === 'seesaw' && pt.platform) {
        const leverage = planted.attach.localOffset / (pt.platform.w * 0.5);
        pt.platform.angVel = (pt.platform.angVel ?? 0) + leverage * 4.8 * dt;
      }
      if (pt.surface === 'raft' && pt.platform) {
        pt.platform.dipVel = (pt.platform.dipVel ?? 0) + 24 * dt;
      }
      if (pt.surface === 'crumble' && pt.platform && !pt.platform.triggered) {
        pt.platform.triggered = true;
        this.audio.playCrumbleCrack();
      }

      planted.tipX = pt.x;
      planted.tipY = pt.y;
      planted.attach.lastWorldX = pt.x;
      planted.attach.lastWorldY = pt.y;
      planted.lastSurface = pt.surface;
    }

    // 2. Two-foot stable stance (smoothly centers hips between both stilts — true Walk Master posture!)
    if (this.bothPlanted) {
      const other = this.stilts[this.activeFreeIdx];
      if (other.attach) {
        const opt = this.getAttachedPoint(other.attach);
        if (opt.ok) {
          other.tipX = opt.x;
          other.tipY = opt.y;
          if (opt.surface === 'seesaw' && opt.platform) {
            const lev = other.attach.localOffset / (opt.platform.w * 0.5);
            opt.platform.angVel = (opt.platform.angVel ?? 0) + lev * 4.2 * dt;
          }
          if (opt.surface === 'raft' && opt.platform) {
            opt.platform.dipVel = (opt.platform.dipVel ?? 0) + 16 * dt;
          }
          if (opt.surface === 'crumble' && opt.platform && !opt.platform.triggered) {
            opt.platform.triggered = true;
            this.audio.playCrumbleCrack();
          }
        } else {
          this.bothPlanted = false;
          other.planted = false;
          other.attach = null;
        }
      }

      if (this.bothPlanted) {
        const s0 = this.stilts[0];
        const s1 = this.stilts[1];
        const midX = (s0.tipX + s1.tipX) * 0.5;
        const halfDist = Math.min(STILT_LEN * 0.88, Math.abs(s1.tipX - s0.tipX) * 0.5);
        const legH = Math.sqrt(Math.max(900, STILT_LEN * STILT_LEN - halfDist * halfDist));
        const targetHipY = (s0.tipY + s1.tipY) * 0.5 - legH;

        const prevX = this.hipX;
        const prevY = this.hipY;
        const lerp = Math.min(1, dt * 11);
        this.hipX += (midX - this.hipX) * lerp;
        this.hipY += (targetHipY - this.hipY) * lerp;
        this.hipVX = (this.hipX - prevX) / dt;
        this.hipVY = (this.hipY - prevY) / dt;
        this.pivotAngle *= 0.85;
        this.pivotAngVel *= 0.7;
        this.bodyTiltVel += (-this.bodyTilt * 45 - this.bodyTiltVel * 9) * dt;
        this.bodyTilt += this.bodyTiltVel * dt;
        return;
      }
    }

    // 3. Single-leg WALK MASTER pendulum balancing & silky direct free-stilt swinging!
    const boostLift = this.keysHeld.has('ArrowUp') || this.keysHeld.has('KeyW') || this.keysHeld.has('Space');
    const activeStick = this.activeStickSide === 0 ? this.leftStick : this.activeStickSide === 1 ? this.rightStick : null;

    let wantLean = 0; // desired balanced lean angle (-0.32..+0.36) while player aims a step
    let stickDownToPlant = false;

    if (activeStick && activeStick.active) {
      // Intuitive Dual-Stick Mapping:
      // Left/Right swings free leg forward/back cleanly over [-MAX_STRIDE, +MAX_STRIDE]
      // Pushing UP lifts foot way high to clear tall rocks/logs!
      // Pushing DOWN lowers the foot right to the surface and plants on contact!
      const rawReach = activeStick.x * (MAX_STRIDE * 1.08);
      const reachX = Math.max(-MAX_STRIDE, Math.min(MAX_STRIDE, rawReach));
      const upLift = Math.max(0, -activeStick.y) * 92;
      const autoArc = Math.min(54, Math.abs(reachX) * 0.38);
      const dropPush = Math.max(0, activeStick.y) * 62;

      this.swingTargetX = planted.tipX + reachX;
      this.swingTargetY = planted.tipY - Math.max(12, autoArc + upLift - dropPush);
      if (Math.abs(reachX) > 10) this.facing = reachX >= 0 ? 1 : -1;

      wantLean = Math.max(-0.34, Math.min(0.38, activeStick.x * 0.34));
      stickDownToPlant = activeStick.y > 0.58 && Math.abs(reachX) > 22;
    } else if (this.isDraggingStep && this.pointerDown) {
      const clampedDX = Math.max(-MAX_STRIDE, Math.min(MAX_STRIDE, this.dragOffsetX * 1.15));
      const upLift = Math.max(0, -this.dragOffsetY) * 0.9;
      const autoArc = Math.min(50, Math.abs(clampedDX) * 0.34);
      const dropPush = Math.max(0, this.dragOffsetY) * 0.7;

      this.swingTargetX = planted.tipX + clampedDX;
      this.swingTargetY = planted.tipY - Math.max(12, autoArc + upLift - dropPush);
      if (Math.abs(clampedDX) > 10) this.facing = clampedDX >= 0 ? 1 : -1;
      wantLean = Math.max(-0.34, Math.min(0.38, clampedDX / MAX_STRIDE * 0.32));
      stickDownToPlant = this.dragOffsetY > 45;
    } else if (this.isDraggingStep && this.keySteppingDir !== 0) {
      this.keyStepTimer += dt;
      const stride = Math.min(MAX_STRIDE * 0.92, 46 + this.keyStepTimer * 260);
      const lift = boostLift ? 88 : 48 + Math.sin(Math.min(Math.PI, this.keyStepTimer * 5.0)) * 22;
      this.swingTargetX = planted.tipX + this.keySteppingDir * stride;
      this.swingTargetY = planted.tipY - lift;
      this.facing = this.keySteppingDir >= 0 ? 1 : -1;
      wantLean = this.keySteppingDir * 0.28;
    }

    // Clamp target within leg length radius from planted hip projection
    const dxT = this.swingTargetX - this.hipX;
    const dyT = this.swingTargetY - this.hipY;
    const dT = Math.hypot(dxT, dyT);
    if (dT > STILT_LEN * 0.98) {
      const k = (STILT_LEN * 0.98) / dT;
      this.swingTargetX = this.hipX + dxT * k;
      this.swingTargetY = this.hipY + dyT * k;
    }

    // Persistent, buttery-smooth angular spring + gravity physics (NO runaway explosions!)
    const angSpring = this.isDraggingStep ? 11.5 : 4.2;
    const angDamp = this.stage.isMoon ? 5.2 : 6.2;
    const gravPull = (g / STILT_LEN) * Math.sin(this.pivotAngle) * (Math.abs(this.pivotAngle) < 0.35 ? 0.18 : 0.62);
    const windTorque = this.currentWindForce * 0.0022;

    const angAccel = (wantLean - this.pivotAngle) * angSpring - this.pivotAngVel * angDamp + gravPull + windTorque;
    this.pivotAngVel = Math.max(-2.6, Math.min(2.6, this.pivotAngVel + angAccel * dt));
    this.pivotAngle += this.pivotAngVel * dt;

    // Update hip smoothly on circular arc above planted stilt tip
    const newHipX = planted.tipX + Math.sin(this.pivotAngle) * STILT_LEN;
    const newHipY = planted.tipY - Math.cos(this.pivotAngle) * STILT_LEN;
    this.hipVX = (newHipX - this.hipX) / dt;
    this.hipVY = (newHipY - this.hipY) / dt;
    this.hipX = newHipX;
    this.hipY = newHipY;

    // Torso gently counter-balances for lively stop-motion charm
    const targetTilt = Math.max(-0.42, Math.min(0.42, this.pivotAngle * 0.62 + this.pivotAngVel * 0.08));
    this.bodyTiltVel += ((targetTilt - this.bodyTilt) * 48 - this.bodyTiltVel * 9.5) * dt;
    this.bodyTilt += this.bodyTiltVel * dt;

    // Only collapse into ragdoll when truly tipped far over (~73 degrees)
    if (Math.abs(this.pivotAngle) > 1.28) {
      this.triggerWipeout('tip');
      return;
    }

    // Move free stilt cleanly toward target (or stamp straight down on release!)
    const prevTipX = free.tipX;
    const prevTipY = free.tipY;

    if (free.stamping) {
      free.tipX += (this.swingTargetX - free.tipX) * Math.min(1, dt * 16);
      free.tipY += (this.stage.isMoon ? 720 : 1080) * dt;
      // Keep leg attached to hip
      const maxY = this.hipY + Math.sqrt(Math.max(400, STILT_LEN * STILT_LEN - Math.pow(Math.min(STILT_LEN - 4, Math.abs(free.tipX - this.hipX)), 2)));
      if (free.tipY > maxY + 12) {
        free.tipY = maxY;
        free.stamping = false;
      }
    } else {
      const followRate = Math.min(1, dt * 17);
      free.tipX += (this.swingTargetX - free.tipX) * followRate;
      free.tipY += (this.swingTargetY - free.tipY) * followRate;
    }

    // Hard leg length constraint
    const fx = free.tipX - this.hipX;
    const fy = free.tipY - this.hipY;
    const fl = Math.hypot(fx, fy) || 1;
    if (fl > STILT_LEN) {
      free.tipX = this.hipX + (fx / fl) * STILT_LEN;
      free.tipY = this.hipY + (fy / fl) * STILT_LEN;
    }

    // Mushroom / lotus / lunar crystal geyser bounce
    for (const m of this.stage.mushrooms) {
      const d = Math.hypot(free.tipX - m.x, free.tipY - (m.y - 16));
      if (d < m.radius + 14 && (free.stamping || free.tipY >= prevTipY - 0.2)) {
        this.launchFromMushroom(m.x, m.y, m.bouncePower, m);
        return;
      }
    }

    // Zero-tunneling sweep check with forgiving ±10px ledge edge magnet!
    const descending = free.tipY >= prevTipY - 0.2 || free.stamping;
    if (this.plantCooldown <= 0 && descending) {
      const allowPlant = free.stamping || stickDownToPlant;
      if (allowPlant) {
        const yMin = Math.min(prevTipY, free.tipY) - 10;
        const yMax = Math.max(prevTipY, free.tipY) + 12;
        const hit = this.sampleSurfaceAt(free.tipX, yMin, yMax, 10);
        if (hit.hit) {
          this.plantStiltAt(this.activeFreeIdx, hit);
          this.isDraggingStep = false;
          this.activeStickSide = null;
        }
      }
    }
  }

  private launchFromMushroom(
    mx: number,
    my: number,
    power: number,
    m: { compress: number; compressVel: number; variant?: string }
  ): void {
    m.compress = 0.58;
    m.compressVel = -4.2;
    this.airborne = true;
    this.bothPlanted = false;
    this.airGrace = 0.14;
    this.stilts[0].planted = false;
    this.stilts[0].attach = null;
    this.stilts[0].stamping = false;
    this.stilts[1].planted = false;
    this.stilts[1].attach = null;
    this.stilts[1].stamping = false;

    const isGeyser = m.variant === 'geyser';
    this.hipVY = -power;
    this.hipVX = Math.max(isGeyser ? 225 : 195, Math.min(360, this.hipVX + (isGeyser ? 165 : 150)));
    this.squash = 1.26;
    this.squashVel = -1.2;
    this.shakeMag = isGeyser ? 8.5 : 6.5;
    this.audio.playMushroomBounce(isGeyser);

    if (isGeyser) {
      this.spawnBurst(mx, my - 12, 22, '#6CEEF0', 'star', 220, 100);
      this.spawnBurst(mx, my - 18, 12, '#FFFFFF', 'ring', 40, 0);
    } else if (m.variant === 'lotus') {
      this.spawnBurst(mx, my - 12, 16, '#F28FB0', 'leaf', 190);
      this.spawnBurst(mx, my - 16, 10, '#FAF0DA', 'circle', 220);
    } else {
      this.spawnBurst(mx, my - 12, 16, '#F7E7C6', 'circle', 190);
      this.spawnBurst(mx, my - 16, 10, '#C44732', 'circle', 240);
    }
  }

  private updateAirborne(dt: number): void {
    const g = this.currentGravity();
    this.hipVY += g * dt;
    this.hipVX += this.currentWindForce * 0.45 * dt;

    const stickSteer =
      (this.leftStick.active ? this.leftStick.x : 0) +
      (this.rightStick.active ? this.rightStick.x : 0);
    const keySteer =
      (this.keysHeld.has('ArrowRight') || this.keysHeld.has('KeyD') ? 1 : 0) -
      (this.keysHeld.has('ArrowLeft') || this.keysHeld.has('KeyA') ? 1 : 0);
    const dragSteer = this.pointerDown ? Math.max(-1, Math.min(1, this.dragOffsetX / 60)) : 0;
    const steer = Math.max(-1, Math.min(1, stickSteer + keySteer + dragSteer));
    this.hipVX += steer * (this.stage.isMoon ? 260 : 320) * dt;

    this.hipX += this.hipVX * dt;
    this.hipY += this.hipVY * dt;
    this.bodyTilt = Math.max(-0.42, Math.min(0.42, this.hipVX * 0.001));

    const spread = Math.max(-24, Math.min(24, this.hipVX * 0.07));
    const targets = [
      { x: this.hipX - 22 + spread, y: this.hipY + STILT_LEN - 6 },
      { x: this.hipX + 22 + spread, y: this.hipY + STILT_LEN - 6 },
    ];

    for (let i = 0; i < 2; i++) {
      const s = this.stilts[i];
      const prevY = s.tipY;
      s.tipX += (targets[i].x - s.tipX) * Math.min(1, dt * 11);
      s.tipY += (targets[i].y - s.tipY) * Math.min(1, dt * 11);

      if (this.airGrace <= 0 && this.hipVY > 0) {
        for (const m of this.stage.mushrooms) {
          if (Math.hypot(s.tipX - m.x, s.tipY - (m.y - 14)) < m.radius + 14) {
            this.launchFromMushroom(m.x, m.y, m.bouncePower, m);
            return;
          }
        }

        const hit = this.sampleSurfaceAt(s.tipX, prevY - 14, s.tipY + 14, 10);
        if (hit.hit) {
          this.airborne = false;
          this.plantStiltAt(i as 0 | 1, hit);
          const other = this.stilts[this.activeFreeIdx];
          const ohit = this.sampleSurfaceAt(other.tipX, hit.y - 60, hit.y + 60, 10);
          if (ohit.hit) {
            other.planted = true;
            other.tipX = ohit.x;
            other.tipY = ohit.y;
            other.lastSurface = ohit.surface;
            other.attach = {
              type: ohit.log ? 'log' : 'platform',
              platformId: ohit.platform?.id,
              logId: ohit.log?.id,
              localOffset: ohit.localOffset,
              lastWorldX: ohit.x,
              lastWorldY: ohit.y,
            };
            this.bothPlanted = true;
          } else {
            this.bothPlanted = false;
          }
          this.hipVY = 0;
          return;
        }
      }
    }
  }

  private sampleSurfaceAt(x: number, yMin: number, yMax: number, edgePad = 4): SurfaceHit {
    let best: SurfaceHit = { hit: false, x, y: 0, nx: 0, ny: -1, surface: 'grass', localOffset: 0 };
    let bestY = Infinity;

    for (const p of this.stage.platforms) {
      if (p.fallen) continue;

      if (p.kind === 'seesaw') {
        const cx = p.x + p.w * 0.5;
        const cy = p.y + p.h * 0.5;
        const ang = p.angle ?? 0;
        const dx = x - cx;
        if (Math.abs(dx) <= p.w * 0.5 * Math.cos(ang) + edgePad) {
          const topY = cy + dx * Math.tan(ang) - (p.h * 0.5) / Math.max(0.5, Math.cos(ang));
          if (topY >= yMin && topY <= yMax && topY < bestY) {
            const localX = dx / Math.max(0.5, Math.cos(ang));
            bestY = topY;
            best = {
              hit: true,
              x,
              y: topY,
              nx: Math.sin(ang),
              ny: -Math.cos(ang),
              surface: 'seesaw',
              platform: p,
              localOffset: Math.max(-p.w * 0.48, Math.min(p.w * 0.48, localX)),
            };
          }
        }
        continue;
      }

      if (x >= p.x - edgePad && x <= p.x + p.w + edgePad) {
        const clampedX = Math.max(p.x + 2, Math.min(p.x + p.w - 2, x));
        const t = (clampedX - p.x) / p.w;
        const topY = p.y + (p.slopeY ?? 0) * t;
        if (topY >= yMin && topY <= yMax && topY < bestY) {
          bestY = topY;
          const slopeAngle = Math.atan2(p.slopeY ?? 0, p.w);
          best = {
            hit: true,
            x: clampedX,
            y: topY,
            nx: Math.sin(slopeAngle),
            ny: -Math.cos(slopeAngle),
            surface: p.kind,
            platform: p,
            localOffset: clampedX - (p.x + p.w * 0.5),
          };
        }
      }
    }

    for (const l of this.stage.logs) {
      const dx = x - l.x;
      if (Math.abs(dx) <= l.radius * 0.96 + edgePad * 0.5) {
        const cdx = Math.max(-l.radius * 0.9, Math.min(l.radius * 0.9, dx));
        const dy = Math.sqrt(Math.max(0, l.radius * l.radius - cdx * cdx));
        const topY = l.y - dy;
        if (topY >= yMin && topY <= yMax && topY < bestY) {
          bestY = topY;
          const worldAngle = Math.atan2(-dy, cdx);
          best = {
            hit: true,
            x: l.x + cdx,
            y: topY,
            nx: cdx / l.radius,
            ny: -dy / l.radius,
            surface: 'log',
            log: l,
            localOffset: worldAngle - l.angle,
          };
        }
      }
    }

    return best;
  }

  private checkInteractions(): void {
    const headX = this.hipX + Math.sin(this.bodyTilt) * 44;
    const headY = this.hipY - Math.cos(this.bodyTilt) * 44;

    for (const ac of this.stage.acorns) {
      if (ac.collected) continue;
      if (Math.hypot(this.hipX - ac.x, this.hipY - 22 - ac.y) < 46 || Math.hypot(headX - ac.x, headY - ac.y) < 40) {
        ac.collected = true;
        this.collectedAcorns++;
        this.audio.playAcorn();
        const col = ac.variant === 'star' ? '#7FF2F5' : ac.variant === 'mango' ? '#F5A623' : '#F4C14E';
        this.spawnBurst(ac.x, ac.y, 12, col, ac.variant === 'star' ? 'star' : 'spark', 180);
        this.spawnFloatText(ac.x, ac.y - 10, '+1', col);
      }
    }

    for (const cp of this.stage.checkpoints) {
      if (!cp.lit && this.hipX >= cp.x - 45) {
        cp.lit = true;
        this.checkpointX = cp.x;
        this.checkpointY = cp.y;
        this.hasCheckpoint = true;
        this.audio.playCheckpoint();
        this.spawnBurst(cp.x, cp.y - 86, 20, this.stage.isMoon ? '#76F0F5' : '#FFCC66', 'spark', 160);
        this.showToast(cp.label ? `Checkpoint · ${cp.label}` : 'Checkpoint reached');
      }
    }

    for (const pend of this.stage.pendulums) {
      const dTorso = Math.hypot(this.hipX - pend.bobX, this.hipY - 20 - pend.bobY);
      const dHead = Math.hypot(headX - pend.bobX, headY - pend.bobY);
      if (dTorso < pend.bobRadius + 18 || dHead < pend.bobRadius + 16) {
        this.triggerWipeout('bonk', {
          vx: Math.cos(pend.angle) * pend.maxAngle * pend.speed * 260,
          vy: -160,
        });
        return;
      }
    }

    for (const ani of this.stage.animals) {
      if (ani.kind === 'croc' && ani.hazard) {
        if (Math.hypot(this.hipX - ani.x, this.hipY - (ani.y - 10)) < 54) {
          this.triggerWipeout('croc');
          return;
        }
      }
    }

    const torsoGround = this.sampleSurfaceAt(this.hipX, this.hipY - 10, this.hipY + 12, 0);
    if (torsoGround.hit && this.hipY > torsoGround.y - 16) {
      this.triggerWipeout('tip');
      return;
    }

    for (const w of this.stage.waters) {
      if (this.hipX >= w.x && this.hipX <= w.x + w.w && this.hipY > w.y - 4) {
        this.triggerWipeout('water');
        return;
      }
    }

    if (this.hipY > this.stage.killY) {
      this.triggerWipeout('fall');
      return;
    }

    if (!this.stage.endless && this.hipX >= this.stage.finishX - 24) {
      this.phase = 'clear';
      this.saveBestScore();
      this.audio.playVictory();
      this.spawnBurst(this.stage.finishX, this.stage.finishY - 120, 34, this.stage.isMoon ? '#7FF2F5' : '#F4C14E', 'star', 280);
      this.spawnBurst(this.stage.finishX, this.stage.finishY - 120, 18, this.stage.palette.accent, 'leaf', 220);
      this.emitHud();
    }
  }

  private triggerWipeout(
    reason: NonNullable<HudSnapshot['wipeoutReason']>,
    knockImpulse?: { vx: number; vy: number }
  ): void {
    if (this.phase === 'wipeout') return;
    this.phase = 'wipeout';
    this.wipeoutReason = reason;
    this.wipeoutTimer = 0;
    this.hitstopTimer = reason === 'bonk' || reason === 'croc' ? 0.055 : 0.04;
    this.shakeMag = reason === 'bonk' ? 14 : 9;
    this.audio.playWipeout(reason);
    this.buildRagdoll(knockImpulse);
    this.clearInputs();

    if (reason === 'water' || reason === 'croc') {
      this.spawnBurst(this.hipX, this.hipY, 24, '#E8F7FA', 'droplet', 260);
      this.spawnBurst(this.hipX, this.hipY, 10, '#6FB6C2', 'ring', 60);
    } else if (this.stage.isMoon) {
      this.spawnBurst(this.hipX, this.hipY, 20, '#CBE0EB', 'circle', 160, 110);
      this.spawnBurst(this.hipX, this.hipY, 12, '#7FF2F5', 'star', 190, 80);
    } else {
      this.spawnBurst(this.hipX, this.hipY, 16, '#E6DEC8', 'rect', 220);
      this.spawnBurst(this.hipX, this.hipY, 8, getSkin(this.skinId).scarf, 'leaf', 170);
    }
    this.emitHud();
  }

  private buildRagdoll(impulse?: { vx: number; vy: number }): void {
    this.ragdollActive = true;
    this.ragdollWaterSplashed = this.wipeoutReason === 'water' || this.wipeoutReason === 'croc';
    const ivx = (this.hipVX * 0.5 + (impulse?.vx ?? 0)) * FIXED_DT;
    const ivy = (this.hipVY * 0.5 + (impulse?.vy ?? -85)) * FIXED_DT;
    const spin = (Math.random() > 0.5 ? 1 : -1) * 2.2;

    const makeNode = (x: number, y: number, r: number, mass: number, extraVX = 0, extraVY = 0): RagdollNode => ({
      x,
      y,
      oldX: x - ivx - extraVX * FIXED_DT,
      oldY: y - ivy - extraVY * FIXED_DT,
      radius: r,
      mass,
    });

    const sx = Math.sin(this.bodyTilt);
    const cx = Math.cos(this.bodyTilt);
    const hipN = makeNode(this.hipX, this.hipY, 12, 1.4);
    const chestN = makeNode(this.hipX + sx * 24, this.hipY - cx * 24, 15, 1.6, spin * 35, -35);
    const headN = makeNode(this.hipX + sx * 50, this.hipY - cx * 50, 14, 0.9, spin * 65, -55);
    const tailN = makeNode(this.hipX - sx * 16 - 14, this.hipY + cx * 10, 5, 0.3, -spin * 40, -15);
    const st0Top = makeNode(this.stilts[0].topX, this.stilts[0].topY, 5, 0.6, -70, -80);
    const st0Tip = makeNode(this.stilts[0].tipX, this.stilts[0].tipY, 5, 0.6, -30, 0);
    const st1Top = makeNode(this.stilts[1].topX, this.stilts[1].topY, 5, 0.6, 85, -90);
    const st1Tip = makeNode(this.stilts[1].tipX, this.stilts[1].tipY, 5, 0.6, 40, 0);

    this.ragdollNodes = [hipN, chestN, headN, tailN, st0Top, st0Tip, st1Top, st1Tip];
    this.ragdollSticks = [
      { a: 0, b: 1, len: 24, stiff: 1 },
      { a: 1, b: 2, len: 26, stiff: 1 },
      { a: 0, b: 2, len: 49, stiff: 0.7 },
      { a: 0, b: 3, len: 20, stiff: 0.8 },
      { a: 4, b: 5, len: STILT_LEN, stiff: 1 },
      { a: 6, b: 7, len: STILT_LEN, stiff: 1 },
    ];
  }

  private updateRagdoll(dt: number): void {
    if (!this.ragdollActive) return;
    const g = this.currentGravity();

    for (const n of this.ragdollNodes) {
      let vx = (n.x - n.oldX) * 0.992;
      let vy = (n.y - n.oldY) * 0.992;
      n.oldX = n.x;
      n.oldY = n.y;

      let inWater = false;
      for (const w of this.stage.waters) {
        if (n.x >= w.x && n.x <= w.x + w.w && n.y > w.y) {
          inWater = true;
          break;
        }
      }
      if (inWater) {
        vx *= 0.9;
        vy *= 0.88;
        vy += 180 * dt * dt;
        if (!this.ragdollWaterSplashed && n === this.ragdollNodes[1]) {
          this.ragdollWaterSplashed = true;
          this.audio.playSoftSplash(0.9);
          this.spawnBurst(n.x, n.y, 18, '#E4F5F8', 'droplet', 210);
        }
      } else {
        vy += g * dt * dt;
      }
      n.x += vx;
      n.y += vy;
    }

    for (let iter = 0; iter < 5; iter++) {
      for (const st of this.ragdollSticks) {
        const a = this.ragdollNodes[st.a];
        const b = this.ragdollNodes[st.b];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 0.001;
        const diff = ((st.len - dist) / dist) * st.stiff;
        const invSum = 1 / (a.mass + b.mass);
        a.x -= dx * diff * (b.mass * invSum);
        a.y -= dy * diff * (b.mass * invSum);
        b.x += dx * diff * (a.mass * invSum);
        b.y += dy * diff * (a.mass * invSum);
      }

      for (const n of this.ragdollNodes) {
        const hit = this.sampleSurfaceAt(n.x, n.y - 26, n.y + n.radius + 14, 0);
        if (hit.hit && n.y + n.radius > hit.y) {
          const vy = (n.y - n.oldY) / dt;
          const vx = (n.x - n.oldX) / dt;
          n.y = hit.y - n.radius;
          n.oldY = n.y + vy * dt * 0.32;
          n.oldX = n.x - vx * dt * 0.72;
          if (iter === 0 && Math.abs(vy) > 130) this.audio.playTumbleThud(Math.abs(vy));
        }
      }
    }

    this.hipX = this.ragdollNodes[0].x;
    this.hipY = Math.min(this.stage.killY - 40, this.ragdollNodes[0].y);
  }

  private updateScarf(dt: number, windX: number): void {
    if (this.scarf.length === 0) return;

    let anchorX: number;
    let anchorY: number;
    if (this.ragdollActive && this.ragdollNodes.length >= 2) {
      anchorX = (this.ragdollNodes[1].x + this.ragdollNodes[2].x) * 0.5;
      anchorY = (this.ragdollNodes[1].y + this.ragdollNodes[2].y) * 0.5;
    } else {
      anchorX = this.hipX + Math.sin(this.bodyTilt) * 34 - this.facing * 6;
      anchorY = this.hipY - Math.cos(this.bodyTilt) * 34;
    }

    this.scarf[0].x = anchorX;
    this.scarf[0].y = anchorY;
    const scarfGrav = this.stage.isMoon ? 70 : 240;
    for (let i = 1; i < this.scarf.length; i++) {
      const n = this.scarf[i];
      const vx = (n.x - n.ox) * 0.92;
      const vy = (n.y - n.oy) * 0.92;
      n.ox = n.x;
      n.oy = n.y;
      n.x += vx + (-windX * 0.9 - Math.sin(this.worldTime * 7 + i * 0.7) * 32) * dt * dt * 20;
      n.y += vy + (scarfGrav + Math.cos(this.worldTime * 9 + i) * 38) * dt * dt;
    }

    const segLen = 7.5;
    for (let iter = 0; iter < 4; iter++) {
      this.scarf[0].x = anchorX;
      this.scarf[0].y = anchorY;
      for (let i = 1; i < this.scarf.length; i++) {
        const a = this.scarf[i - 1];
        const b = this.scarf[i];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 0.001;
        const diff = (dist - segLen) / dist;
        if (i === 1) {
          b.x -= dx * diff;
          b.y -= dy * diff;
        } else {
          a.x += dx * diff * 0.25;
          a.y += dy * diff * 0.25;
          b.x -= dx * diff * 0.75;
          b.y -= dy * diff * 0.75;
        }
      }
    }
  }

  private updateCamera(dt: number, gentleTitle: boolean): void {
    const viewWorldW = this.viewW / this.camZoom;
    const viewWorldH = this.viewH / this.camZoom;
    const lookAhead = gentleTitle ? viewWorldW * 0.24 : viewWorldW * 0.34 + Math.max(-36, Math.min(84, this.hipVX * 0.14));
    const targetX = this.hipX - lookAhead;
    const targetY = this.hipY - viewWorldH * (gentleTitle ? 0.52 : 0.45);
    const smooth = gentleTitle ? 2.6 : 5.4;
    this.camX += (targetX - this.camX) * Math.min(1, dt * smooth);
    this.camY += (targetY - this.camY) * Math.min(1, dt * (smooth * 0.78));
  }

  private showToast(text: string): void {
    this.toastText = text;
    this.toastKey++;
    this.toastTimer = 2.4;
  }

  private spawnParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    maxLife: number,
    color: string,
    gravity: number,
    shape: Particle['shape']
  ): void {
    for (const p of this.particles) {
      if (!p.active) {
        p.active = true;
        p.x = x;
        p.y = y;
        p.vx = vx;
        p.vy = vy;
        p.size = size;
        p.life = maxLife;
        p.maxLife = maxLife;
        p.color = color;
        p.alpha = 1;
        p.gravity = gravity;
        p.rot = Math.random() * Math.PI * 2;
        p.vrot = (Math.random() - 0.5) * 8;
        p.shape = shape;
        return;
      }
    }
  }

  private spawnBurst(
    x: number,
    y: number,
    count: number,
    color: string,
    shape: Particle['shape'],
    speed: number,
    customGrav?: number
  ): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.35 + Math.random() * 0.75);
      this.spawnParticle(
        x,
        y,
        Math.cos(ang) * spd,
        Math.sin(ang) * spd - speed * 0.45,
        shape === 'ring' ? 14 : 2.8 + Math.random() * 4.4,
        shape === 'ring' ? 0.55 : 0.35 + Math.random() * 0.45,
        color,
        customGrav !== undefined ? customGrav : shape === 'leaf' ? 160 : shape === 'ring' ? 0 : 480,
        shape
      );
    }
  }

  private spawnFloatText(x: number, y: number, text: string, color: string): void {
    for (const ft of this.floatTexts) {
      if (!ft.active) {
        ft.active = true;
        ft.x = x;
        ft.y = y;
        ft.vy = -52;
        ft.text = text;
        ft.color = color;
        ft.life = 0.75;
        ft.maxLife = 0.75;
        return;
      }
    }
  }

  private clearParticles(): void {
    for (const p of this.particles) p.active = false;
    for (const ft of this.floatTexts) ft.active = false;
  }

  private updateParticles(dt: number): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
      if (p.shape === 'ring') p.size += dt * 75;
      p.alpha = Math.max(0, p.life / p.maxLife);
    }
  }

  private updateFloatTexts(dt: number): void {
    for (const ft of this.floatTexts) {
      if (!ft.active) continue;
      ft.life -= dt;
      if (ft.life <= 0) {
        ft.active = false;
        continue;
      }
      ft.y += ft.vy * dt;
      ft.vy *= 0.94;
    }
  }

  private emitHud(): void {
    const progress = this.stage.endless
      ? 0
      : Math.max(0, Math.min(1, (this.hipX - this.stage.startX) / (this.stage.finishX - this.stage.startX)));

    this.onHud({
      phase: this.phase,
      stageIndex: this.stageIndex,
      stageName: this.stage.name,
      stageSubtitle: this.stage.subtitle,
      isEndless: !!this.stage.endless,
      isMoon: !!this.stage.isMoon,
      isJungle: !!this.stage.isJungle,
      distance: this.maxDistance,
      bestDistance: this.bestScores[this.stageIndex] ?? 0,
      acorns: this.collectedAcorns,
      totalAcorns: this.totalAcorns,
      progress,
      checkpointReached: this.hasCheckpoint,
      hasCheckpoint: this.hasCheckpoint,
      muted: this.audio.isMuted(),
      stepCount: this.stepCount,
      wipeoutReason: this.wipeoutReason,
      toastText: this.toastText,
      toastKey: this.toastKey,
      skinId: this.skinId,
      musicTrack: this.musicTrack,
      controlMode: this.controlMode,
      moonUnlocked: this.moonUnlocked,
      leftStickActive: this.leftStick.active,
      rightStickActive: this.rightStick.active,
    });
  }

  // ---- RENDERING ----

  private render(): void {
    const ctx = this.ctx;
    const w = this.viewW;
    const h = this.viewH;
    const pal = this.stage.palette;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, pal.skyTop);
    sky.addColorStop(0.55, pal.skyMid);
    sky.addColorStop(1, pal.skyHorizon);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    const key = this.stage.backdropKey ?? 'meadow';
    const bd = this.backdrops[key];
    if (bd && bd.loaded) {
      const iw = bd.img.width;
      const ih = bd.img.height;
      const inset = key === 'moon' ? 0.08 : 0.05;
      const sx = iw * inset;
      const sy = ih * inset;
      const sw = iw * (1 - inset * 2);
      const sh = ih * (1 - inset * 2);
      const coverScale = Math.max(w / sw, h / sh);
      const dw = sw * coverScale;
      const dh = sh * coverScale;
      const driftX = -((this.camX * 0.014) % Math.max(1, dw - w + 40));
      ctx.save();
      ctx.globalAlpha = key === 'moon' ? 0.92 : key === 'jungle' ? 0.62 : this.stageIndex === 0 ? 0.56 : 0.34;
      ctx.drawImage(bd.img, sx, sy, sw, sh, (w - dw) * 0.5 + driftX * 0.08, (h - dh) * 0.5, dw, dh);
      ctx.restore();
    }

    if (this.stage.isMoon) {
      ctx.save();
      for (const s of this.stars) {
        ctx.globalAlpha = 0.3 + 0.65 * Math.abs(Math.sin(this.worldTime * s.speed + s.phase));
        ctx.fillStyle = '#F2FCFF';
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else {
      ctx.save();
      ctx.fillStyle = pal.sunRay;
      for (let i = 0; i < 4; i++) {
        const rx = w * (0.14 + i * 0.26) + Math.sin(this.worldTime * 0.15 + i) * 28;
        ctx.beginPath();
        ctx.moveTo(rx - 30, 0);
        ctx.lineTo(rx + 95, 0);
        ctx.lineTo(rx - 140, h);
        ctx.lineTo(rx - 250, h);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    this.drawParallaxMountains(ctx, w, h, this.camX * 0.05, h * 0.66, this.stage.isMoon ? 76 : 92, pal.ridgeFar, this.stage.isMoon ? 0.45 : 0.68);
    this.drawParallaxMist(ctx, w, h * 0.72, pal.mist);
    if (!this.stage.isMoon) {
      this.drawParallaxTrees(ctx, w, h, this.camX * 0.13, h * 0.75, pal.ridgeMid, 0.85, !!this.stage.isJungle);
      this.drawParallaxBirches(ctx, w, h, this.camX * 0.24, pal.trunk, pal.ridgeNear, !!this.stage.isJungle);
    }

    ctx.fillStyle = this.stage.isMoon ? '#9EF7F9' : this.stage.isJungle ? '#F8E378' : '#FFF5DB';
    for (const m of this.bgMotes) {
      ctx.globalAlpha = m.alpha * (0.55 + 0.45 * Math.sin(this.worldTime * 2.2 + m.phase));
      ctx.beginPath();
      ctx.arc(m.x * w, m.y * h, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    const shakeX = this.shakeMag > 0 ? (Math.random() - 0.5) * this.shakeMag * 2 : 0;
    const shakeY = this.shakeMag > 0 ? (Math.random() - 0.5) * this.shakeMag * 2 : 0;

    ctx.save();
    ctx.scale(this.camZoom, this.camZoom);
    ctx.translate(-this.camX + shakeX, -this.camY + shakeY);

    const viewMinX = this.camX - 220;
    const viewMaxX = this.camX + w / this.camZoom + 220;

    for (const wt of this.stage.waters) {
      if (wt.x + wt.w < viewMinX || wt.x > viewMaxX) continue;
      this.drawWater(ctx, wt, pal);
    }

    if (Math.abs(this.currentWindForce) > 25) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 248, 232, 0.45)';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      for (const s of this.windStreaks) {
        ctx.globalAlpha = s.alpha * Math.min(1, Math.abs(this.currentWindForce) / 90);
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.quadraticCurveTo(s.x + s.len * 0.5, s.y - 6, s.x + s.len, s.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    for (const p of this.stage.platforms) {
      if (p.x + p.w < viewMinX || p.x > viewMaxX) continue;
      this.drawPlatform(ctx, p, pal);
    }

    if (!this.ragdollActive) this.drawPlayerShadows(ctx);

    for (const l of this.stage.logs) {
      if (l.x + l.radius < viewMinX || l.x - l.radius > viewMaxX) continue;
      this.drawRollingLog(ctx, l);
    }
    for (const m of this.stage.mushrooms) {
      if (m.x + m.radius < viewMinX || m.x - m.radius > viewMaxX) continue;
      this.drawMushroom(ctx, m);
    }
    for (const cp of this.stage.checkpoints) {
      if (cp.x < viewMinX - 80 || cp.x > viewMaxX + 80) continue;
      this.drawCheckpoint(ctx, cp);
    }
    if (!this.stage.endless) {
      this.drawFinishArch(ctx, this.stage.finishX, this.stage.finishY, pal);
    }
    for (const ani of this.stage.animals) {
      if (ani.x < viewMinX - 100 || ani.x > viewMaxX + 100) continue;
      this.drawAnimal(ctx, ani);
    }
    for (const pend of this.stage.pendulums) {
      if (pend.pivotX < viewMinX - 280 || pend.pivotX > viewMaxX + 280) continue;
      this.drawPendulum(ctx, pend);
    }
    for (const ac of this.stage.acorns) {
      if (ac.collected || ac.x < viewMinX || ac.x > viewMaxX) continue;
      this.drawAcorn(ctx, ac);
    }
    if (this.phase === 'playing' && this.isDraggingStep && !this.airborne) {
      this.drawAimGuide(ctx);
    }
    if (this.ragdollActive) this.drawRagdoll(ctx);
    else this.drawPlayer(ctx);

    this.drawParticles(ctx);
    this.drawFloatTexts(ctx);
    ctx.restore();

    const vig = ctx.createLinearGradient(0, h * 0.84, 0, h);
    vig.addColorStop(0, 'rgba(12, 20, 22, 0)');
    vig.addColorStop(1, 'rgba(12, 20, 22, 0.28)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, h * 0.84, w, h * 0.16);
    ctx.restore();
  }

  private drawPlayerShadows(ctx: CanvasRenderingContext2D): void {
    const bodyHit = this.sampleSurfaceAt(this.hipX, this.hipY, this.hipY + 260, 0);
    if (bodyHit.hit) {
      const dist = bodyHit.y - this.hipY;
      const alpha = Math.max(0.06, Math.min(0.28, 0.32 - dist / 900));
      const rx = Math.max(14, 34 - dist * 0.06);
      ctx.save();
      ctx.fillStyle = `rgba(12, 20, 18, ${alpha})`;
      ctx.beginPath();
      ctx.ellipse(this.hipX, bodyHit.y + 1, rx, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawParallaxMountains(ctx: CanvasRenderingContext2D, w: number, h: number, scroll: number, baseY: number, amp: number, color: string, alpha: number): void {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w + 48; x += 48) {
      const wx = x + scroll;
      const y = baseY - Math.sin(wx * 0.0028) * amp * 0.65 - Math.sin(wx * 0.0072 + 1.3) * amp * 0.35 - Math.cos(wx * 0.0014) * amp * 0.25;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawParallaxMist(ctx: CanvasRenderingContext2D, w: number, y: number, color: string): void {
    const g = ctx.createLinearGradient(0, y - 90, 0, y + 120);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, color);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, y - 90, w, 210);
  }

  private drawParallaxTrees(ctx: CanvasRenderingContext2D, w: number, h: number, scroll: number, baseY: number, color: string, alpha: number, jungle: boolean): void {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, h);
    const spacing = jungle ? 54 : 42;
    const offset = -(scroll % spacing);
    const startIdx = Math.floor(scroll / spacing);
    const count = Math.ceil(w / spacing) + 3;
    for (let i = 0; i < count; i++) {
      const idx = startIdx + i;
      const x = offset + i * spacing;
      const seed = Math.abs(Math.sin(idx * 127.1) * 43758.5) % 1;
      const treeH = 38 + seed * (jungle ? 95 : 76);
      const ridgeY = baseY + Math.sin(idx * 0.14) * 28;
      if (jungle) {
        ctx.quadraticCurveTo(x + spacing * 0.2, ridgeY - treeH, x + spacing * 0.5, ridgeY - treeH * 0.9);
        ctx.quadraticCurveTo(x + spacing * 0.8, ridgeY - treeH * 0.7, x + spacing, ridgeY);
      } else {
        ctx.lineTo(x, ridgeY);
        ctx.lineTo(x + spacing * 0.5, ridgeY - treeH);
        ctx.lineTo(x + spacing, ridgeY);
      }
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawParallaxBirches(ctx: CanvasRenderingContext2D, w: number, h: number, scroll: number, trunkColor: string, foliageColor: string, jungle: boolean): void {
    ctx.save();
    const spacing = jungle ? 340 : 290;
    const offset = -(scroll % spacing);
    const startIdx = Math.floor(scroll / spacing);
    const count = Math.ceil(w / spacing) + 2;
    for (let i = 0; i < count; i++) {
      const idx = startIdx + i;
      const seed = Math.abs(Math.sin(idx * 71.3) * 19231.7) % 1;
      if (seed < 0.25) continue;
      const x = offset + i * spacing + seed * 90;
      const trunkW = jungle ? 16 + seed * 14 : 10 + seed * 8;
      ctx.globalAlpha = jungle ? 0.24 : 0.18;
      ctx.fillStyle = trunkColor;
      ctx.fillRect(x, 0, trunkW, h);
      if (jungle) {
        ctx.strokeStyle = foliageColor;
        ctx.lineWidth = 2.5;
        const sway = Math.sin(this.worldTime * 1.4 + idx) * 12;
        ctx.beginPath();
        ctx.moveTo(x + trunkW + 18, 0);
        ctx.quadraticCurveTo(x + trunkW + 18 + sway, h * 0.22, x + trunkW + 8 + sway * 1.5, h * 0.44);
        ctx.stroke();
      } else {
        ctx.fillStyle = foliageColor;
        for (let by = 40; by < h; by += 54 + seed * 20) {
          const dashSeed = Math.abs(Math.sin((idx + by) * 13.7)) % 1;
          ctx.fillRect(x + (dashSeed > 0.5 ? 1 : trunkW * 0.3), by, trunkW * 0.58, 3);
        }
      }
    }
    ctx.restore();
  }

  private drawPlatform(ctx: CanvasRenderingContext2D, p: Platform, pal: StageData['palette']): void {
    ctx.save();
    if (p.kind === 'seesaw') {
      const cx = p.x + p.w * 0.5;
      const cy = p.y + p.h * 0.5;
      ctx.fillStyle = this.stage.isMoon ? '#3D4F61' : '#5B402A';
      ctx.beginPath();
      ctx.moveTo(cx, cy + 2);
      ctx.lineTo(cx - 26, cy + 56);
      ctx.lineTo(cx + 26, cy + 56);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = this.stage.isMoon ? '#1D2936' : '#3B281A';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.translate(cx, cy);
      ctx.rotate(p.angle ?? 0);
      ctx.fillStyle = this.stage.isMoon ? '#8DA3B3' : '#A87C4F';
      ctx.beginPath();
      ctx.roundRect(-p.w * 0.5, -p.h * 0.5, p.w, p.h, 5);
      ctx.fill();
      ctx.fillStyle = this.stage.isMoon ? '#C5DAE6' : '#C99E6B';
      ctx.fillRect(-p.w * 0.5 + 4, -p.h * 0.5 + 2, p.w - 8, 5);
      ctx.strokeStyle = this.stage.isMoon ? '#243647' : '#4A311D';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = this.stage.isMoon ? '#57D6CE' : '#E0B253';
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#2B2B2B';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
      return;
    }
    if (p.kind === 'raft') {
      const logCount = Math.max(4, Math.floor(p.w / 24));
      const logW = p.w / logCount;
      for (let i = 0; i < logCount; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#91633B' : '#7D5330';
        ctx.beginPath();
        ctx.roundRect(p.x + i * logW + 1, p.y, logW - 2, p.h, 7);
        ctx.fill();
        ctx.fillStyle = 'rgba(240, 210, 165, 0.25)';
        ctx.fillRect(p.x + i * logW + 4, p.y + 3, logW - 8, 5);
      }
      ctx.fillStyle = '#D9BE8F';
      ctx.fillRect(p.x + 12, p.y + 5, p.w - 24, 5);
      ctx.fillRect(p.x + 12, p.y + p.h - 9, p.w - 24, 4);
      ctx.restore();
      return;
    }
    if (p.kind === 'bamboo') {
      const segs = Math.max(3, Math.floor(p.w / 46));
      const segW = p.w / segs;
      for (let i = 0; i < segs; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#8EB05A' : '#7D9E4C';
        ctx.beginPath();
        ctx.roundRect(p.x + i * segW + 1, p.y, segW - 2, p.h, 5);
        ctx.fill();
        ctx.fillStyle = 'rgba(235, 250, 195, 0.35)';
        ctx.fillRect(p.x + i * segW + 4, p.y + 3, segW - 8, 5);
      }
      ctx.strokeStyle = '#334D22';
      ctx.lineWidth = 2;
      ctx.strokeRect(p.x, p.y, p.w, p.h);
      ctx.restore();
      return;
    }
    if (p.kind === 'moon_float') {
      const glow = ctx.createRadialGradient(p.x + p.w * 0.5, p.y + p.h + 10, 4, p.x + p.w * 0.5, p.y + p.h + 10, p.w * 0.55);
      glow.addColorStop(0, 'rgba(87, 214, 206, 0.42)');
      glow.addColorStop(1, 'rgba(87, 214, 206, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.ellipse(p.x + p.w * 0.5, p.y + p.h + 12, p.w * 0.55, 26, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#576C7D';
      ctx.beginPath();
      ctx.roundRect(p.x, p.y, p.w, p.h, 8);
      ctx.fill();
      ctx.fillStyle = '#C9DFE9';
      ctx.fillRect(p.x + 6, p.y + 2, p.w - 12, 6);
      ctx.strokeStyle = '#57D6CE';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
      return;
    }
    if (p.kind === 'crumble') {
      const shake = p.triggered && !p.fallen ? (Math.random() - 0.5) * 4.5 : 0;
      const gx = p.x + shake;
      ctx.fillStyle = p.triggered ? '#9C6D4B' : '#C7B89A';
      ctx.beginPath();
      ctx.roundRect(gx, p.y, p.w, p.h, 5);
      ctx.fill();
      ctx.strokeStyle = '#4B3A29';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
      return;
    }
    if (p.kind === 'wood' || p.kind === 'moving') {
      if (p.kind === 'moving') {
        ctx.save();
        ctx.strokeStyle = 'rgba(42, 34, 26, 0.25)';
        ctx.setLineDash([6, 6]);
        ctx.lineWidth = 3;
        ctx.beginPath();
        if (p.moveAmpY) {
          ctx.moveTo(p.baseX + p.w * 0.5, p.baseY - p.moveAmpY);
          ctx.lineTo(p.baseX + p.w * 0.5, p.baseY + p.moveAmpY);
        } else if (p.moveAmpX) {
          ctx.moveTo(p.baseX - p.moveAmpX + p.w * 0.5, p.baseY + p.h * 0.5);
          ctx.lineTo(p.baseX + p.moveAmpX + p.w * 0.5, p.baseY + p.h * 0.5);
        }
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = p.kind === 'moving' ? '#8E613E' : '#B6895B';
      ctx.beginPath();
      ctx.roundRect(p.x, p.y, p.w, p.h, 6);
      ctx.fill();
      ctx.fillStyle = p.kind === 'moving' ? '#BD8B5F' : '#DEC39B';
      ctx.fillRect(p.x + 4, p.y + 2, p.w - 8, 6);
      ctx.strokeStyle = '#3E2B1C';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
      return;
    }

    const slopeY = p.slopeY ?? 0;
    const x0 = p.x;
    const x1 = p.x + p.w;
    const y0 = p.y;
    const y1 = p.y + slopeY;
    ctx.beginPath();
    ctx.moveTo(x0, y0 + 8);
    ctx.quadraticCurveTo(x0, y0, x0 + 8, y0);
    ctx.lineTo(x1 - 8, y1);
    ctx.quadraticCurveTo(x1, y1, x1, y1 + 8);
    ctx.lineTo(x1, p.y + p.h);
    ctx.lineTo(x0, p.y + p.h);
    ctx.closePath();

    if (p.kind === 'moon_rock') {
      const mg = ctx.createLinearGradient(0, y0, 0, y0 + 240);
      mg.addColorStop(0, '#8FA6B5');
      mg.addColorStop(0.22, '#516373');
      mg.addColorStop(1, '#1E2A36');
      ctx.fillStyle = mg;
      ctx.fill();
      ctx.fillStyle = 'rgba(22, 34, 46, 0.35)';
      for (let cx = x0 + 48; cx < x1 - 40; cx += 92) {
        ctx.beginPath();
        ctx.ellipse(cx, y0 + 54, 22, 10, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = '#BCEAF0';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x0 + 4, y0 + 2);
      ctx.lineTo(x1 - 4, y1 + 2);
      ctx.stroke();
    } else if (p.kind === 'jungle_stone') {
      const jg = ctx.createLinearGradient(0, y0, 0, y0 + 240);
      jg.addColorStop(0, '#5F695B');
      jg.addColorStop(1, '#2D362B');
      ctx.fillStyle = jg;
      ctx.fill();
      ctx.fillStyle = pal.grassTop;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x1, y1 + 18);
      ctx.lineTo(x0, y0 + 18);
      ctx.closePath();
      ctx.fill();
    } else if (p.kind === 'stone') {
      const sg = ctx.createLinearGradient(0, y0, 0, y0 + 220);
      sg.addColorStop(0, '#8C8E84');
      sg.addColorStop(1, '#4D524C');
      ctx.fillStyle = sg;
      ctx.fill();
      ctx.fillStyle = pal.grassTop;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x1, y1 + 14);
      ctx.lineTo(x0, y0 + 14);
      ctx.closePath();
      ctx.fill();
    } else if (p.kind === 'ice') {
      const ig = ctx.createLinearGradient(0, y0, 0, y0 + 180);
      ig.addColorStop(0, '#CFEBF2');
      ig.addColorStop(0.2, '#86B8C9');
      ig.addColorStop(1, '#3D657A');
      ctx.fillStyle = ig;
      ctx.fill();
      ctx.strokeStyle = '#F2FCFF';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x0 + 4, y0 + 2);
      ctx.lineTo(x1 - 4, y1 + 2);
      ctx.stroke();
    } else {
      const eg = ctx.createLinearGradient(0, y0, 0, y0 + 260);
      eg.addColorStop(0, pal.earth);
      eg.addColorStop(1, pal.earthDark);
      ctx.fillStyle = eg;
      ctx.fill();
      ctx.fillStyle = pal.grassEdge;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x1, y1 + 22);
      const bumps = Math.max(4, Math.floor(p.w / 32));
      for (let i = bumps; i >= 0; i--) {
        const t = i / bumps;
        ctx.lineTo(x0 + p.w * t, y0 + slopeY * t + 20 + (i % 2 === 0 ? 7 : -2));
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = pal.grassTop;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x1, y1 + 11);
      ctx.lineTo(x0, y0 + 11);
      ctx.closePath();
      ctx.fill();
    }

    if (p.decor === 'palm') {
      const px = x0 + 68;
      ctx.strokeStyle = '#5E4229';
      ctx.lineWidth = 11;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(px, y0);
      ctx.quadraticCurveTo(px - 18, y0 - 95, px + 8, y0 - 182);
      ctx.stroke();
      const sway = Math.sin(this.worldTime * 1.6 + px) * 0.08;
      ctx.save();
      ctx.translate(px + 8, y0 - 182);
      ctx.rotate(sway);
      ctx.fillStyle = '#3C7A3D';
      for (let a = -2.6; a <= 0.6; a += 0.62) {
        ctx.save();
        ctx.rotate(a);
        ctx.beginPath();
        ctx.ellipse(38, 0, 42, 11, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    } else if (p.decor === 'rover') {
      const rx = x0 + 96;
      ctx.fillStyle = '#C9D6DE';
      ctx.fillRect(rx - 28, y0 - 30, 56, 16);
      ctx.fillStyle = '#57D6CE';
      ctx.fillRect(rx - 18, y0 - 44, 18, 14);
      ctx.fillStyle = '#243647';
      ctx.beginPath();
      ctx.arc(rx - 20, y0 - 9, 9, 0, Math.PI * 2);
      ctx.arc(rx + 20, y0 - 9, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#C9D6DE';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(rx + 18, y0 - 30);
      ctx.lineTo(rx + 24, y0 - 58);
      ctx.stroke();
      ctx.fillStyle = '#F2C14E';
      ctx.beginPath();
      ctx.arc(rx + 24, y0 - 60, 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.decor === 'crystal') {
      const cx = x0 + 44;
      ctx.fillStyle = '#57D6CE';
      ctx.beginPath();
      ctx.moveTo(cx - 12, y0);
      ctx.lineTo(cx - 4, y0 - 38);
      ctx.lineTo(cx + 8, y0 - 26);
      ctx.lineTo(cx + 12, y0);
      ctx.closePath();
      ctx.fill();
    } else if (p.decor === 'sign_start') {
      const sx = this.stage.startX + 105;
      ctx.fillStyle = '#5E4229';
      ctx.fillRect(sx - 4, y0 - 54, 8, 54);
      ctx.fillStyle = '#E6D6B8';
      ctx.beginPath();
      ctx.moveTo(sx - 18, y0 - 52);
      ctx.lineTo(sx + 28, y0 - 52);
      ctx.lineTo(sx + 40, y0 - 41);
      ctx.lineTo(sx + 28, y0 - 30);
      ctx.lineTo(sx - 18, y0 - 30);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#4B3522';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#B84A27';
      ctx.beginPath();
      ctx.moveTo(sx + 4, y0 - 46);
      ctx.lineTo(sx + 22, y0 - 41);
      ctx.lineTo(sx + 4, y0 - 36);
      ctx.closePath();
      ctx.fill();
    } else if (p.decor === 'flowers') {
      const count = Math.floor(p.w / 62);
      for (let i = 0; i < count; i++) {
        const fx = x0 + 28 + i * 62;
        const fy = y0 + slopeY * ((fx - x0) / p.w);
        const sway = Math.sin(this.worldTime * 2.4 + fx * 0.05) * 3;
        ctx.strokeStyle = pal.grassEdge;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(fx + sway, fy - 14);
        ctx.stroke();
        ctx.fillStyle = i % 2 === 0 ? '#FAF0DA' : '#F2B86B';
        ctx.beginPath();
        ctx.arc(fx + sway, fy - 16, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (p.decor === 'fence') {
      ctx.fillStyle = '#735439';
      for (let fx = x0 + 24; fx < x1 - 24; fx += 64) ctx.fillRect(fx, y0 - 34, 7, 34);
      ctx.fillStyle = '#8F6A4A';
      ctx.fillRect(x0 + 20, y0 - 26, p.w - 40, 5);
      ctx.fillRect(x0 + 20, y0 - 14, p.w - 40, 5);
    }
    ctx.restore();
  }

  private drawWater(ctx: CanvasRenderingContext2D, wt: { x: number; y: number; w: number; h: number }, pal: StageData['palette']): void {
    const wg = ctx.createLinearGradient(0, wt.y, 0, wt.y + 220);
    wg.addColorStop(0, pal.waterTop);
    wg.addColorStop(1, pal.waterDeep);
    ctx.fillStyle = wg;
    ctx.fillRect(wt.x, wt.y, wt.w, wt.h);
    ctx.strokeStyle = 'rgba(232, 248, 250, 0.72)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    for (let wx = wt.x; wx <= wt.x + wt.w; wx += 18) {
      const wy = wt.y + Math.sin(this.worldTime * 2.8 + wx * 0.045) * 4;
      if (wx === wt.x) ctx.moveTo(wx, wy);
      else ctx.lineTo(wx, wy);
    }
    ctx.stroke();
  }

  private drawAnimal(ctx: CanvasRenderingContext2D, ani: AnimalEntity): void {
    ctx.save();
    ctx.translate(ani.x, ani.y);
    if (ani.kind === 'toucan') {
      ctx.scale(ani.dir, 1);
      const wing = Math.sin(this.worldTime * 11 + ani.phase) * 14;
      ctx.fillStyle = '#1E2426';
      ctx.beginPath();
      ctx.ellipse(-4, wing * 0.4, 18, 8, -0.35 + wing * 0.03, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#202629';
      ctx.beginPath();
      ctx.ellipse(0, 0, 15, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F7DC6F';
      ctx.beginPath();
      ctx.ellipse(8, 2, 7, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = ani.color;
      ctx.beginPath();
      ctx.moveTo(12, -5);
      ctx.quadraticCurveTo(32, -6, 36, 2);
      ctx.lineTo(12, 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#111';
      ctx.beginPath();
      ctx.arc(32, 1, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFF';
      ctx.beginPath();
      ctx.arc(10, -3, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.arc(10.5, -3, 1.3, 0, Math.PI * 2);
      ctx.fill();
    } else if (ani.kind === 'croc') {
      ctx.scale(ani.dir, 1);
      const snap = Math.max(0, Math.sin(this.worldTime * 2.4 + ani.phase)) * 0.25;
      ctx.fillStyle = ani.color;
      ctx.beginPath();
      ctx.ellipse(-28, 2, 22, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, 0, 28, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.translate(22, -2);
      ctx.rotate(-snap);
      ctx.fillStyle = '#4E8254';
      ctx.beginPath();
      ctx.roundRect(0, -6, 28, 8, 3);
      ctx.fill();
      ctx.fillStyle = '#FAF3E6';
      ctx.fillRect(8, 2, 4, 3);
      ctx.fillRect(16, 2, 4, 3);
      ctx.restore();
      ctx.fillStyle = '#F2C14E';
      ctx.beginPath();
      ctx.arc(14, -9, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#111';
      ctx.fillRect(13.5, -12, 1.6, 6);
    } else if (ani.kind === 'butterfly') {
      const flap = Math.abs(Math.sin(this.worldTime * 16 + ani.phase));
      ctx.fillStyle = ani.color;
      ctx.beginPath();
      ctx.ellipse(-4, 0, 7 * flap + 2, 5, -0.4, 0, Math.PI * 2);
      ctx.ellipse(4, 0, 7 * flap + 2, 5, 0.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (ani.kind === 'monkey_perch') {
      ctx.fillStyle = '#4A311D';
      ctx.fillRect(-36, 12, 72, 8);
      ctx.fillStyle = ani.color;
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -16, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#E6C29F';
      ctx.beginPath();
      ctx.ellipse(0, -15, 7, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      const wave = Math.sin(this.worldTime * 6) * 0.45;
      ctx.save();
      ctx.translate(10, -4);
      ctx.rotate(wave - 1.2);
      ctx.strokeStyle = ani.color;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(18, 0);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  private drawRollingLog(ctx: CanvasRenderingContext2D, l: RollingLog): void {
    ctx.save();
    ctx.translate(l.x, l.y);
    ctx.rotate(l.angle);
    if (l.kind === 'moon_core') {
      ctx.fillStyle = '#3B4D61';
      ctx.beginPath();
      ctx.arc(0, 0, l.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#57D6CE';
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctx.fillStyle = '#9FF2F5';
      ctx.beginPath();
      ctx.arc(0, 0, l.radius * 0.36, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }
    ctx.fillStyle = l.kind === 'bamboo_log' ? '#4E7A37' : l.kind === 'moss_log' ? '#4C5E39' : '#664329';
    ctx.beginPath();
    ctx.arc(0, 0, l.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = l.kind === 'bamboo_log' ? '#B8D47C' : '#C99F6B';
    ctx.beginPath();
    ctx.arc(0, 0, l.radius * 0.84, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(80, 58, 30, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, l.radius * 0.56, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#3D3122';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * l.radius * 0.91, Math.sin(a) * l.radius * 0.91, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawMushroom(ctx: CanvasRenderingContext2D, m: { x: number; y: number; radius: number; compress: number; variant?: string }): void {
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.scale(1 + m.compress * 0.35, 1 - m.compress * 0.42);
    if (m.variant === 'geyser') {
      const glow = ctx.createRadialGradient(0, -18, 4, 0, -18, m.radius * 1.45);
      glow.addColorStop(0, 'rgba(110, 245, 245, 0.72)');
      glow.addColorStop(1, 'rgba(110, 245, 245, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, -18, m.radius * 1.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#39566B';
      ctx.beginPath();
      ctx.roundRect(-m.radius * 0.75, -18, m.radius * 1.5, 20, 6);
      ctx.fill();
      ctx.fillStyle = '#79F5F7';
      ctx.beginPath();
      ctx.ellipse(0, -18, m.radius * 0.85, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }
    if (m.variant === 'lotus') {
      ctx.fillStyle = '#2E6B3E';
      ctx.beginPath();
      ctx.ellipse(0, -8, m.radius * 1.05, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#E8739A';
      ctx.beginPath();
      ctx.ellipse(0, -22, m.radius * 0.9, 18, 0, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#F7C948';
      ctx.beginPath();
      ctx.arc(0, -24, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }
    ctx.fillStyle = '#F2E5C9';
    ctx.beginPath();
    ctx.roundRect(-10, -24, 20, 26, 6);
    ctx.fill();
    ctx.strokeStyle = '#6E5A44';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#C44732';
    ctx.beginPath();
    ctx.ellipse(0, -22, m.radius, 20, 0, Math.PI, Math.PI * 2);
    ctx.lineTo(-m.radius, -22);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#6A2317';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#FAF0DA';
    ctx.beginPath();
    ctx.ellipse(-m.radius * 0.42, -31, 6, 4.5, -0.3, 0, Math.PI * 2);
    ctx.ellipse(m.radius * 0.35, -34, 7, 5, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawPendulum(ctx: CanvasRenderingContext2D, pend: StageData['pendulums'][number]): void {
    ctx.save();
    ctx.strokeStyle = this.stage.isMoon ? 'rgba(130, 240, 245, 0.28)' : 'rgba(250, 240, 218, 0.24)';
    ctx.setLineDash([5, 7]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(pend.pivotX, pend.pivotY, pend.length, Math.PI * 0.5 - pend.maxAngle, Math.PI * 0.5 + pend.maxAngle);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = pend.variant === 'orbit' ? '#57D6CE' : pend.variant === 'monkey' ? '#3E6B2E' : '#4A3623';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(pend.pivotX, pend.pivotY);
    ctx.lineTo(pend.bobX, pend.bobY);
    ctx.stroke();
    ctx.translate(pend.bobX, pend.bobY);
    ctx.rotate(-pend.angle);
    if (pend.variant === 'monkey') {
      ctx.fillStyle = '#7D4E24';
      ctx.beginPath();
      ctx.arc(0, 0, pend.bobRadius * 0.85, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-pend.bobRadius * 0.72, -6, 8, 0, Math.PI * 2);
      ctx.arc(pend.bobRadius * 0.72, -6, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#E6C29F';
      ctx.beginPath();
      ctx.ellipse(0, 2, pend.bobRadius * 0.56, pend.bobRadius * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1E1610';
      ctx.beginPath();
      ctx.arc(-6, -2, 2.8, 0, Math.PI * 2);
      ctx.arc(6, -2, 2.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (pend.variant === 'orbit') {
      ctx.strokeStyle = '#7FF2F5';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, pend.bobRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#1D2F40';
      ctx.beginPath();
      ctx.arc(0, 0, pend.bobRadius * 0.58, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F2C14E';
      ctx.beginPath();
      ctx.arc(0, 0, pend.bobRadius * 0.25, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#6D3C26';
      ctx.beginPath();
      ctx.arc(0, 0, pend.bobRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#3B1E12';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = '#B84A27';
      ctx.beginPath();
      ctx.arc(0, 0, pend.bobRadius * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawCheckpoint(ctx: CanvasRenderingContext2D, cp: StageData['checkpoints'][number]): void {
    ctx.save();
    const x = cp.x;
    const y = cp.y;
    const glowCol = this.stage.isMoon ? 'rgba(110, 245, 245,' : 'rgba(255, 224, 130,';
    if (cp.glow > 0.01) {
      const r = 74 * cp.glow;
      const g = ctx.createRadialGradient(x + 22, y - 82, 4, x + 22, y - 82, r);
      g.addColorStop(0, `${glowCol} ${0.52 * cp.glow})`);
      g.addColorStop(1, `${glowCol} 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x + 22, y - 82, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = this.stage.isMoon ? '#C9DFE9' : '#4B3726';
    ctx.fillRect(x - 4, y - 108, 8, 108);
    if (this.stage.isMoon) {
      ctx.fillStyle = cp.lit ? '#57D6CE' : '#6F8899';
      ctx.beginPath();
      ctx.roundRect(x + 4, y - 106, 42, 26, 3);
      ctx.fill();
    } else {
      ctx.fillRect(x - 4, y - 108, 30, 7);
      const sway = Math.sin(this.worldTime * 2.1 + x) * 0.07;
      ctx.translate(x + 22, y - 101);
      ctx.rotate(sway);
      ctx.fillStyle = '#382B20';
      ctx.fillRect(-1, 0, 2, 10);
      ctx.fillStyle = cp.lit ? '#FFD770' : '#9AA39E';
      ctx.beginPath();
      ctx.roundRect(-9, 10, 18, 22, 4);
      ctx.fill();
      ctx.strokeStyle = '#3A2B1D';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawFinishArch(ctx: CanvasRenderingContext2D, x: number, y: number, pal: StageData['palette']): void {
    ctx.save();
    ctx.fillStyle = this.stage.isMoon ? '#C9DFE9' : '#4E3724';
    ctx.fillRect(x - 46, y - 178, 12, 178);
    ctx.fillRect(x + 34, y - 178, 12, 178);
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.roundRect(x - 62, y - 186, 124, 18, 5);
    ctx.fill();
    ctx.fillStyle = '#E8D5B0';
    ctx.fillRect(x - 50, y - 156, 100, 9);
    const sway = Math.sin(this.worldTime * 2.8) * 0.08;
    ctx.translate(x, y - 147);
    ctx.rotate(sway);
    ctx.fillStyle = this.stage.isMoon ? '#7FF2F5' : '#E6B64E';
    ctx.beginPath();
    ctx.moveTo(-14, 28);
    ctx.quadraticCurveTo(-12, 4, 0, 4);
    ctx.quadraticCurveTo(12, 4, 14, 28);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = this.stage.isMoon ? '#1D424D' : '#735318';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  private drawAcorn(ctx: CanvasRenderingContext2D, ac: StageData['acorns'][number]): void {
    ctx.save();
    ctx.translate(ac.x, ac.y);
    const pulse = 1 + Math.sin(this.worldTime * 4 + ac.bobPhase) * 0.06;
    ctx.scale(pulse, pulse);
    if (ac.variant === 'star') {
      ctx.fillStyle = 'rgba(127, 242, 245, 0.28)';
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8CF5F7';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const r = i % 2 === 0 ? 12 : 5;
        const a = (i / 8) * Math.PI * 2;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      return;
    }
    if (ac.variant === 'mango') {
      ctx.fillStyle = 'rgba(245, 178, 52, 0.25)';
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F5A623';
      ctx.beginPath();
      ctx.ellipse(0, 2, 10, 12, 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#7C4D0B';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#3C8C40';
      ctx.beginPath();
      ctx.ellipse(3, -10, 6, 3, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }
    ctx.fillStyle = 'rgba(255, 224, 130, 0.25)';
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#E9AE3B';
    ctx.beginPath();
    ctx.ellipse(0, 2, 9, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#784E10';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#7A4F2B';
    ctx.beginPath();
    ctx.ellipse(0, -5, 11, 6, 0, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#3E2613';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }

  private drawAimGuide(ctx: CanvasRenderingContext2D): void {
    const free = this.stilts[this.activeFreeIdx];
    ctx.save();
    ctx.strokeStyle = this.stage.isMoon ? 'rgba(127, 242, 245, 0.65)' : 'rgba(250, 240, 218, 0.62)';
    ctx.setLineDash([5, 7]);
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(free.tipX, free.tipY);
    ctx.lineTo(this.swingTargetX, this.swingTargetY);
    ctx.stroke();
    ctx.setLineDash([]);

    const previewHit = this.sampleSurfaceAt(this.swingTargetX, this.swingTargetY - 24, this.swingTargetY + 260, 10);
    if (previewHit.hit) {
      ctx.fillStyle = this.stage.isMoon ? 'rgba(127, 242, 245, 0.42)' : 'rgba(250, 240, 218, 0.42)';
      ctx.beginPath();
      ctx.ellipse(previewHit.x, previewHit.y, 13, 4.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = this.stage.isMoon ? '#7FF2F5' : '#FAF3E6';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---- UPGRADED HANDCRAFTED WALK MASTER CHARACTER ----

  private drawBirchStilt(
    ctx: CanvasRenderingContext2D,
    topX: number,
    topY: number,
    tipX: number,
    tipY: number,
    highlight: boolean,
    dimBack: boolean
  ): void {
    const skin = getSkin(this.skinId);
    const dx = tipX - topX;
    const dy = tipY - topY;
    const len = Math.hypot(dx, dy) || STILT_LEN;
    const ang = Math.atan2(dy, dx);

    ctx.save();
    ctx.translate(topX, topY);
    ctx.rotate(ang);

    // Subtle handle extending above hand grip
    ctx.fillStyle = dimBack ? skin.stiltDark : skin.stiltLight;
    ctx.beginPath();
    ctx.roundRect(-24, -4.5, len + 24, 9.5, 4);
    ctx.fill();
    ctx.strokeStyle = highlight ? skin.scarf : skin.outline;
    ctx.lineWidth = highlight ? 2.6 : 1.9;
    ctx.stroke();

    // Wrapped leather handgrip near upper handle
    ctx.fillStyle = highlight ? skin.scarf : '#5C3C24';
    ctx.beginPath();
    ctx.roundRect(-14, -5.5, 22, 11, 3);
    ctx.fill();

    // Crisp bark dashes along shaft
    ctx.fillStyle = skin.outline;
    for (let bx = 18; bx < len - 22; bx += 22) {
      ctx.fillRect(bx, -2.5 + ((bx * 3) % 4), 5.5, 2.2);
    }

    // Carved brass-bound foot peg bracket
    const pegX = len * 0.42;
    ctx.fillStyle = '#8F6238';
    ctx.beginPath();
    ctx.roundRect(pegX - 3, -9.5, 13, 19, 3);
    ctx.fill();
    ctx.strokeStyle = '#3B281A';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#E6B64E';
    ctx.beginPath();
    ctx.arc(pegX + 3.5, 0, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Rubberized metal ferrule tip cap
    ctx.fillStyle = highlight ? skin.scarf : '#2C2E2B';
    ctx.beginPath();
    ctx.roundRect(len - 10, -5.8, 12, 11.6, 3);
    ctx.fill();
    ctx.fillStyle = '#B8C2C7';
    ctx.fillRect(len - 12, -5.2, 3, 10.4);
    ctx.restore();
  }

  private drawScarf(ctx: CanvasRenderingContext2D): void {
    if (this.scarf.length < 2) return;
    const skin = getSkin(this.skinId);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = skin.scarf;
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(this.scarf[0].x, this.scarf[0].y);
    for (let i = 1; i < this.scarf.length; i++) ctx.lineTo(this.scarf[i].x, this.scarf[i].y);
    ctx.stroke();

    ctx.strokeStyle = skin.scarfStitch;
    ctx.lineWidth = 2.4;
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.moveTo(this.scarf[0].x, this.scarf[0].y);
    for (let i = 1; i < this.scarf.length; i++) ctx.lineTo(this.scarf[i].x, this.scarf[i].y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Cute scarf tassel fringe at end
    const tail = this.scarf[this.scarf.length - 1];
    const prev = this.scarf[this.scarf.length - 2];
    const ang = Math.atan2(tail.y - prev.y, tail.x - prev.x);
    ctx.translate(tail.x, tail.y);
    ctx.rotate(ang);
    ctx.fillStyle = skin.scarfStitch;
    ctx.fillRect(0, -5, 6, 2);
    ctx.fillRect(0, -1, 7, 2);
    ctx.fillRect(0, 3, 6, 2);
    ctx.restore();
  }

  private drawCharacterBody(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    tilt: number,
    squashY: number,
    panic: boolean,
    knockedOut: boolean
  ): void {
    const skin = getSkin(this.skinId);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.scale(1 / Math.sqrt(squashY), squashY);
    if (this.facing < 0 && !knockedOut) ctx.scale(-1, 1);

    // 1. Charming wooden explorer backpack + jingling brass travel bell!
    ctx.fillStyle = '#6E4B32';
    ctx.beginPath();
    ctx.roundRect(-24, -33, 15, 24, 5);
    ctx.fill();
    ctx.strokeStyle = skin.outline;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#8F6544';
    ctx.fillRect(-24, -33, 15, 8);
    // Brass travel bell dangling from pack
    ctx.save();
    ctx.translate(-22, -10);
    ctx.rotate(this.bellSwing);
    ctx.fillStyle = '#E8B84B';
    ctx.beginPath();
    ctx.arc(0, 6, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#6E4B14';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();

    // 2. Cute tail per skin
    const tailWag = Math.sin(this.worldTime * 8) * 0.2;
    ctx.save();
    ctx.translate(-18, -4);
    ctx.rotate(tailWag);
    if (skin.id === 'fox') {
      ctx.fillStyle = skin.bodyMain;
      ctx.beginPath();
      ctx.ellipse(-14, -4, 15, 7.5, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FAF3E6';
      ctx.beginPath();
      ctx.ellipse(-25, -8, 6.5, 5, -0.35, 0, Math.PI * 2);
      ctx.fill();
    } else if (skin.id === 'goat' || skin.id === 'stag') {
      ctx.fillStyle = skin.bodyAccent;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-10, -7);
      ctx.lineTo(-5, 5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = skin.outline;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    ctx.restore();

    // 3. Expressive upright Walk Master torso (cozy rounded wooden silhouette with layered coat shading)
    ctx.fillStyle = skin.bodyMain;
    ctx.beginPath();
    ctx.roundRect(-14, -38, 30, 40, 12);
    ctx.fill();
    // Warm side highlight facet
    ctx.fillStyle = skin.bodyAccent;
    ctx.beginPath();
    ctx.roundRect(-14, -36, 13, 34, 8);
    ctx.fill();
    // Little stitched coat button
    ctx.fillStyle = '#E8B84B';
    ctx.beginPath();
    ctx.arc(8, -14, 2.2, 0, Math.PI * 2);
    ctx.arc(8, -22, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = skin.outline;
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.roundRect(-14, -38, 30, 40, 12);
    ctx.stroke();

    // Cozy neck scarf wrap
    ctx.fillStyle = skin.scarf;
    ctx.beginPath();
    ctx.roundRect(-13, -44, 30, 13, 6);
    ctx.fill();
    ctx.strokeStyle = skin.outline;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // 4. Expressive Head with eye tracking toward your active stilt step!
    const lookDx = this.isDraggingStep ? Math.max(-1, Math.min(1, (this.swingTargetX - this.hipX) / 90)) : 0.4;
    const lookDy = this.isDraggingStep ? Math.max(-1, Math.min(1, (this.swingTargetY - this.hipY) / 140)) : 0;

    ctx.save();
    ctx.translate(2, -56);
    ctx.rotate(panic ? -0.18 : Math.max(-0.14, Math.min(0.18, lookDx * 0.14)));

    if (skin.id === 'astro') {
      // Brass & glass dome helmet with reflection + antenna
      ctx.strokeStyle = '#E5B24C';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-6, -16);
      ctx.lineTo(-10, -28);
      ctx.stroke();
      ctx.fillStyle = '#7FF2F5';
      ctx.beginPath();
      ctx.arc(-10, -30, 3.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#334C61';
      ctx.beginPath();
      ctx.arc(0, -2, 19, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#E5B24C';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.fillStyle = '#7CF0F5';
      ctx.beginPath();
      ctx.ellipse(5, -2, 11, 8.5, 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.68)';
      ctx.beginPath();
      ctx.ellipse(2, -6, 4.5, 2.2, -0.35, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Skin-specific horns / antlers / ears
      if (skin.id === 'stag') {
        ctx.strokeStyle = skin.hornColor;
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-4, -14);
        ctx.lineTo(-15, -36);
        ctx.moveTo(-9, -24);
        ctx.lineTo(-22, -26);
        ctx.moveTo(-11, -28);
        ctx.lineTo(-4, -36);
        ctx.stroke();
      } else if (skin.id === 'fox') {
        ctx.fillStyle = skin.bodyMain;
        ctx.beginPath();
        ctx.moveTo(-11, -10);
        ctx.lineTo(-18, -28);
        ctx.lineTo(-2, -16);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = skin.outline;
        ctx.lineWidth = 1.9;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(4, -12);
        ctx.lineTo(10, -29);
        ctx.lineTo(14, -10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (skin.id === 'goat') {
        // Curved carved horns + floppy ear
        ctx.strokeStyle = skin.hornColor;
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-5, -14);
        ctx.quadraticCurveTo(-16, -30, -26, -24);
        ctx.stroke();
        ctx.strokeStyle = skin.outline;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = skin.bodyAccent;
        ctx.beginPath();
        ctx.ellipse(-14, -5, 9, 4.5, -0.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = skin.outline;
        ctx.lineWidth = 1.7;
        ctx.stroke();
      }

      // Friendly rounded woodland head silhouette
      ctx.fillStyle = skin.bodyMain;
      ctx.beginPath();
      if (skin.id === 'frog') {
        ctx.ellipse(2, -2, 19, 14, 0, 0, Math.PI * 2);
      } else {
        ctx.roundRect(-15, -17, 34, 28, 12);
      }
      ctx.fill();
      ctx.strokeStyle = skin.outline;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Cute snout cheek highlight
      ctx.fillStyle = skin.bodyAccent;
      ctx.beginPath();
      ctx.ellipse(12, 3, 7, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Goatee tuft for Oak Goat
      if (skin.id === 'goat') {
        ctx.fillStyle = skin.bodyAccent;
        ctx.beginPath();
        ctx.moveTo(8, 10);
        ctx.lineTo(12, 18);
        ctx.lineTo(5, 11);
        ctx.closePath();
        ctx.fill();
      }

      // Big expressive storybook eye + brow!
      const eyeX = skin.id === 'frog' ? 8 : 7;
      const eyeY = skin.id === 'frog' ? -13 : -4;
      if (knockedOut) {
        ctx.strokeStyle = '#2A211A';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(eyeX - 3.5, eyeY - 3.5);
        ctx.lineTo(eyeX + 3.5, eyeY + 3.5);
        ctx.moveTo(eyeX + 3.5, eyeY - 3.5);
        ctx.lineTo(eyeX - 3.5, eyeY + 3.5);
        ctx.stroke();
      } else if (this.isBlinking && !panic) {
        ctx.strokeStyle = '#2A211A';
        ctx.lineWidth = 2.3;
        ctx.beginPath();
        ctx.moveTo(eyeX - 4, eyeY);
        ctx.lineTo(eyeX + 4, eyeY);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(eyeX, eyeY, panic ? 5.6 : 4.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = skin.outline;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = '#231B15';
        ctx.beginPath();
        ctx.arc(eyeX + lookDx * 1.4, eyeY + lookDy * 1.1, panic ? 2.1 : 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(eyeX + lookDx * 1.4 + 0.9, eyeY + lookDy * 1.1 - 0.9, 0.9, 0, Math.PI * 2);
        ctx.fill();
      }

      // Expressive eyebrow (furrows slightly while aiming a step!)
      ctx.strokeStyle = skin.outline;
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (panic) {
        ctx.moveTo(eyeX - 5, eyeY - 9);
        ctx.lineTo(eyeX + 5, eyeY - 7);
      } else if (this.isDraggingStep) {
        ctx.moveTo(eyeX - 5, eyeY - 7);
        ctx.lineTo(eyeX + 5, eyeY - 5);
      } else {
        ctx.moveTo(eyeX - 4, eyeY - 7.5);
        ctx.lineTo(eyeX + 4, eyeY - 7.5);
      }
      ctx.stroke();

      // Cute nose
      ctx.fillStyle = '#2A211A';
      ctx.beginPath();
      ctx.arc(17, 0, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
    ctx.restore();
  }

  private drawPlayer(ctx: CanvasRenderingContext2D): void {
    const skin = getSkin(this.skinId);
    const back = this.stilts[0];
    const front = this.stilts[1];
    const panic = this.airborne || Math.abs(this.pivotAngle) > 0.58;

    // 1. Back stilt + back arm/leg
    this.drawBirchStilt(ctx, back.topX, back.topY, back.tipX, back.tipY, this.isDraggingStep && this.activeFreeIdx === 0, true);
    this.drawLimbPair(ctx, back, skin.bodyAccent, skin.outline, true);

    // 2. Scarf ribbon & upgraded expressive hero body
    this.drawScarf(ctx);
    this.drawCharacterBody(ctx, this.hipX, this.hipY, this.bodyTilt, this.squash, panic, false);

    // 3. Front stilt + front arm/leg visibly gripping stilt handle & strapped to peg!
    this.drawBirchStilt(ctx, front.topX, front.topY, front.tipX, front.tipY, this.isDraggingStep && this.activeFreeIdx === 1, false);
    this.drawLimbPair(ctx, front, skin.bodyMain, skin.outline, false);
  }

  private drawLimbPair(
    ctx: CanvasRenderingContext2D,
    stilt: StiltState,
    fillColor: string,
    outlineColor: string,
    isBack: boolean
  ): void {
    // Leg bends gracefully at knee from hip -> birch foot-peg
    const pegX = stilt.topX + (stilt.tipX - stilt.topX) * 0.42;
    const pegY = stilt.topY + (stilt.tipY - stilt.topY) * 0.42;
    const midX = (this.hipX + pegX) * 0.5 + this.facing * (isBack ? 6 : 11);
    const midY = (this.hipY + pegY) * 0.5 - 4;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // Leg outer stroke
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(this.hipX + stilt.hipOffset * 0.9, this.hipY - 4);
    ctx.quadraticCurveTo(midX, midY, pegX, pegY);
    ctx.stroke();
    // Leg inner fill
    ctx.strokeStyle = fillColor;
    ctx.lineWidth = 6;
    ctx.stroke();

    // Little strapped explorer boot/hoof on peg
    ctx.fillStyle = '#2B241E';
    ctx.beginPath();
    ctx.ellipse(pegX + this.facing * 2, pegY, 6.5, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Arm reaching from shoulder to stilt wooden grip handle!
    const shX = this.hipX + Math.sin(this.bodyTilt) * 26 + stilt.hipOffset * 0.8;
    const shY = this.hipY - Math.cos(this.bodyTilt) * 26;
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(shX, shY);
    ctx.lineTo(stilt.topX, stilt.topY);
    ctx.stroke();
    ctx.strokeStyle = fillColor;
    ctx.lineWidth = 5;
    ctx.stroke();

    // Little hand gripping the handle
    ctx.fillStyle = '#2B241E';
    ctx.beginPath();
    ctx.arc(stilt.topX, stilt.topY, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawRagdoll(ctx: CanvasRenderingContext2D): void {
    if (this.ragdollNodes.length < 8) return;
    const [hip, chest, , , s0Top, s0Tip, s1Top, s1Tip] = this.ragdollNodes;
    this.drawBirchStilt(ctx, s0Top.x, s0Top.y, s0Tip.x, s0Tip.y, false, true);
    this.drawBirchStilt(ctx, s1Top.x, s1Top.y, s1Tip.x, s1Tip.y, false, false);
    this.drawScarf(ctx);
    const tilt = Math.atan2(chest.x - hip.x, hip.y - chest.y);
    this.drawCharacterBody(ctx, hip.x, hip.y, tilt, 1, true, true);
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      if (!p.active) continue;
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      if (p.shape === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.35, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.shape === 'rect') {
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size, -p.size * 0.45, p.size * 2, p.size * 0.9);
      } else if (p.shape === 'leaf') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 1.1, p.size * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'star' || p.shape === 'spark') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(0, -p.size * 1.3);
        ctx.lineTo(p.size * 0.45, 0);
        ctx.lineTo(0, p.size * 1.3);
        ctx.lineTo(-p.size * 0.45, 0);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawFloatTexts(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.font = '700 18px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const ft of this.floatTexts) {
      if (!ft.active) continue;
      ctx.globalAlpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
      ctx.fillStyle = '#2B221B';
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.restore();
  }
}

export type { Vec2 };
