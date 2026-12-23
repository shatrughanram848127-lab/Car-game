export type GameMode = 'classic' | 'training';
export type AppState = 'title' | 'playing' | 'paused' | 'gameover';
export type MatchPhase = 'lobby' | 'plane' | 'parachute' | 'ground';
export type WeaponId = 'ak47' | 'm4a1' | 'm1887' | 'fist';
export type LootType = 'ak47' | 'm4a1' | 'm1887' | 'medkit' | 'gloo' | 'vest' | 'helmet' | 'ammo';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  shortName: string;
  role: string;
  damage: number;
  headshotMult: number;
  fireRate: number; // shots per second
  reloadTime: number; // seconds
  magSize: number;
  pellets: number;
  spreadRad: number;
  scopeSpreadRad: number;
  range: number;
  bulletSpeed: number;
  recoilKick: number;
  color: string;
  accent: string;
  isMelee?: boolean;
  ammoPerPickup: number;
}

export const WORLD_SIZE = 3200;
export const TRAINING_WORLD_SIZE = 1600;
export const PLAYER_MAX_HP = 200;
export const PLAYER_MAX_EP = 200;
export const ACTOR_RADIUS = 18;
export const GLOO_MAX_HP = 320;
export const GLOO_RADIUS = 56;
export const GLOO_HALF_ARC = 1.05; // radians (~120 deg curved shield)
export const MEDKIT_HEAL = 75;
export const MEDKIT_CAST_TIME = 1.8;

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  ak47: {
    id: 'ak47',
    name: 'AK-47 Draco',
    shortName: 'AK-47',
    role: 'Heavy AR',
    damage: 34,
    headshotMult: 2.25,
    fireRate: 6.2,
    reloadTime: 1.9,
    magSize: 30,
    pellets: 1,
    spreadRad: 0.085,
    scopeSpreadRad: 0.025,
    range: 780,
    bulletSpeed: 1550,
    recoilKick: 6.2,
    color: '#2d2926',
    accent: '#c26d27',
    ammoPerPickup: 30,
  },
  m4a1: {
    id: 'm4a1',
    name: 'M4A1 Scorch',
    shortName: 'M4A1',
    role: 'Balanced AR',
    damage: 27,
    headshotMult: 2.15,
    fireRate: 8.6,
    reloadTime: 1.65,
    magSize: 35,
    pellets: 1,
    spreadRad: 0.055,
    scopeSpreadRad: 0.014,
    range: 860,
    bulletSpeed: 1700,
    recoilKick: 3.8,
    color: '#2b3440',
    accent: '#0ea5e9',
    ammoPerPickup: 35,
  },
  m1887: {
    id: 'm1887',
    name: 'M1887 One-Tap',
    shortName: 'M1887',
    role: 'Shotgun',
    damage: 21,
    headshotMult: 2.0,
    fireRate: 1.45,
    reloadTime: 1.75,
    magSize: 2,
    pellets: 7,
    spreadRad: 0.24,
    scopeSpreadRad: 0.14,
    range: 340,
    bulletSpeed: 1380,
    recoilKick: 12,
    color: '#3f2e24',
    accent: '#eab308',
    ammoPerPickup: 14,
  },
  fist: {
    id: 'fist',
    name: 'Combat Fist',
    shortName: 'FIST',
    role: 'Melee',
    damage: 45,
    headshotMult: 1.5,
    fireRate: 2.8,
    reloadTime: 0,
    magSize: 0,
    pellets: 1,
    spreadRad: 0.25,
    scopeSpreadRad: 0.25,
    range: 64,
    bulletSpeed: 0,
    recoilKick: 3,
    color: '#f59e0b',
    accent: '#fef08a',
    isMelee: true,
    ammoPerPickup: 0,
  },
};

export interface Vec2 {
  x: number;
  y: number;
}

export interface Building {
  id: string;
  x: number; // center
  y: number;
  w: number;
  h: number;
  roofColor: string;
  wallColor: string;
  doorSide: 'south' | 'north' | 'east' | 'west';
  doorWidth: number;
  hasInterior: boolean;
  label?: string;
}

export interface Crate {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
}

export interface Tree {
  x: number;
  y: number;
  trunkRadius: number;
  canopyRadius: number;
  kind: 'palm' | 'banyan';
  tint: string;
  swayOffset: number;
}

export interface Rock {
  x: number;
  y: number;
  radius: number;
  rotation: number;
  shade: string;
}

export interface RoadSegment {
  points: Vec2[];
  width: number;
}

export interface Compound {
  name: string;
  x: number;
  y: number;
}

export interface LootItem {
  id: string;
  x: number;
  y: number;
  type: LootType;
  level?: number; // 1..3 for vest/helmet
  amount: number;
  bobPhase: number;
  collected?: boolean;
}

export interface GlooWall {
  id: string;
  ownerId: string;
  x: number; // arc center behind wall
  y: number;
  angle: number; // direction wall faces (outward normal)
  radius: number;
  halfArc: number;
  hp: number;
  maxHp: number;
  spawnAnim: number; // 0..1
  hitFlash: number;
}

