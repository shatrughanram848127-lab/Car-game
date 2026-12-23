import {
  ACTOR_RADIUS,
  Building,
  Crate,
  GlooWall,
  SafeZone,
  Vec2,
  WeaponDef,
} from './types';

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function distSq(ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  return dx * dx + dy * dy;
}

export function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

export function normalizeAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

export interface DamageResult {
  finalDamage: number;
  isHeadshot: boolean;
  blockedByVest: number;
}

/**
 * Free Fire inspired damage calculation:
 * - Scoped shots and close shotgun bursts increase headshot odds
 * - Helmet reduces headshot multiplier damage (Lvl1: 20%, Lvl2: 32%, Lvl3: 45%)
 * - Vest reduces bodyshot damage (Lvl1: 22%, Lvl2: 36%, Lvl3: 50%)
 */
export function calculateDamage(
  weapon: WeaponDef,
  distance: number,
  isHeadshot: boolean,
  vestLevel: number,
  helmetLevel: number
): DamageResult {
  const falloffStart = weapon.range * 0.48;
  let falloff = 1;
  if (distance > falloffStart && weapon.range > falloffStart) {
    const t = clamp((distance - falloffStart) / (weapon.range - falloffStart), 0, 1);
    falloff = 1 - t * (weapon.id === 'm1887' ? 0.62 : 0.34);
  }

  let raw = weapon.damage * falloff;
  if (isHeadshot) {
    const helmetMitigation = [0, 0.2, 0.32, 0.45][clamp(helmetLevel, 0, 3)];
    raw *= weapon.headshotMult * (1 - helmetMitigation * 0.55);
    const finalDamage = Math.max(8, Math.round(raw));
    return {
      finalDamage,
      isHeadshot: true,
      blockedByVest: 0,
    };
  }

  const vestMitigation = [0, 0.22, 0.36, 0.5][clamp(vestLevel, 0, 3)];
  const reduced = raw * (1 - vestMitigation);
  const finalDamage = Math.max(4, Math.round(reduced));
  return {
    finalDamage,
    isHeadshot: false,
    blockedByVest: Math.max(0, Math.round(raw - finalDamage)),
  };
}

/**
 * Returns whether point (px, py) lies outside the active blue safe zone.
 */
export function isOutsideZone(x: number, y: number, zone: Pick<SafeZone, 'currentX' | 'currentY' | 'currentR'>): boolean {
  return distSq(x, y, zone.currentX, zone.currentY) > zone.currentR * zone.currentR;
}

/**
 * Advances the Free Fire safe zone shrink state machine.
 */
export const ZONE_STAGES = [
  { wait: 18, shrink: 22, ratio: 0.66, dps: 2 },
  { wait: 16, shrink: 20, ratio: 0.40, dps: 5 },
  { wait: 14, shrink: 18, ratio: 0.22, dps: 10 },
  { wait: 12, shrink: 16, ratio: 0.10, dps: 16 },
  { wait: 10, shrink: 14, ratio: 0.0, dps: 25 },
];

export function stepSafeZone(zone: SafeZone, dt: number, rng: () => number = Math.random): void {
  if (zone.stage >= ZONE_STAGES.length) {
    zone.currentR = Math.max(0, zone.currentR);
    return;
  }

  zone.timer -= dt;
  const spec = ZONE_STAGES[zone.stage];

  if (zone.shrinking) {
    const progress = clamp(1 - zone.timer / Math.max(0.01, zone.duration), 0, 1);
    zone.currentX = zone.startX + (zone.targetX - zone.startX) * progress;
    zone.currentY = zone.startY + (zone.targetY - zone.startY) * progress;
    zone.currentR = zone.startR + (zone.targetR - zone.startR) * progress;
    zone.dps = spec.dps;

    if (zone.timer <= 0) {
      zone.currentX = zone.targetX;
      zone.currentY = zone.targetY;
      zone.currentR = zone.targetR;
      zone.stage += 1;
      zone.shrinking = false;
      if (zone.stage < ZONE_STAGES.length) {
        const nextSpec = ZONE_STAGES[zone.stage];
        zone.startX = zone.currentX;
        zone.startY = zone.currentY;
        zone.startR = zone.currentR;
        zone.targetR = zone.currentR * (nextSpec.ratio / Math.max(0.01, spec.ratio));
        if (nextSpec.ratio === 0) zone.targetR = 0;
        const maxShift = Math.max(0, (zone.currentR - zone.targetR) * 0.6);
        const shiftAngle = rng() * Math.PI * 2;
        const shiftDist = rng() * maxShift;
        zone.targetX = zone.currentX + Math.cos(shiftAngle) * shiftDist;
        zone.targetY = zone.currentY + Math.sin(shiftAngle) * shiftDist;
        zone.duration = nextSpec.wait;
        zone.timer = nextSpec.wait;
        zone.dps = spec.dps;
      }
    }
  } else {
    if (zone.timer <= 0) {
      zone.shrinking = true;
      zone.startX = zone.currentX;
      zone.startY = zone.currentY;
      zone.startR = zone.currentR;
      zone.duration = spec.shrink;
      zone.timer = spec.shrink;
    }
  }
}

