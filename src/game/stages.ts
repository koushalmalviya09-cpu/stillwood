import {
  Acorn,
  AnimalEntity,
  Checkpoint,
  Mushroom,
  Pendulum,
  Platform,
  RollingLog,
  StageData,
  StagePalette,
  SurfaceKind,
  WaterZone,
  WindZone,
} from './types';

export const PALETTES: Record<string, StagePalette> = {
  meadow: {
    id: 'meadow',
    name: 'Morning Meadow',
    skyTop: '#6E9491',
    skyMid: '#C7CFBB',
    skyHorizon: '#F4CE9F',
    mist: 'rgba(250, 238, 214, 0.42)',
    ridgeFar: '#8DA39A',
    ridgeMid: '#567568',
    ridgeNear: '#2E4A3E',
    trunk: '#E6DEC8',
    sunRay: 'rgba(255, 240, 198, 0.14)',
    grassTop: '#6C8C4E',
    grassEdge: '#4D6B36',
    earth: '#7A5B40',
    earthDark: '#4B3726',
    waterTop: '#5E9CA3',
    waterDeep: '#2C5C68',
    accent: '#B84A27',
  },
  river: {
    id: 'river',
    name: 'River Crossing',
    skyTop: '#547D8C',
    skyMid: '#A9C4C2',
    skyHorizon: '#EED9B8',
    mist: 'rgba(232, 244, 242, 0.36)',
    ridgeFar: '#78989D',
    ridgeMid: '#496E72',
    ridgeNear: '#254446',
    trunk: '#DED8C7',
    sunRay: 'rgba(255, 248, 224, 0.12)',
    grassTop: '#5B845B',
    grassEdge: '#3F6342',
    earth: '#6C5949',
    earthDark: '#41352B',
    waterTop: '#4A96A8',
    waterDeep: '#1E4E63',
    accent: '#C46A28',
  },
  ridge: {
    id: 'ridge',
    name: 'Windmill Ridge',
    skyTop: '#4F6778',
    skyMid: '#B5A89C',
    skyHorizon: '#F0B683',
    mist: 'rgba(247, 214, 182, 0.34)',
    ridgeFar: '#868082',
    ridgeMid: '#595756',
    ridgeNear: '#333B36',
    trunk: '#E2D4BC',
    sunRay: 'rgba(255, 212, 156, 0.15)',
    grassTop: '#968B46',
    grassEdge: '#6E6630',
    earth: '#73533C',
    earthDark: '#453123',
    waterTop: '#4F7A8C',
    waterDeep: '#243F4F',
    accent: '#B84A27',
  },
  hollow: {
    id: 'hollow',
    name: 'Briar Hollow',
    skyTop: '#334C4A',
    skyMid: '#5C7B6E',
    skyHorizon: '#C9B58C',
    mist: 'rgba(218, 226, 198, 0.28)',
    ridgeFar: '#546F65',
    ridgeMid: '#375046',
    ridgeNear: '#1E312B',
    trunk: '#CFC7B2',
    sunRay: 'rgba(242, 232, 178, 0.12)',
    grassTop: '#56784C',
    grassEdge: '#395432',
    earth: '#5D4838',
    earthDark: '#36291F',
    waterTop: '#3D787D',
    waterDeep: '#1A3B42',
    accent: '#C44732',
  },
  summit: {
    id: 'summit',
    name: 'Alpine Summit',
    skyTop: '#3D5F75',
    skyMid: '#8FAEC0',
    skyHorizon: '#E8E4DC',
    mist: 'rgba(240, 246, 250, 0.38)',
    ridgeFar: '#7E98AB',
    ridgeMid: '#4E6675',
    ridgeNear: '#2B3E4A',
    trunk: '#DCDAD0',
    sunRay: 'rgba(255, 250, 235, 0.14)',
    grassTop: '#6C8B84',
    grassEdge: '#4B6963',
    earth: '#596169',
    earthDark: '#343B42',
    waterTop: '#5E9BB5',
    waterDeep: '#254C61',
    accent: '#B84A27',
  },
  jungle: {
    id: 'jungle',
    name: 'Jungle Canopy',
    skyTop: '#244A3D',
    skyMid: '#5D8F6B',
    skyHorizon: '#E8D59B',
    mist: 'rgba(216, 240, 206, 0.32)',
    ridgeFar: '#3F6E56',
    ridgeMid: '#264D3B',
    ridgeNear: '#152F23',
    trunk: '#4E3924',
    sunRay: 'rgba(255, 236, 168, 0.18)',
    grassTop: '#4A8C43',
    grassEdge: '#2D6129',
    earth: '#5E4229',
    earthDark: '#362415',
    waterTop: '#358C7D',
    waterDeep: '#174A44',
    accent: '#E07B2D',
  },
  moon: {
    id: 'moon',
    name: 'Lunar Horizon',
    skyTop: '#0B1324',
    skyMid: '#182942',
    skyHorizon: '#31526B',
    mist: 'rgba(120, 208, 224, 0.16)',
    ridgeFar: '#3B4D61',
    ridgeMid: '#2B3A4A',
    ridgeNear: '#1D2836',
    trunk: '#7CA3B8',
    sunRay: 'rgba(148, 232, 245, 0.12)',
    grassTop: '#B8CDD8',
    grassEdge: '#7D96A6',
    earth: '#4A5B6B',
    earthDark: '#232F3B',
    waterTop: '#3296A8',
    waterDeep: '#133C4D',
    accent: '#57D6CE',
  },
};

