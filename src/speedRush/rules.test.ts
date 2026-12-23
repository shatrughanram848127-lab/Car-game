import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkNearMiss,
  checkVehicleCollision,
  computeLevel,
  computeTargetSpeed,
  getDayCycleState,
  getTimeScale,
  scoreWithCombo,
} from './rules';

test('Day-Sunset-Night cycle transitions cleanly with score', () => {
  assert.equal(getDayCycleState(0).label, 'DAY');
  assert.equal(getDayCycleState(1100).label, 'SUNSET');
  assert.equal(getDayCycleState(2000).label, 'NIGHT');
  assert.equal(getDayCycleState(2500).label, 'DAY'); // wraps smoothly
});

test('4D Bullet-Time slows simulation time scale and boosts score multiplier', () => {
  assert.equal(getTimeScale(false), 1);
  assert.ok(getTimeScale(true) < 0.5);
  assert.ok(scoreWithCombo(50, 3, true) > scoreWithCombo(50, 3, false));
});

test('Level and highway speed scale smoothly with progression', () => {
  assert.equal(computeLevel(0), 1);
  assert.equal(computeLevel(1200), 3);
  assert.ok(computeTargetSpeed(4, false) > computeTargetSpeed(1, false));
  assert.ok(computeTargetSpeed(2, true) > computeTargetSpeed(2, false));
});

test('Jump clears low autos but cannot clear tall highway buses', () => {
  const auto = { x: 0, z: 0, w: 1.55, h: 1.75, l: 2.8 };
  const bus = { x: 0, z: 0, w: 2.55, h: 3.05, l: 8.6 };
  assert.equal(checkVehicleCollision(0, 0, 0, 1.9, 1.25, 4.2, auto), true);
  assert.equal(checkVehicleCollision(0, 2.1, 0, 1.9, 1.25, 4.2, auto), false);
  assert.equal(checkVehicleCollision(0, 2.1, 0, 1.9, 1.25, 4.2, bus), true);
});

test('Near-miss triggers when passing closely beside traffic without hitting', () => {
  const car = { x: 1.6, z: 2.4, w: 1.85, h: 1.48, l: 4.15, kind: 'taxi' as const, nearMissed: false, hit: false };
  // Player in adjacent lane (-1.6 -> dx = 3.2, close near-miss!)
  assert.equal(checkNearMiss(-1.2, 0, 1.9, car), true);
  // Already flagged should not double-trigger
  car.nearMissed = true;
  assert.equal(checkNearMiss(-1.2, 0, 1.9, car), false);
});
