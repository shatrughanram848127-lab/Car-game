import {
  Building,
  Compound,
  Crate,
  LootItem,
  LootType,
  RoadSegment,
  Rock,
  TRAINING_WORLD_SIZE,
  Tree,
  WORLD_SIZE,
  WorldData,
} from './types';

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let lootCounter = 1;
function makeLoot(x: number, y: number, type: LootType, level = 1, amount = 1): LootItem {
  return {
    id: `loot_${lootCounter++}`,
    x,
    y,
    type,
    level,
    amount,
    bobPhase: (lootCounter * 1.37) % (Math.PI * 2),
  };
}

export function generateClassicMap(seed = 2026): WorldData {
  const rng = mulberry32(seed);
  const size = WORLD_SIZE;
  const c = size / 2;
  const islandRadius = 1380;

  const compounds: Compound[] = [
    { name: 'Clock Tower', x: c, y: c },
    { name: 'Peak', x: c - 580, y: c - 460 },
    { name: 'Factory', x: c + 590, y: c - 420 },
    { name: 'Bimasakti', x: c - 600, y: c + 490 },
    { name: 'Mill', x: c + 600, y: c + 470 },
    { name: 'Rim Nam', x: c + 20, y: c - 820 },
    { name: 'Observatory', x: c - 20, y: c + 840 },
  ];

  const roads: RoadSegment[] = [
    {
      width: 76,
      points: [
        { x: c - 980, y: c + 20 },
        { x: c - 480, y: c - 40 },
        { x: c, y: c },
        { x: c + 520, y: c + 30 },
        { x: c + 990, y: c - 10 },
      ],
    },
    {
      width: 72,
      points: [
        { x: c + 20, y: c - 980 },
        { x: c - 10, y: c - 440 },
        { x: c, y: c },
        { x: c - 20, y: c + 470 },
        { x: c + 10, y: c + 980 },
      ],
    },
    {
      width: 58,
      points: [
        { x: c - 580, y: c - 460 },
        { x: c - 600, y: c + 490 },
        { x: c + 600, y: c + 470 },
        { x: c + 590, y: c - 420 },
        { x: c - 580, y: c - 460 },
      ],
    },
  ];

  const roofPalette = ['#b85037', '#a84731', '#355c7d', '#c46a2c', '#6a5b4d', '#9e3e33'];
  const wallPalette = ['#efe1c6', '#e6d8be', '#d8dee4', '#f2e6cf', '#dfd3c3'];
  const sides: Array<'south' | 'north' | 'east' | 'west'> = ['south', 'north', 'east', 'west'];

  const buildings: Building[] = [];
  const crates: Crate[] = [];
  const loot: LootItem[] = [];
  let bIdx = 1;
  let cIdx = 1;

  // Build Clock Tower hero compound first
  buildings.push(
    {
      id: `bld_${bIdx++}`,
      x: c - 155,
      y: c - 125,
      w: 170,
      h: 120,
      roofColor: '#b84b32',
      wallColor: '#f1e4cc',
      doorSide: 'south',
      doorWidth: 56,
      hasInterior: true,
      label: 'Clock Tower',
    },
    {
      id: `bld_${bIdx++}`,
      x: c + 165,
      y: c - 120,
      w: 155,
      h: 130,
      roofColor: '#375a7f',
      wallColor: '#e2e8ee',
      doorSide: 'west',
      doorWidth: 56,
      hasInterior: true,
    },
    {
      id: `bld_${bIdx++}`,
      x: c - 15,
      y: c + 165,
      w: 185,
      h: 118,
      roofColor: '#c46a2c',
      wallColor: '#efe1c6',
      doorSide: 'north',
      doorWidth: 62,
      hasInterior: true,
    }
  );

  // Outer compounds (2-3 houses each)
  for (let i = 1; i < compounds.length; i++) {
    const comp = compounds[i];
    const count = i <= 4 ? 3 : 2;
    for (let j = 0; j < count; j++) {
      const ang = (j / count) * Math.PI * 2 + rng() * 0.5;
      const rad = 115 + rng() * 65;
      const w = 132 + Math.floor(rng() * 58);
      const h = 104 + Math.floor(rng() * 42);
      const bx = comp.x + Math.cos(ang) * rad;
      const by = comp.y + Math.sin(ang) * rad;
      buildings.push({
        id: `bld_${bIdx++}`,
        x: bx,
        y: by,
        w,
        h,
        roofColor: roofPalette[Math.floor(rng() * roofPalette.length)],
        wallColor: wallPalette[Math.floor(rng() * wallPalette.length)],
        doorSide: sides[Math.floor(rng() * sides.length)],
        doorWidth: 56,
        hasInterior: true,
        label: j === 0 ? comp.name : undefined,
      });
    }
  }

  // Add guaranteed juicy loot inside every building + exterior crates
  for (const b of buildings) {
    const gunPool: LootType[] = ['ak47', 'm4a1', 'm1887'];
    loot.push(makeLoot(b.x - 24, b.y - 10, gunPool[Math.floor(rng() * gunPool.length)], 1, 1));
    loot.push(makeLoot(b.x + 28, b.y + 8, rng() < 0.52 ? 'medkit' : 'gloo', 1, rng() < 0.52 ? 1 : 2));
    if (rng() < 0.78) {
      const armorType: LootType = rng() < 0.5 ? 'vest' : 'helmet';
      const lvl = rng() < 0.22 ? 3 : rng() < 0.58 ? 2 : 1;
      loot.push(makeLoot(b.x + (rng() - 0.5) * 44, b.y + (rng() - 0.5) * 32, armorType, lvl, 1));
    }

    // Place 2 cover crates near compound edges
    for (let k = 0; k < 2; k++) {
      const ca = rng() * Math.PI * 2;
      const cd = Math.max(b.w, b.h) * 0.65 + 48 + rng() * 34;
      crates.push({
        id: `crate_${cIdx++}`,
        x: b.x + Math.cos(ca) * cd,
        y: b.y + Math.sin(ca) * cd,
        w: 42,
        h: 42,
        hp: 150,
        maxHp: 150,
      });
    }
  }

  // Open-field cover crates & loot pockets
  for (let i = 0; i < 24; i++) {
    const a = rng() * Math.PI * 2;
    const r = 220 + rng() * (islandRadius - 360);
    const x = c + Math.cos(a) * r;
    const y = c + Math.sin(a) * r;
    if (buildings.some((b) => Math.hypot(x - b.x, y - b.y) < 160)) continue;
    crates.push({
      id: `crate_${cIdx++}`,
      x,
      y,
      w: 44,
      h: 44,
      hp: 140,
      maxHp: 140,
    });
    if (rng() < 0.65) {
      const types: LootType[] = ['ammo', 'gloo', 'medkit', 'ak47', 'm4a1', 'm1887', 'vest'];
      const t = types[Math.floor(rng() * types.length)];
      loot.push(makeLoot(x + 36, y + 10, t, t === 'vest' ? 1 + Math.floor(rng() * 2) : 1, t === 'gloo' ? 2 : 1));
    }
  }

  // Trees (palm near beaches, lush banyan inland)
  const trees: Tree[] = [];
  const banyanTints = ['#2d6a3e', '#377a42', '#265c36', '#3d8645'];
  const palmTints = ['#3d8e46', '#4ca14e', '#317b3b'];
  for (let i = 0; i < 125; i++) {
    const a = rng() * Math.PI * 2;
    const r = 130 + Math.sqrt(rng()) * (islandRadius - 180);
    const x = c + Math.cos(a) * r;
    const y = c + Math.sin(a) * r;
    if (buildings.some((b) => Math.abs(x - b.x) < b.w * 0.68 + 44 && Math.abs(y - b.y) < b.h * 0.68 + 44)) continue;
    if (Math.abs(x - c) < 95 && Math.abs(y - c) < 95) continue;
    const isPalm = r > islandRadius - 320 || rng() < 0.34;
    trees.push({
      x,
      y,
      trunkRadius: isPalm ? 11 : 16,
      canopyRadius: isPalm ? 44 + rng() * 14 : 48 + rng() * 22,
      kind: isPalm ? 'palm' : 'banyan',
      tint: isPalm
        ? palmTints[Math.floor(rng() * palmTints.length)]
        : banyanTints[Math.floor(rng() * banyanTints.length)],
      swayOffset: rng() * Math.PI * 2,
    });
  }

  // Coastal & field boulders
  const rocks: Rock[] = [];
  const rockShades = ['#6f757b', '#7e8387', '#61676e', '#86837c'];
  for (let i = 0; i < 42; i++) {
    const a = rng() * Math.PI * 2;
    const r = 200 + rng() * (islandRadius - 150);
    const x = c + Math.cos(a) * r;
    const y = c + Math.sin(a) * r;
    if (buildings.some((b) => Math.abs(x - b.x) < b.w * 0.7 + 40 && Math.abs(y - b.y) < b.h * 0.7 + 40)) continue;
    rocks.push({
      x,
      y,
      radius: 20 + rng() * 22,
      rotation: rng() * Math.PI * 2,
      shade: rockShades[Math.floor(rng() * rockShades.length)],
    });
  }

  // Extra starter loot right near center plaza so action picks up quickly
  loot.push(
    makeLoot(c - 42, c + 12, 'ak47', 1, 1),
    makeLoot(c + 44, c - 10, 'gloo', 1, 3),
    makeLoot(c, c - 46, 'vest', 2, 1),
    makeLoot(c, c + 48, 'medkit', 1, 1)
  );

  return {
    size,
    islandRadius,
    buildings,
    crates,
    trees,
    rocks,
    roads,
    compounds,
    loot,
  };
}