class StageBuilder {
  private seq = 0;
  platforms: Platform[] = [];
  logs: RollingLog[] = [];
  mushrooms: Mushroom[] = [];
  pendulums: Pendulum[] = [];
  animals: AnimalEntity[] = [];
  waters: WaterZone[] = [];
  winds: WindZone[] = [];
  checkpoints: Checkpoint[] = [];
  acorns: Acorn[] = [];

  private nextId(prefix: string): string {
    return `${prefix}_${this.seq++}`;
  }

  plat(
    x: number,
    y: number,
    w: number,
    h: number,
    kind: SurfaceKind,
    extra: Partial<Platform> = {}
  ): Platform {
    const p: Platform = {
      id: this.nextId('p'),
      x,
      y,
      w,
      h,
      kind,
      baseX: x,
      baseY: y,
      angle: 0,
      angVel: 0,
      maxAngle: kind === 'seesaw' ? 0.36 : 0,
      dip: 0,
      dipVel: 0,
      crumbleTimer: 0,
      triggered: false,
      fallen: false,
      fallVelY: 0,
      ...extra,
    };
    this.platforms.push(p);
    return p;
  }

  log(
    x: number,
    y: number,
    radius = 40,
    baseSpin = 0.7,
    kind: RollingLog['kind'] = 'log'
  ): void {
    this.logs.push({
      id: this.nextId('log'),
      x,
      y,
      radius,
      angle: 0,
      angVel: baseSpin,
      baseSpin,
      kind,
    });
  }

  mushroom(
    x: number,
    y: number,
    radius = 38,
    bouncePower = 720,
    variant: Mushroom['variant'] = 'red'
  ): void {
    this.mushrooms.push({
      id: this.nextId('shroom'),
      x,
      y,
      radius,
      bouncePower,
      compress: 0,
      compressVel: 0,
      variant,
    });
  }

  pendulum(
    pivotX: number,
    pivotY: number,
    length: number,
    bobRadius = 26,
    maxAngle = 0.62,
    speed = 1.65,
    phase = 0,
    variant: Pendulum['variant'] = 'pinecone'
  ): void {
    this.pendulums.push({
      id: this.nextId('pend'),
      pivotX,
      pivotY,
      length,
      bobRadius,
      maxAngle,
      speed,
      phase,
      angle: 0,
      bobX: pivotX,
      bobY: pivotY + length,
      variant,
    });
  }

  animal(
    kind: AnimalEntity['kind'],
    x: number,
    y: number,
    patrolW: number,
    speed: number,
    color = '#F4A236',
    hazard = false
  ): void {
    this.animals.push({
      id: this.nextId('ani'),
      kind,
      x,
      y,
      baseX: x,
      baseY: y,
      patrolW,
      speed,
      phase: Math.random() * Math.PI * 2,
      dir: 1,
      color,
      hazard,
    });
  }

  water(x: number, y: number, w: number, h = 420): void {
    this.waters.push({ x, y, w, h });
  }

  wind(x: number, w: number, force: number, phase = 0): void {
    this.winds.push({ x, w, force, phase });
  }

  checkpoint(x: number, y: number, label?: string): void {
    this.checkpoints.push({
      id: this.nextId('cp'),
      x,
      y,
      lit: false,
      glow: 0,
      label,
    });
  }

  acorn(x: number, y: number, variant: Acorn['variant'] = 'acorn'): void {
    this.acorns.push({
      id: this.nextId('ac'),
      x,
      y,
      baseY: y,
      collected: false,
      bobPhase: Math.random() * Math.PI * 2,
      variant,
    });
  }