/**
 * Closest point on segment AB to point P.
 */
export function closestPointOnSegment(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  px: number,
  py: number
): Vec2 {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq < 1e-6) return { x: ax, y: ay };
  const t = clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1);
  return { x: ax + abx * t, y: ay + aby * t };
}

/**
 * Segment-vs-AABB intersection check (used for bullets hitting crates and building walls).
 */
export function segmentIntersectsAABB(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number
): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const checks: [number, number][] = [
    [-dx, x1 - minX],
    [dx, maxX - x1],
    [-dy, y1 - minY],
    [dy, maxY - y1],
  ];
  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-8) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return t0 <= t1;
}

/**
 * Builds the 4 solid wall rectangles of a building with an open doorway on doorSide.
 */
export function getBuildingWalls(b: Building): Array<{ minX: number; minY: number; maxX: number; maxY: number }> {
  const t = 12; // wall thickness
  const hw = b.w / 2;
  const hh = b.h / 2;
  const x0 = b.x - hw;
  const y0 = b.y - hh;
  const x1 = b.x + hw;
  const y1 = b.y + hh;
  const dw = b.doorWidth;
  const walls: Array<{ minX: number; minY: number; maxX: number; maxY: number }> = [];

  // North wall
  if (b.doorSide === 'north') {
    const gap = Math.max(20, (b.w - dw) / 2);
    walls.push({ minX: x0, minY: y0, maxX: x0 + gap, maxY: y0 + t });
    walls.push({ minX: x1 - gap, minY: y0, maxX: x1, maxY: y0 + t });
  } else {
    walls.push({ minX: x0, minY: y0, maxX: x1, maxY: y0 + t });
  }

  // South wall
  if (b.doorSide === 'south') {
    const gap = Math.max(20, (b.w - dw) / 2);
    walls.push({ minX: x0, minY: y1 - t, maxX: x0 + gap, maxY: y1 });
    walls.push({ minX: x1 - gap, minY: y1 - t, maxX: x1, maxY: y1 });
  } else {
    walls.push({ minX: x0, minY: y1 - t, maxX: x1, maxY: y1 });
  }

  // West wall
  if (b.doorSide === 'west') {
    const gap = Math.max(20, (b.h - dw) / 2);
    walls.push({ minX: x0, minY: y0, maxX: x0 + t, maxY: y0 + gap });
    walls.push({ minX: x0, minY: y1 - gap, maxX: x0 + t, maxY: y1 });
  } else {
    walls.push({ minX: x0, minY: y0, maxX: x0 + t, maxY: y1 });
  }

  // East wall
  if (b.doorSide === 'east') {
    const gap = Math.max(20, (b.h - dw) / 2);
    walls.push({ minX: x1 - t, minY: y0, maxX: x1, maxY: y0 + gap });
    walls.push({ minX: x1 - t, minY: y1 - gap, maxX: x1, maxY: y1 });
  } else {
    walls.push({ minX: x1 - t, minY: y0, maxX: x1, maxY: y1 });
  }

  return walls;
}

/**
 * Push a circle out of an axis-aligned rectangle.
 */
export function resolveCircleAABB(
  cx: number,
  cy: number,
  radius: number,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number
): Vec2 {
  const closestX = clamp(cx, minX, maxX);
  const closestY = clamp(cy, minY, maxY);
  const dx = cx - closestX;
  const dy = cy - closestY;
  const dSq = dx * dx + dy * dy;
  if (dSq >= radius * radius) return { x: cx, y: cy };

  if (dSq > 1e-6) {
    const d = Math.sqrt(dSq);
    const push = radius - d;
    return { x: cx + (dx / d) * push, y: cy + (dy / d) * push };
  }

  // Center is inside the box; push out along shortest axis
  const left = cx - minX;
  const right = maxX - cx;
  const top = cy - minY;
  const bottom = maxY - cy;
  const m = Math.min(left, right, top, bottom);
  if (m === left) return { x: minX - radius, y: cy };
  if (m === right) return { x: maxX + radius, y: cy };
  if (m === top) return { x: cx, y: minY - radius };
  return { x: cx, y: maxY + radius };
}

