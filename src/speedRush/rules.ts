import { TimeOfDay, TrafficBox } from './types';

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

/**
 * Smooth Day -> Sunset -> Night cycle driven by player score.
 * Returns phase t in [0, 1) and the discrete label.
 */
export function getDayCycleState(score: number): { phase: number; label: TimeOfDay } {
  const cycleLength = 2400; // points per full 24h loop
  const phase = ((score % cycleLength) + cycleLength) % cycleLength / cycleLength;
  if (phase < 0.36) return { phase, label: 'DAY' };
  if (phase < 0.68) return { phase, label: 'SUNSET' };
  return { phase, label: 'NIGHT' };
}

/**
 * Dynamic speed & difficulty progression based on score / elapsed distance.
 */
export function computeLevel(score: number): number {
  return 1 + Math.floor(Math.max(0, score) / 600);
}

export function computeTargetSpeed(level: number, boostActive: boolean): number {
  const base = 36 + Math.min(34, (level - 1) * 4.5);
  return boostActive ? base * 1.48 : base;
}

/**
 * Effective 4D simulation time scale when Bullet-Time / Dimension Shift is active.
 */
export function getTimeScale(dimensionActive: boolean): number {
  return dimensionActive ? 0.38 : 1.0;
}

/**
 * Check AABB collision between player car and traffic vehicle, factoring player jump Y.
 */
export function checkVehicleCollision(
  playerX: number,
  playerY: number,
  playerZ: number,
  playerW: number,
  playerH: number,
  playerL: number,
  vehicle: Pick<TrafficBox, 'x' | 'z' | 'w' | 'h' | 'l'>
): boolean {
  const dx = Math.abs(playerX - vehicle.x);
  const dz = Math.abs(playerZ - vehicle.z);
  const overlapX = dx < (playerW + vehicle.w) * 0.44;
  const overlapZ = dz < (playerL + vehicle.l) * 0.45;
  const overlapY = playerY < vehicle.h * 0.85 && playerY + playerH > 0;
  return overlapX && overlapZ && overlapY;
}

/**
 * Detect thrilling near-miss overtake when passing right alongside a traffic vehicle.
 */
export function checkNearMiss(
  playerX: number,
  playerZ: number,
  playerW: number,
  vehicle: TrafficBox
): boolean {
  if (vehicle.nearMissed || vehicle.hit) return false;
  // Trigger right as the front of the traffic passes behind player center
  if (vehicle.z > playerZ + 0.5 && vehicle.z < playerZ + vehicle.l * 0.65 + 2.2) {
    const dx = Math.abs(playerX - vehicle.x);
    const minHitX = (playerW + vehicle.w) * 0.44;
    const nearWindowX = minHitX + 2.15;
    if (dx >= minHitX && dx <= nearWindowX) {
      return true;
    }
  }
  return false;
}

/**
 * Score award scaling with active combo multiplier.
 */
export function scoreWithCombo(basePoints: number, combo: number, dimensionActive: boolean): number {
  const mult = Math.max(1, Math.min(8, combo));
  return Math.round(basePoints * mult * (dimensionActive ? 1.5 : 1));
}

export function triggerHaptic(pattern: number | number[]): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
    if (ua && !ua.hasBeenActive) return;
    try {
      navigator.vibrate(pattern);
    } catch {
      // ignore unsupported vibration errors
    }
  }
}