  acornArc(
    cx: number,
    cy: number,
    span: number,
    height: number,
    count = 3,
    variant: Acorn['variant'] = 'acorn'
  ): void {
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      const x = cx - span / 2 + t * span;
      const y = cy - Math.sin(t * Math.PI) * height;
      this.acorn(x, y, variant);
    }
  }
}

export interface StageMeta {
  index: number;
  name: string;
  shortLabel: string;
  subtitle: string;
  endless?: boolean;
  isJungle?: boolean;
  isMoon?: boolean;
}

export const STAGE_META: StageMeta[] = [
  { index: 0, name: 'Morning Meadow', shortLabel: 'Meadow', subtitle: 'Steps, slopes & birch bridges' },
  { index: 1, name: 'River Crossing', shortLabel: 'River', subtitle: 'Bobbing rafts & mossy stones' },
  { index: 2, name: 'Windmill Ridge', shortLabel: 'Ridge', subtitle: 'Seesaws, gusts & crumbling planks' },
  { index: 3, name: 'Briar Hollow', shortLabel: 'Hollow', subtitle: 'Spinning logs & pendulums' },
  { index: 4, name: 'Alpine Summit', shortLabel: 'Endless', subtitle: 'Endless mountain ridge', endless: true },
  { index: 5, name: 'Jungle Canopy', shortLabel: 'Jungle', subtitle: 'Toucans, monkeys, crocs & bamboo', isJungle: true },
  { index: 6, name: 'Lunar Horizon', shortLabel: 'Moon', subtitle: 'Low-gravity Earthrise · Star geysers', isMoon: true },
];

export function buildStage(index: number): StageData {
  const safe = Math.max(0, Math.min(STAGE_META.length - 1, index));
  if (safe === 0) return buildMorningMeadow();
  if (safe === 1) return buildRiverCrossing();
  if (safe === 2) return buildWindmillRidge();
  if (safe === 3) return buildBriarHollow();
  if (safe === 4) return buildAlpineSummit();
  if (safe === 5) return buildJungleCanopy();
  return buildLunarHorizon();
}

function buildMorningMeadow(): StageData {
  const b = new StageBuilder();
  const gY = 470;

  b.plat(-220, gY, 640, 420, 'grass', { decor: 'sign_start' });
  b.acorn(500, gY - 125);
  b.plat(470, gY - 26, 200, 450, 'stone', { decor: 'fern' });
  b.plat(740, gY - 52, 210, 480, 'grass', { decor: 'flowers' });
  b.acornArc(1035, gY - 135, 130, 50, 3);
  b.plat(1020, gY - 10, 260, 28, 'wood');
  b.plat(1340, gY - 40, 280, 470, 'grass', { decor: 'flowers' });
  b.plat(1620, gY - 40, 280, 470, 'grass', { slopeY: -55 });
  b.checkpoint(1980, gY - 95, 'Glade');
  b.plat(1900, gY - 95, 300, 520, 'grass', { decor: 'fence' });
  b.plat(2270, gY - 50, 180, 480, 'stone');
  b.mushroom(2360, gY - 50, 42, 740);
  b.acornArc(2580, gY - 220, 160, 55, 3);
  b.plat(2560, gY - 135, 300, 560, 'grass', { decor: 'flowers' });
  b.plat(2935, gY - 100, 125, 520, 'stone');
  b.plat(3130, gY - 68, 125, 490, 'stone');
  b.acorn(3192, gY - 190);
  b.plat(3325, gY - 108, 130, 530, 'stone');
  b.plat(3530, gY - 108, 340, 540, 'grass', { decor: 'flowers' });
  b.water(3870, gY + 12, 480, 420);
  b.plat(3945, gY - 82, 160, 28, 'raft');
  b.acorn(4025, gY - 205);
  b.plat(4175, gY - 76, 150, 28, 'raft');
  b.plat(4360, gY - 98, 480, 540, 'grass', { decor: 'fence' });
  b.acornArc(4540, gY - 230, 140, 36, 3);

  b.animal('butterfly', 520, gY - 170, 90, 1.3, '#F4C14E');
  b.animal('butterfly', 1480, gY - 190, 110, 1.1, '#FAF0DA');

  return {
    index: 0,
    name: 'Morning Meadow',
    subtitle: 'Steps, slopes & birch bridges',
    backdropKey: 'meadow',
    palette: PALETTES.meadow,
    startX: 160,
    startY: gY,
    finishX: 4680,
    finishY: gY - 98,
    killY: gY + 340,
    platforms: b.platforms,
    logs: b.logs,
    mushrooms: b.mushrooms,
    pendulums: b.pendulums,
    animals: b.animals,
    waters: b.waters,
    winds: b.winds,
    checkpoints: b.checkpoints,
    acorns: b.acorns,
  };
}

