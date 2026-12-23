import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateDamage,
  checkMatchOutcome,
  getBuildingWalls,
  isOutsideZone,
  resolveCircleAABB,
  resolveCircleGlooWall,
  segmentHitsGlooWall,
  stepSafeZone,
} from './rules';
import { GLOO_HALF_ARC, GLOO_RADIUS, SafeZone, WEAPONS } from './types';

test('headshot deals more damage than bodyshot and helmet reduces it', () => {
  const body = calculateDamage(WEAPONS.ak47, 120, false, 0, 0);
  const head = calculateDamage(WEAPONS.ak47, 120, true, 0, 0);
  const headL3 = calculateDamage(WEAPONS.ak47, 120, true, 0, 3);

  assert.equal(body.isHeadshot, false);
  assert.equal(head.isHeadshot, true);
  assert.ok(head.finalDamage > body.finalDamage);
  assert.ok(headL3.finalDamage < head.finalDamage);
});

test('vest level mitigates bodyshot damage progressively', () => {
  const v0 = calculateDamage(WEAPONS.m4a1, 100, false, 0, 0);
  const v1 = calculateDamage(WEAPONS.m4a1, 100, false, 1, 0);
  const v3 = calculateDamage(WEAPONS.m4a1, 100, false, 3, 0);

  assert.ok(v1.finalDamage < v0.finalDamage);
  assert.ok(v3.finalDamage < v1.finalDamage);
  assert.ok(v3.blockedByVest > v1.blockedByVest);
});

test('Gloo Wall curved arc blocks incoming frontal bullets and lets side shots miss', () => {
  const wall = {
    x: 0,
    y: 0,
    angle: 0, // faces +X
    radius: GLOO_RADIUS,
    halfArc: GLOO_HALF_ARC,
  };
  const frontHit = segmentHitsGlooWall(120, 0, 10, 0, wall);
  const backMiss = segmentHitsGlooWall(-120, 0, -10, 0, wall);
  assert.equal(frontHit.hit, true);
  assert.ok(frontHit.hx > 40 && frontHit.hx < 65);
  assert.equal(backMiss.hit, false);
});

test('circle-GlooWall push-out prevents actors from phasing through shield', () => {
  const wall = {
    x: 0,
    y: 0,
    angle: 0,
    radius: GLOO_RADIUS,
    halfArc: GLOO_HALF_ARC,
  };
  const pushed = resolveCircleGlooWall(GLOO_RADIUS + 4, 0, 18, wall);
  assert.ok(pushed.x >= GLOO_RADIUS + 28);
});

test('safe zone shrinks properly and detects outside points', () => {
  const zone: SafeZone = {
    currentX: 500,
    currentY: 500,
    currentR: 400,
    startX: 500,
    startY: 500,
    startR: 400,
    targetX: 520,
    targetY: 500,
    targetR: 250,
    stage: 0,
    shrinking: false,
    timer: 1,
    duration: 18,
    dps: 2,
  };

  assert.equal(isOutsideZone(500, 500, zone), false);
  assert.equal(isOutsideZone(950, 500, zone), true);

  // Advance past wait timer into shrinking phase
  stepSafeZone(zone, 1.5, () => 0.5);
  assert.equal(zone.shrinking, true);

  // Advance half of shrink duration
  stepSafeZone(zone, 11, () => 0.5);
  assert.ok(zone.currentR < 400 && zone.currentR > 250);
});

test('building walls keep open doorway on doorSide', () => {
  const walls = getBuildingWalls({
    id: 'test_b',
    x: 0,
    y: 0,
    w: 160,
    h: 120,
    roofColor: '#b85037',
    wallColor: '#eee',
    doorSide: 'south',
    doorWidth: 56,
    hasInterior: true,
  });
  // 3 solid walls + 2 split walls on south side = 5 segments
  assert.equal(walls.length, 5);
  // Ensure center of south wall (x=0, y=58) is open
  const blockedDoor = walls.some((w) => 0 >= w.minX && 0 <= w.maxX && 58 >= w.minY && 58 <= w.maxY);
  assert.equal(blockedDoor, false);
});

test('circle-AABB resolves penetration cleanly', () => {
  const out = resolveCircleAABB(5, 5, 10, 0, 0, 20, 20);
  assert.ok(out.x <= -10 || out.y <= -10 || out.x >= 30 || out.y >= 30);
});

test('match outcome detects Booyah victory, defeat, and ongoing training', () => {
  assert.equal(checkMatchOutcome(1, true, 'classic'), 'victory');
  assert.equal(checkMatchOutcome(5, true, 'classic'), 'ongoing');
  assert.equal(checkMatchOutcome(4, false, 'classic'), 'defeat');
  assert.equal(checkMatchOutcome(1, true, 'training'), 'ongoing');
});
