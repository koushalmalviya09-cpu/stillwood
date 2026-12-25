export type GamePhase = 'title' | 'playing' | 'paused' | 'wipeout' | 'clear';

export type SkinId = 'goat' | 'fox' | 'stag' | 'frog' | 'astro';

export type MusicTrackId = 'auto' | 'meadow' | 'jungle' | 'lunar';

export type ControlMode = 'sticks' | 'drag';

export interface SkinDef {
  id: SkinId;
  name: string;
  tagline: string;
  bodyMain: string;
  bodyAccent: string;
  scarf: string;
  scarfStitch: string;
  stiltLight: string;
  stiltDark: string;
  hornColor: string;
  outline: string;
  moonExclusive?: boolean;
}

export type SurfaceKind =
  | 'grass'
  | 'stone'
  | 'wood'
  | 'ice'
  | 'raft'
  | 'seesaw'
  | 'crumble'
  | 'moving'
  | 'jungle_stone'
  | 'bamboo'
  | 'moon_rock'
  | 'moon_float';

export interface Vec2 {
  x: number;
  y: number;
}

export interface Platform {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: SurfaceKind;
  slopeY?: number;
  baseX: number;
  baseY: number;
  moveAmpX?: number;
  moveAmpY?: number;
  moveSpeed?: number;
  movePhase?: number;
  angle?: number;
  angVel?: number;
  maxAngle?: number;
  dip?: number;
  dipVel?: number;
  triggered?: boolean;
  crumbleTimer?: number;
  fallen?: boolean;
  fallVelY?: number;
  decor?: 'none' | 'sign_start' | 'flowers' | 'fern' | 'fence' | 'pillar' | 'stump' | 'palm' | 'rover' | 'crystal';
}

export interface RollingLog {
  id: string;
  x: number;
  y: number;
  radius: number;
  angle: number;
  angVel: number;
  baseSpin: number;
  kind: 'log' | 'moss_log' | 'bamboo_log' | 'moon_core';
}

export interface Mushroom {
  id: string;
  x: number;
  y: number;
  radius: number;
  bouncePower: number;
  compress: number;
  compressVel: number;
  variant?: 'red' | 'lotus' | 'geyser';
}

export interface Pendulum {
  id: string;
  pivotX: number;
  pivotY: number;
  length: number;
  bobRadius: number;
  maxAngle: number;
  speed: number;
  phase: number;
  angle: number;
  bobX: number;
  bobY: number;
  variant?: 'pinecone' | 'monkey' | 'orbit';
}

export interface AnimalEntity {
  id: string;
  kind: 'toucan' | 'croc' | 'butterfly' | 'monkey_perch';
  x: number;
  y: number;
  baseX: number;
  baseY: number;
  patrolW: number;
  speed: number;
  phase: number;
  dir: number;
  color: string;
  hazard?: boolean;
}

export interface WaterZone {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface WindZone {
  x: number;
  w: number;
  force: number;
  phase: number;
}

export interface Checkpoint {
  id: string;
  x: number;
  y: number;
  lit: boolean;
  glow: number;
  label?: string;
}

export interface Acorn {
  id: string;
  x: number;
  y: number;
  baseY: number;
  collected: boolean;
  bobPhase: number;
  variant?: 'acorn' | 'mango' | 'star';
}

export interface StagePalette {
  id: string;
  name: string;
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  mist: string;
  ridgeFar: string;
  ridgeMid: string;
  ridgeNear: string;
  trunk: string;
  sunRay: string;
  grassTop: string;
  grassEdge: string;
  earth: string;
  earthDark: string;
  waterTop: string;
  waterDeep: string;
  accent: string;
}

export interface StageData {
  index: number;
  name: string;
  subtitle: string;
  endless?: boolean;
  isJungle?: boolean;
  isMoon?: boolean;
  gravityScale?: number;
  backdropKey?: 'meadow' | 'jungle' | 'moon';
  palette: StagePalette;
  startX: number;
  startY: number;
  finishX: number;
  finishY: number;
  killY: number;
  platforms: Platform[];
  logs: RollingLog[];
  mushrooms: Mushroom[];
  pendulums: Pendulum[];
  animals: AnimalEntity[];
  waters: WaterZone[];
  winds: WindZone[];
  checkpoints: Checkpoint[];
  acorns: Acorn[];
}

export interface HudSnapshot {
  phase: GamePhase;
  stageIndex: number;
  stageName: string;
  stageSubtitle: string;
  isEndless: boolean;
  isMoon: boolean;
  isJungle: boolean;
  distance: number;
  bestDistance: number;
  acorns: number;
  totalAcorns: number;
  progress: number;
  checkpointReached: boolean;
  hasCheckpoint: boolean;
  muted: boolean;
  stepCount: number;
  wipeoutReason: 'fall' | 'water' | 'bonk' | 'tip' | 'croc' | null;
  toastText: string | null;
  toastKey: number;
  skinId: SkinId;
  musicTrack: MusicTrackId;
  controlMode: ControlMode;
  moonUnlocked: boolean;
  leftStickActive: boolean;
  rightStickActive: boolean;
}

export interface RagdollNode {
  x: number;
  y: number;
  oldX: number;
  oldY: number;
  radius: number;
  mass: number;
  pinned?: boolean;
}

export interface RagdollStick {
  a: number;
  b: number;
  len: number;
  stiff: number;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  alpha: number;
  gravity: number;
  rot: number;
  vrot: number;
  shape: 'circle' | 'rect' | 'leaf' | 'ring' | 'spark' | 'droplet' | 'star';
}

export interface FloatText {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}