function buildRiverCrossing(): StageData {
  const b = new StageBuilder();
  const gY = 470;

  b.plat(-220, gY, 540, 420, 'grass', { decor: 'sign_start' });
  b.water(320, gY + 46, 1660, 420);
  b.plat(380, gY + 18, 170, 26, 'raft');
  b.acorn(465, gY - 125);
  b.plat(615, gY - 8, 155, 26, 'raft');
  b.plat(835, gY + 16, 145, 26, 'raft', { moveAmpY: 20, moveSpeed: 1.8, movePhase: 0.4 });
  b.acornArc(1090, gY - 115, 160, 48, 3);
  b.plat(1065, gY - 34, 150, 460, 'stone', { decor: 'fern' });
  b.plat(1290, gY + 6, 145, 26, 'raft');
  b.plat(1505, gY - 18, 155, 26, 'raft', { moveAmpX: 42, moveSpeed: 1.2, movePhase: 1.1 });
  b.plat(1760, gY - 10, 145, 26, 'raft');
  b.plat(1975, gY - 40, 320, 480, 'grass', { decor: 'flowers' });
  b.checkpoint(2140, gY - 40, 'Ford');
  b.water(2295, gY + 44, 1420, 420);
  b.plat(2370, gY - 56, 200, 420, 'ice');
  b.acorn(2470, gY - 185);
  b.log(2700, gY + 6, 46, -0.55, 'moss_log');
  b.log(2865, gY + 6, 46, 0.45, 'moss_log');
  b.acorn(2785, gY - 155);
  b.plat(3005, gY - 64, 170, 450, 'stone');
  b.plat(3245, gY - 82, 165, 26, 'crumble');
  b.acorn(3330, gY - 210);
  b.plat(3475, gY - 52, 180, 26, 'raft', { moveAmpY: 24, moveSpeed: 2.0, movePhase: 0.9 });
  b.plat(3710, gY - 45, 280, 480, 'grass', { decor: 'fern' });
  b.mushroom(3870, gY - 45, 42, 760);
  b.water(3990, gY + 46, 820, 420);
  b.acornArc(4180, gY - 235, 240, 62, 3);
  b.plat(4120, gY - 115, 190, 26, 'wood');
  b.plat(4380, gY - 24, 160, 26, 'raft');
  b.plat(4610, gY - 54, 140, 26, 'raft');
  b.plat(4800, gY - 75, 480, 520, 'grass', { decor: 'fence' });

  return {
    index: 1,
    name: 'River Crossing',
    subtitle: 'Bobbing rafts & mossy stones',
    backdropKey: 'meadow',
    palette: PALETTES.river,
    startX: 150,
    startY: gY,
    finishX: 5110,
    finishY: gY - 75,
    killY: gY + 340,
    platforms: b.platforms,
    logs: b.logs,
    mushrooms: b.mushrooms,
    pendulums: b.pendulums,
    animals: b.animals,
    waters: b.waters,
    winds: b.winds,
    checkpoints: b.checkpoints,
    acorns: b.acorns,
  };
}

function buildWindmillRidge(): StageData {
  const b = new StageBuilder();
  const gY = 470;

  b.plat(-220, gY, 540, 420, 'grass', { decor: 'sign_start' });
  b.plat(400, gY - 24, 340, 24, 'seesaw');
  b.acorn(570, gY - 155);
  b.plat(810, gY - 62, 220, 500, 'stone', { decor: 'fern' });
  b.wind(1040, 960, 125, 0);
  b.plat(1090, gY - 76, 175, 24, 'crumble');
  b.plat(1320, gY - 94, 175, 24, 'crumble');
  b.acornArc(1405, gY - 220, 170, 52, 3);
  b.plat(1555, gY - 112, 175, 24, 'crumble');
  b.plat(1800, gY - 112, 310, 550, 'grass', { decor: 'flowers' });
  b.checkpoint(1970, gY - 112, 'Ridge');
  b.wind(2180, 1180, -110, 1.4);
  b.plat(2180, gY - 135, 110, 570, 'stone');
  b.plat(2360, gY - 165, 110, 600, 'stone');
  b.acorn(2415, gY - 295);
  b.plat(2540, gY - 135, 110, 570, 'stone');
  b.plat(2720, gY - 110, 320, 24, 'seesaw');
  b.acornArc(2880, gY - 235, 150, 42, 3);
  b.plat(3110, gY - 120, 220, 560, 'grass', { decor: 'fern' });
  b.plat(3405, gY - 110, 180, 26, 'moving', { moveAmpY: 62, moveSpeed: 1.5, movePhase: 0 });
  b.plat(3675, gY - 160, 180, 26, 'moving', { moveAmpX: 55, moveSpeed: 1.1, movePhase: 1.2 });
  b.acorn(3765, gY - 285);
  b.plat(3960, gY - 120, 200, 560, 'stone');
  b.mushroom(4060, gY - 120, 42, 790);
  b.acornArc(4280, gY - 305, 170, 58, 3);
  b.plat(4270, gY - 190, 270, 24, 'seesaw');
  b.plat(4615, gY - 150, 250, 24, 'crumble');
  b.plat(4935, gY - 150, 480, 590, 'grass', { decor: 'fence' });

  return {
    index: 2,
    name: 'Windmill Ridge',
    subtitle: 'Seesaws, gusts & crumbling planks',
    backdropKey: 'meadow',
    palette: PALETTES.ridge,
    startX: 150,
    startY: gY,
    finishX: 5240,
    finishY: gY - 150,
    killY: gY + 340,
    platforms: b.platforms,
    logs: b.logs,
    mushrooms: b.mushrooms,
    pendulums: b.pendulums,
    animals: b.animals,
    waters: b.waters,
    winds: b.winds,
    checkpoints: b.checkpoints,
    acorns: b.acorns,
  };
}