export function generateTrainingMap(): WorldData {
  const size = TRAINING_WORLD_SIZE;
  const c = size / 2;
  const islandRadius = 680;

  const buildings: Building[] = [
    {
      id: 'tb_1',
      x: c - 260,
      y: c - 150,
      w: 150,
      h: 110,
      roofColor: '#375a7f',
      wallColor: '#e2e8ee',
      doorSide: 'east',
      doorWidth: 58,
      hasInterior: true,
      label: 'Armory',
    },
    {
      id: 'tb_2',
      x: c + 260,
      y: c - 150,
      w: 150,
      h: 110,
      roofColor: '#b84b32',
      wallColor: '#f1e4cc',
      doorSide: 'west',
      doorWidth: 58,
      hasInterior: true,
      label: 'Bunker',
    },
  ];

  const crates: Crate[] = [
    { id: 'tc_1', x: c - 110, y: c + 40, w: 46, h: 46, hp: 9999, maxHp: 9999 },
    { id: 'tc_2', x: c + 110, y: c + 40, w: 46, h: 46, hp: 9999, maxHp: 9999 },
    { id: 'tc_3', x: c, y: c - 180, w: 56, h: 38, hp: 9999, maxHp: 9999 },
    { id: 'tc_4', x: c - 220, y: c + 200, w: 48, h: 48, hp: 9999, maxHp: 9999 },
    { id: 'tc_5', x: c + 220, y: c + 200, w: 48, h: 48, hp: 9999, maxHp: 9999 },
  ];

  const roads: RoadSegment[] = [
    {
      width: 82,
      points: [
        { x: c - 520, y: c + 120 },
        { x: c, y: c + 120 },
        { x: c + 520, y: c + 120 },
      ],
    },
    {
      width: 68,
      points: [
        { x: c, y: c - 460 },
        { x: c, y: c + 440 },
      ],
    },
  ];

  const trees: Tree[] = [];
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const r = 510 + (i % 3) * 45;
    trees.push({
      x: c + Math.cos(a) * r,
      y: c + Math.sin(a) * r,
      trunkRadius: 12,
      canopyRadius: 46,
      kind: i % 2 === 0 ? 'palm' : 'banyan',
      tint: i % 2 === 0 ? '#3d8e46' : '#2d6a3e',
      swayOffset: i * 0.7,
    });
  }

  const rocks: Rock[] = [
    { x: c - 380, y: c + 260, radius: 28, rotation: 0.4, shade: '#6f757b' },
    { x: c + 390, y: c + 240, radius: 30, rotation: 1.2, shade: '#7e8387' },
    { x: c - 390, y: c - 310, radius: 24, rotation: 2.1, shade: '#61676e' },
    { x: c + 380, y: c - 320, radius: 26, rotation: 0.8, shade: '#86837c' },
  ];

  const loot: LootItem[] = [
    makeLoot(c - 90, c + 145, 'ak47', 1, 1),
    makeLoot(c - 30, c + 145, 'm4a1', 1, 1),
    makeLoot(c + 30, c + 145, 'm1887', 1, 1),
    makeLoot(c + 90, c + 145, 'gloo', 1, 5),
    makeLoot(c - 150, c + 145, 'vest', 3, 1),
    makeLoot(c + 150, c + 145, 'helmet', 3, 1),
    makeLoot(c, c + 205, 'medkit', 1, 2),
  ];

  return {
    size,
    islandRadius,
    buildings,
    crates,
    trees,
    rocks,
    roads,
    compounds: [{ name: 'Training Ground', x: c, y: c }],
    loot,
    trainingPads: [
      { x: c - 140, y: c + 290, label: 'GLOO +5', type: 'gloo' },
      { x: c, y: c + 290, label: 'MEDKIT +3', type: 'medkit' },
      { x: c + 140, y: c + 290, label: 'AMMO FULL', type: 'ammo' },
    ],
  };
}
