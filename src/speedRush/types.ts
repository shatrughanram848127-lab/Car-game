export type AppState = 'title' | 'playing' | 'paused' | 'gameover';
export type TimeOfDay = 'DAY' | 'SUNSET' | 'NIGHT';
export type TrafficKind = 'auto' | 'taxi' | 'sedan' | 'truck' | 'bus';
export type PickupKind = 'coin' | 'fuel' | 'shield';

export interface CarSkin {
  id: string;
  name: string;
  body: number;
  accent: number;
  swatch: string;
}

export const CAR_SKINS: CarSkin[] = [
  { id: 'saffron', name: 'Saffron GT', body: 0xf97316, accent: 0xfef08a, swatch: '#f97316' },
  { id: 'royal', name: 'Royal Blue', body: 0x0284c7, accent: 0x38bdf8, swatch: '#0284c7' },
  { id: 'emerald', name: 'Mumbai Emerald', body: 0x059669, accent: 0x6ee7b7, swatch: '#059669' },
  { id: 'crimson', name: 'Jaipur Red', body: 0xdc2626, accent: 0xfbbf24, swatch: '#dc2626' },
];

export const LANE_WIDTH = 3.2;
export const LANE_COUNT = 4;
export const LANE_CENTERS = [-4.8, -1.6, 1.6, 4.8]; // 4 highway lanes
export const ROAD_WIDTH = LANE_WIDTH * LANE_COUNT + 2.2;
export const PLAYER_Z = 0;

export const VEHICLE_DIMS: Record<TrafficKind, { w: number; h: number; l: number; speedMult: number; canJumpOver: boolean; points: number }> = {
  auto: { w: 1.55, h: 1.75, l: 2.8, speedMult: 0.56, canJumpOver: true, points: 35 },
  taxi: { w: 1.85, h: 1.48, l: 4.15, speedMult: 0.72, canJumpOver: true, points: 45 },
  sedan: { w: 1.9, h: 1.42, l: 4.35, speedMult: 0.84, canJumpOver: true, points: 55 },
  truck: { w: 2.45, h: 3.15, l: 7.4, speedMult: 0.52, canJumpOver: false, points: 80 },
  bus: { w: 2.55, h: 3.05, l: 8.6, speedMult: 0.58, canJumpOver: false, points: 90 },
};

export interface TrafficBox {
  x: number;
  z: number;
  w: number;
  h: number;
  l: number;
  kind: TrafficKind;
  nearMissed: boolean;
  hit: boolean;
}

export interface HudState {
  appState: AppState;
  score: number;
  highScore: number;
  distanceKm: number;
  speedKmh: number;
  level: number;
  coins: number;
  health: number; // 0..100
  fuel: number; // 0..100
  combo: number;
  maxCombo: number;
  nearMisses: number;
  dimensionCharge: number; // 0..100 (4D bullet-time energy)
  dimensionActive: boolean;
  boostActive: boolean;
  shieldActive: boolean;
  timeOfDay: TimeOfDay;
  muted: boolean;
  toastText: string | null;
  toastKey: number;
  skinId: string;
}