function buildBriarHollow(): StageData {
  const b = new StageBuilder();
  const gY = 470;

  b.plat(-220, gY, 540, 420, 'grass', { decor: 'sign_start' });
  b.water(320, gY + 95, 1280, 380);
  b.plat(390, gY - 16, 150, 420, 'stone');
  b.log(635, gY - 6, 48, 0.85, 'log');
  b.acorn(635, gY - 165);
  b.log(805, gY - 14, 48, -0.75, 'moss_log');
  b.plat(940, gY - 52, 160, 460, 'stone');
  b.pendulum(1020, gY - 385, 225, 26, 0.58, 1.8, 0);
  b.log(1225, gY - 8, 50, 0.9, 'log');
  b.acorn(1225, gY - 170);
  b.plat(1365, gY - 36, 175, 24, 'crumble');
  b.plat(1600, gY - 46, 320, 500, 'grass', { decor: 'flowers' });
  b.checkpoint(1760, gY - 46, 'Hollow');
  b.plat(1990, gY - 46, 160, 500, 'stone');
  b.mushroom(2070, gY - 46, 42, 770);
  b.acornArc(2265, gY - 265, 160, 55, 3);
  b.plat(2310, gY - 110, 170, 540, 'stone');
  b.mushroom(2395, gY - 110, 42, 810);
  b.pendulum(2605, gY - 495, 240, 26, 0.6, 1.9, 1.1);
  b.plat(2650, gY - 170, 260, 600, 'ice');
  b.acorn(2780, gY - 305);
  b.plat(2985, gY - 150, 320, 24, 'seesaw');
  b.plat(3380, gY - 150, 240, 580, 'ice');
  b.pendulum(3500, gY - 485, 225, 26, 0.62, 1.75, 0.5);
  b.plat(3690, gY - 135, 170, 24, 'moving', { moveAmpY: 66, moveSpeed: 1.65, movePhase: 0.4 });
  b.acornArc(3950, gY - 255, 150, 42, 3);
  b.plat(3940, gY - 120, 180, 24, 'crumble');
  b.log(4220, gY - 112, 48, 0.95, 'log');
  b.plat(4365, gY - 126, 175, 24, 'crumble');
  b.plat(4615, gY - 110, 180, 24, 'seesaw');
  b.plat(4870, gY - 118, 520, 560, 'grass', { decor: 'fence' });

  return {
    index: 3,
    name: 'Briar Hollow',
    subtitle: 'Spinning logs, springs & pendulums',
    backdropKey: 'meadow',
    palette: PALETTES.hollow,
    startX: 150,
    startY: gY,
    finishX: 5210,
    finishY: gY - 118,
    killY: gY + 350,
    platforms: b.platforms,
    logs: b.logs,
    mushrooms: b.mushrooms,
    pendulums: b.pendulums,
    animals: b.animals,
    waters: b.waters,
    winds: b.winds,
    checkpoints: b.checkpoints,
    acorns: b.acorns,
  };
}