export interface WeaponSlot {
  id: WeaponId;
  mag: number;
  reserve: number;
}

export type BotArchetype = 'rusher' | 'sniper' | 'flanker';

export interface Actor {
  id: string;
  name: string;
  isPlayer: boolean;
  isDummy?: boolean;
  archetype: BotArchetype;
  x: number;
  y: number;
  z: number; // height (parachute/jump)
  vz: number;
  vx: number;
  vy: number;
  angle: number;
  hp: number;
  maxHp: number;
  ep: number;
  maxEp: number;
  ghostHp: number; // trailing damage bar
  vestLevel: number; // 0..3
  helmetLevel: number; // 0..3
  glooCount: number;
  medkitCount: number;
  slots: [WeaponSlot, WeaponSlot, WeaponSlot]; // Primary 1, Primary 2, Fist
  activeSlot: 0 | 1 | 2;
  crouching: boolean;
  scoping: boolean;
  fireCooldown: number;
  reloading: boolean;
  reloadTimer: number;
  reloadDuration: number;
  healing: boolean;
  healTimer: number;
  walkDist: number;
  muzzleFlash: number;
  hitFlash: number;
  recoilOffset: number;
  kills: number;
  damageDealt: number;
  headshots: number;
  alive: boolean;
  koTimer: number; // >0 during death topple animation
  koAngle: number;
  shirtColor: string;
  pantsColor: string;
  skinColor: string;
  hatColor: string;
  // Parachute state
  airborne: boolean;
  ejectDelay?: number;
  // AI memory
  aiState: 'loot' | 'roam' | 'engage' | 'zone' | 'cover';
  aiTimer: number;
  aiTargetX: number;
  aiTargetY: number;
  aiTargetId: string | null;
  aiStrafeDir: number;
  aiWindup: number; // visible telegraph before bot shoots
  aiBurstCount: number;
  aiGlooCooldown: number;
  lastFireSoundAt: number;
}

export interface Projectile {
  active: boolean;
  ownerId: string;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  damage: number;
  headshotMult: number;
  rangeLeft: number;
  color: string;
  fromScope: boolean;
  isEnemy: boolean;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  gravity: number;
  ring?: boolean;
}

export interface FloatingText {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
  isHeadshot: boolean;
}

export interface GunfirePing {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  isPlayer: boolean;
}

export interface KillFeedEntry {
  id: number;
  killer: string;
  victim: string;
  weapon: string;
  isHeadshot: boolean;
  isPlayerInvolved: boolean;
  life: number;
}

export interface SafeZone {
  currentX: number;
  currentY: number;
  currentR: number;
  targetX: number;
  targetY: number;
  targetR: number;
  startX: number;
  startY: number;
  startR: number;
  stage: number; // 0..4
  shrinking: boolean;
  timer: number;
  duration: number;
  dps: number;
}

export interface PlaneState {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  x: number;
  y: number;
  angle: number;
  progress: number; // 0..1
  duration: number;
}

export interface HudSnapshot {
  appState: AppState;
  mode: GameMode;
  phase: MatchPhase;
  alive: number;
  totalActors: number;
  kills: number;
  damageDealt: number;
  headshots: number;
  survivalTime: number;
  rank: number;
  isVictory: boolean;
  hp: number;
  maxHp: number;
  ghostHp: number;
  ep: number;
  maxEp: number;
  vestLevel: number;
  helmetLevel: number;
  glooCount: number;
  medkitCount: number;
  crouching: boolean;
  scoping: boolean;
  reloading: boolean;
  reloadProgress: number;
  healing: boolean;
  healProgress: number;
  inZoneDanger: boolean;
  zoneShrinking: boolean;
  zoneTimer: number;
  zoneStage: number;
  activeSlot: 0 | 1 | 2;
  slots: [WeaponSlot, WeaponSlot, WeaponSlot];
  nearbyLoot: { id: string; label: string; type: LootType } | null;
  altitude: number; // 0..100 for parachute
  canEject: boolean;
  killFeed: KillFeedEntry[];
  muted: boolean;
  hitMarker: number; // 0..1
  hitMarkerHeadshot: boolean;
  epHint?: string;
}

export interface WorldData {
  size: number;
  islandRadius: number;
  buildings: Building[];
  crates: Crate[];
  trees: Tree[];
  rocks: Rock[];
  roads: RoadSegment[];
  compounds: Compound[];
  loot: LootItem[];
  trainingPads?: { x: number; y: number; label: string; type: 'gloo' | 'medkit' | 'ammo' | 'weapons' }[];
}

export const BOT_NAMES = [
  'Raju_OP', 'DesiSniper', 'Bhai_YT', 'ChotaBheem99', 'Kallu_FF',
  'Tiger_IN', 'ShyamPro', 'Rocky_Bhai', 'Vicky_Headshot', 'Bittu_OG',
  'RohanX', 'Arjun_BR', 'Surya_King', 'Nitesh_777', 'Amit_Clutch',
  'Golu_Zone', 'Deepak_Ace', 'Vikram_Shot', 'Pintu_M1887', 'Bunty_AK',
];