/**
 * Check if a projectile segment crosses a curved Gloo Wall shield arc.
 */
export function segmentHitsGlooWall(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  wall: Pick<GlooWall, 'x' | 'y' | 'angle' | 'radius' | 'halfArc'>
): { hit: boolean; hx: number; hy: number } {
  const steps = 6;
  const half = wall.halfArc;
  let prevX = wall.x + Math.cos(wall.angle - half) * wall.radius;
  let prevY = wall.y + Math.sin(wall.angle - half) * wall.radius;

  for (let i = 1; i <= steps; i++) {
    const a = wall.angle - half + (half * 2 * i) / steps;
    const nx = wall.x + Math.cos(a) * wall.radius;
    const ny = wall.y + Math.sin(a) * wall.radius;
    const hit = segmentIntersection(x1, y1, x2, y2, prevX, prevY, nx, ny);
    if (hit) return { hit: true, hx: hit.x, hy: hit.y };
    prevX = nx;
    prevY = ny;
  }
  return { hit: false, hx: 0, hy: 0 };
}

function segmentIntersection(
  p0x: number, p0y: number, p1x: number, p1y: number,
  p2x: number, p2y: number, p3x: number, p3y: number
): Vec2 | null {
  const s1x = p1x - p0x;
  const s1y = p1y - p0y;
  const s2x = p3x - p2x;
  const s2y = p3y - p2y;
  const denom = -s2x * s1y + s1x * s2y;
  if (Math.abs(denom) < 1e-8) return null;
  const s = (-s1y * (p0x - p2x) + s1x * (p0y - p2y)) / denom;
  const t = (s2x * (p0y - p2y) - s2y * (p0x - p2x)) / denom;
  if (s >= 0 && s <= 1 && t >= 0 && t <= 1) {
    return { x: p0x + t * s1x, y: p0y + t * s1y };
  }
  return null;
}

/**
 * Push an actor out of a curved Gloo Wall arc so players can take cover behind it without phasing through.
 */
export function resolveCircleGlooWall(
  cx: number,
  cy: number,
  radius: number,
  wall: Pick<GlooWall, 'x' | 'y' | 'angle' | 'radius' | 'halfArc'>
): Vec2 {
  const dx = cx - wall.x;
  const dy = cy - wall.y;
  const d = Math.hypot(dx, dy);
  if (d < 1e-5) return { x: cx, y: cy };
  const ang = Math.atan2(dy, dx);
  const diff = Math.abs(normalizeAngle(ang - wall.angle));
  if (diff > wall.halfArc) return { x: cx, y: cy };
  const thickness = 11 + radius;
  if (Math.abs(d - wall.radius) < thickness) {
    const pushOut = d >= wall.radius ? wall.radius + thickness : wall.radius - thickness;
    return {
      x: wall.x + (dx / d) * pushOut,
      y: wall.y + (dy / d) * pushOut,
    };
  }
  return { x: cx, y: cy };
}

/**
 * Check if an actor center is standing inside a building roof footprint.
 */
export function isInsideBuilding(x: number, y: number, b: Building, pad = 0): boolean {
  return (
    b.hasInterior &&
    x > b.x - b.w / 2 - pad &&
    x < b.x + b.w / 2 + pad &&
    y > b.y - b.h / 2 - pad &&
    y < b.y + b.h / 2 + pad
  );
}

export function crateAABB(c: Crate) {
  return {
    minX: c.x - c.w / 2,
    minY: c.y - c.h / 2,
    maxX: c.x + c.w / 2,
    maxY: c.y + c.h / 2,
  };
}

export function checkMatchOutcome(
  aliveCount: number,
  playerAlive: boolean,
  mode: 'classic' | 'training'
): 'ongoing' | 'victory' | 'defeat' {
  if (!playerAlive) return 'defeat';
  if (mode === 'classic' && aliveCount <= 1) return 'victory';
  return 'ongoing';
}

export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function actorRadiusCheck(x: number, y: number, islandRadius: number, cx: number, cy: number): Vec2 {
  const dx = x - cx;
  const dy = y - cy;
  const d = Math.hypot(dx, dy);
  const maxD = islandRadius - ACTOR_RADIUS;
  if (d > maxD && d > 1e-5) {
    return { x: cx + (dx / d) * maxD, y: cy + (dy / d) * maxD };
  }
  return { x, y };
}