function buildAlpineSummit(): StageData {
  const b = new StageBuilder();
  const gY = 470;
  b.plat(-220, gY, 560, 440, 'grass', { decor: 'sign_start' });

  const stage: StageData = {
    index: 4,
    name: 'Alpine Summit',
    subtitle: 'Endless mountain ridge',
    endless: true,
    backdropKey: 'meadow',
    palette: PALETTES.summit,
    startX: 150,
    startY: gY,
    finishX: 999999,
    finishY: gY,
    killY: gY + 380,
    platforms: b.platforms,
    logs: b.logs,
    mushrooms: b.mushrooms,
    pendulums: b.pendulums,
    animals: b.animals,
    waters: b.waters,
    winds: b.winds,
    checkpoints: b.checkpoints,
    acorns: b.acorns,
  };

  let cursorX = 340;
  let cursorY = gY;
  for (let i = 0; i < 6; i++) {
    const next = appendEndlessChunk(stage, cursorX, cursorY, i);
    cursorX = next.x;
    cursorY = next.y;
  }
  return stage;
}

function buildJungleCanopy(): StageData {
  const b = new StageBuilder();
  const gY = 470;

  // Lush starting terrace with palms & toucan greeting
  b.plat(-220, gY, 560, 460, 'jungle_stone', { decor: 'palm' });
  b.animal('toucan', 420, gY - 220, 260, 0.72, '#F4A236');
  b.animal('butterfly', 250, gY - 140, 80, 1.5, '#F26C8A');
  b.animal('butterfly', 690, gY - 180, 110, 1.3, '#F9D65C');

  // Croc-patrolled emerald river + bamboo logs + lotus bounce pads
  b.water(340, gY + 48, 1780, 440);
  b.animal('croc', 760, gY + 52, 230, 0.58, '#3B6E41', true);
  b.animal('croc', 1520, gY + 52, 250, 0.68, '#3B6E41', true);

  b.plat(410, gY - 8, 165, 26, 'bamboo');
  b.acorn(490, gY - 145, 'mango');
  b.plat(650, gY - 30, 165, 26, 'raft');
  b.log(920, gY + 6, 48, 0.62, 'bamboo_log');
  b.acornArc(1090, gY - 155, 160, 50, 3, 'mango');
  b.plat(1065, gY - 36, 190, 480, 'jungle_stone', { decor: 'fern' });
  b.mushroom(1160, gY - 36, 44, 780, 'lotus');
  b.pendulum(1375, gY - 410, 225, 26, 0.62, 1.75, 0.3, 'monkey');
  b.plat(1425, gY - 84, 170, 26, 'bamboo');
  b.plat(1675, gY - 36, 170, 26, 'raft', { moveAmpY: 22, moveSpeed: 1.7, movePhase: 0.7 });
  b.log(1950, gY + 4, 48, -0.58, 'bamboo_log');

  // Mid-canopy temple checkpoint
  b.plat(2100, gY - 65, 360, 540, 'jungle_stone', { decor: 'palm' });
  b.checkpoint(2280, gY - 65, 'Temple');
  b.animal('toucan', 2520, gY - 265, 320, 0.65, '#3BB4A8');
  b.animal('monkey_perch', 2200, gY - 210, 0, 1.8, '#8B5A2B');

  // High vine swing run with monkeys & crumbling bamboo
  b.plat(2535, gY - 80, 175, 24, 'crumble');
  b.acorn(2620, gY - 215, 'mango');
  b.pendulum(2820, gY - 455, 235, 26, 0.66, 1.85, 1.2, 'monkey');
  b.plat(2790, gY - 108, 175, 24, 'bamboo');
  b.plat(3040, gY - 110, 320, 24, 'seesaw');
  b.acornArc(3200, gY - 245, 160, 48, 3, 'mango');
  b.animal('butterfly', 3160, gY - 220, 100, 1.4, '#5CE1E6');

  // Lower lagoon with giant lotus chain & crocs
  b.water(3430, gY + 38, 1340, 440);
  b.animal('croc', 3850, gY + 42, 240, 0.75, '#34613A', true);
  b.animal('croc', 4420, gY + 42, 210, 0.62, '#34613A', true);
  b.plat(3430, gY - 96, 180, 560, 'jungle_stone');
  b.mushroom(3520, gY - 96, 44, 790, 'lotus');
  b.plat(3730, gY - 42, 165, 26, 'raft');
  b.mushroom(3812, gY - 42, 42, 810, 'lotus');
  b.acornArc(4050, gY - 265, 220, 62, 3, 'mango');
  b.plat(4035, gY - 115, 190, 26, 'bamboo', { moveAmpY: 44, moveSpeed: 1.5, movePhase: 0.2 });
  b.pendulum(4365, gY - 475, 235, 26, 0.58, 1.8, 0.6, 'monkey');
  b.log(4410, gY - 10, 48, 0.85, 'bamboo_log');
  b.plat(4545, gY - 56, 165, 26, 'raft');
  b.animal('toucan', 4750, gY - 270, 280, 0.78, '#F26B3A');

  // Golden Canopy Summit Temple
  b.plat(4770, gY - 82, 520, 560, 'jungle_stone', { decor: 'palm' });
  b.acornArc(4940, gY - 215, 140, 38, 3, 'mango');

  return {
    index: 5,
    name: 'Jungle Canopy',
    subtitle: 'Toucans, monkeys, crocs & bamboo',
    isJungle: true,
    backdropKey: 'jungle',
    palette: PALETTES.jungle,
    startX: 150,
    startY: gY,
    finishX: 5110,
    finishY: gY - 82,
    killY: gY + 360,
    platforms: b.platforms,
    logs: b.logs,
    mushrooms: b.mushrooms,
    pendulums: b.pendulums,
    animals: b.animals,
    waters: b.waters,
    winds: b.winds,
    checkpoints: b.checkpoints,
    acorns: b.acorns,
  };
}

function buildLunarHorizon(): StageData {
  const b = new StageBuilder();
  const gY = 470;

  // Lunar Base Launchpad with Rover silhouette
  b.plat(-240, gY, 640, 460, 'moon_rock', { decor: 'rover' });
  b.acornArc(495, gY - 155, 160, 58, 3, 'star');

  // Low-gravity soaring stepping craters
  b.plat(475, gY - 38, 190, 500, 'moon_rock', { decor: 'crystal' });
  b.plat(790, gY - 92, 180, 30, 'moon_float', { moveAmpY: 36, moveSpeed: 1.0, movePhase: 0 });
  b.acorn(880, gY - 260, 'star');
  b.plat(1090, gY - 64, 190, 520, 'moon_rock');

  // First Anti-Gravity Crystal Geyser! (massive dreamy low-G vault!)
  b.mushroom(1185, gY - 64, 46, 520, 'geyser');
  b.acornArc(1505, gY - 340, 310, 95, 4, 'star');
  b.plat(1490, gY - 170, 210, 30, 'moon_float');
  b.plat(1820, gY - 140, 190, 30, 'moon_float', { moveAmpX: 55, moveSpeed: 0.9, movePhase: 1.1 });

  // Mid-crater Beacon Checkpoint
  b.plat(2125, gY - 110, 340, 580, 'moon_rock', { decor: 'crystal' });
  b.checkpoint(2295, gY - 110, 'Sea of Calm');

  // Orbital core logs & swinging zero-G ring pendulum
  b.log(2600, gY - 90, 50, 0.55, 'moon_core');
  b.acorn(2600, gY - 265, 'star');
  b.pendulum(2840, gY - 510, 235, 28, 0.72, 1.25, 0.2, 'orbit');
  b.plat(2870, gY - 115, 200, 30, 'moon_float');
  b.log(3210, gY - 105, 50, -0.5, 'moon_core');
  b.acornArc(3385, gY - 285, 190, 62, 3, 'star');

  // Seesaw asteroid bridge & double crystal geyser flight
  b.plat(3375, gY - 125, 340, 24, 'seesaw');
  b.plat(3835, gY - 140, 190, 580, 'moon_rock', { decor: 'crystal' });
  b.mushroom(3930, gY - 140, 46, 550, 'geyser');
  b.pendulum(4215, gY - 565, 240, 28, 0.65, 1.35, 1.0, 'orbit');
  b.acornArc(4280, gY - 410, 290, 88, 4, 'star');
  b.plat(4310, gY - 210, 190, 30, 'moon_float');
  b.mushroom(4405, gY - 210, 44, 520, 'geyser');
  b.plat(4690, gY - 200, 180, 30, 'moon_float', { moveAmpY: 46, moveSpeed: 1.15, movePhase: 0.6 });

  // Grand Earthrise Observatory Summit
  b.plat(4985, gY - 180, 540, 650, 'moon_rock', { decor: 'rover' });
  b.acornArc(5165, gY - 340, 170, 50, 3, 'star');

  return {
    index: 6,
    name: 'Lunar Horizon',
    subtitle: 'Low-gravity Earthrise · Star geysers',
    isMoon: true,
    gravityScale: 0.34,
    backdropKey: 'moon',
    palette: PALETTES.moon,
    startX: 140,
    startY: gY,
    finishX: 5340,
    finishY: gY - 180,
    killY: gY + 460,
    platforms: b.platforms,
    logs: b.logs,
    mushrooms: b.mushrooms,
    pendulums: b.pendulums,
    animals: b.animals,
    waters: b.waters,
    winds: b.winds,
    checkpoints: b.checkpoints,
    acorns: b.acorns,
  };
}

export function appendEndlessChunk(
  stage: StageData,
  startX: number,
  startY: number,
  chunkIndex: number
): { x: number; y: number } {
  const b = new StageBuilder();
  const diff = Math.min(1, chunkIndex / 14);
  const pattern = chunkIndex === 0 ? 0 : Math.floor(Math.random() * 6);
  let x = startX;
  let y = Math.max(250, Math.min(520, startY));

  if (pattern === 0) {
    const gap = 72 + Math.floor(diff * 26);
    b.plat(x + gap, y - 22, 165 - diff * 35, 520, 'stone', { decor: 'fern' });
    b.acornArc(x + gap + 80, y - 150, 120, 42, 3);
    x += gap + (165 - diff * 35);
    b.plat(x + gap, y - 48, 150 - diff * 30, 540, 'ice');
    x += gap + (150 - diff * 30);
    b.plat(x + gap, y - 20, 190, 520, 'grass', { decor: 'flowers' });
    x += gap + 190;
    y -= 20;
  } else if (pattern === 1) {
    b.plat(x + 78, y - 12, 310, 24, 'seesaw');
    b.acorn(x + 230, y - 145);
    x += 78 + 310;
    b.plat(x + 74, y - 28, 165, 24, 'crumble');
    x += 74 + 165;
    b.plat(x + 74, y - 20, 200, 520, 'stone');
    x += 74 + 200;
    y -= 20;
  } else if (pattern === 2) {
    const riverStart = x + 10;
    const riverW = 720;
    b.water(riverStart, y + 48, riverW, 420);
    b.plat(riverStart + 58, y + 6, 150, 26, 'raft');
    b.acorn(riverStart + 132, y - 130);
    b.plat(riverStart + 275, y - 14, 145, 26, 'raft', {
      moveAmpY: 16 + diff * 18,
      moveSpeed: 1.7 + diff * 0.5,
      movePhase: chunkIndex,
    });
    b.plat(riverStart + 490, y + 4, 150, 26, 'raft');
    b.plat(riverStart + riverW - 10, y - 24, 210, 520, 'grass', { decor: 'fern' });
    x = riverStart + riverW + 200;
    y -= 24;
  } else if (pattern === 3) {
    b.log(x + 112, y - 10, 48, (chunkIndex % 2 === 0 ? 1 : -1) * (0.72 + diff * 0.45), 'log');
    b.acorn(x + 112, y - 160);
    b.log(x + 286, y - 18, 46, (chunkIndex % 2 === 0 ? -1 : 1) * (0.65 + diff * 0.45), 'moss_log');
    b.plat(x + 412, y - 34, 220, 520, 'stone');
    x += 412 + 220;
    y -= 34;
  } else if (pattern === 4) {
    b.plat(x + 70, y, 165, 520, 'stone');
    b.mushroom(x + 152, y, 42, 770);
    b.acornArc(x + 350, y - 220, 140, 55, 3);
    b.pendulum(x + 365, y - 415, 215, 25, 0.55 + diff * 0.12, 1.7 + diff * 0.45, chunkIndex);
    b.plat(x + 400, y - 82, 240, 580, 'grass', { decor: 'flowers' });
    x += 400 + 240;
    y -= 82;
  } else {
    b.wind(x, 680, (chunkIndex % 2 === 0 ? 1 : -1) * (80 + diff * 65), chunkIndex * 0.7);
    b.plat(x + 75, y - 16, 170, 26, 'moving', {
      moveAmpY: 42 + diff * 30,
      moveSpeed: 1.45 + diff * 0.4,
      movePhase: 0,
    });
    b.acorn(x + 160, y - 155);
    b.plat(x + 325, y - 32, 175, 26, 'moving', {
      moveAmpX: 44,
      moveSpeed: 1.15 + diff * 0.35,
      movePhase: 1.4,
    });
    b.plat(x + 585, y - 18, 220, 520, 'ice');
    x += 585 + 220;
    y -= 18;
  }

  if (chunkIndex > 0 && chunkIndex % 2 === 0) {
    b.checkpoint(x - 105, y, `${Math.round((x - 105) / 48)}m`);
  }

  stage.platforms.push(...b.platforms);
  stage.logs.push(...b.logs);
  stage.mushrooms.push(...b.mushrooms);
  stage.pendulums.push(...b.pendulums);
  stage.animals.push(...b.animals);
  stage.waters.push(...b.waters);
  stage.winds.push(...b.winds);
  stage.checkpoints.push(...b.checkpoints);
  stage.acorns.push(...b.acorns);

  return { x, y };
}
