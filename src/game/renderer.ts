import { getBuildingWalls, isInsideBuilding } from './rules';
import {
  Actor,
  Building,
  Crate,
  FloatingText,
  GlooWall,
  GunfirePing,
  LootItem,
  MatchPhase,
  Particle,
  PlaneState,
  Projectile,
  Rock,
  SafeZone,
  Tree,
  WEAPONS,
  WeaponId,
  WorldData,
} from './types';

export interface RenderState {
  world: WorldData;
  actors: Actor[];
  player: Actor;
  glooWalls: GlooWall[];
  projectiles: Projectile[];
  particles: Particle[];
  floatingTexts: FloatingText[];
  pings: GunfirePing[];
  zone: SafeZone;
  plane: PlaneState | null;
  phase: MatchPhase;
  camX: number;
  camY: number;
  zoom: number;
  shakeX: number;
  shakeY: number;
  time: number;
  previewWeapon: WeaponId;
  aimWorldX: number;
  aimWorldY: number;
  showCrosshair: boolean;
  damageVignette: number;
  healGlow: number;
}

// Create a subtle procedural grass tile pattern once
let cachedGrassPattern: CanvasPattern | null = null;
function getGrassPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (cachedGrassPattern) return cachedGrassPattern;
  const tile = document.createElement('canvas');
  tile.width = 160;
  tile.height = 160;
  const g = tile.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#4ea34b';
  g.fillRect(0, 0, 160, 160);
  // Subtle organic patches
  const patches = [
    { x: 24, y: 30, r: 22, c: '#489845' },
    { x: 96, y: 18, r: 28, c: '#54ab51' },
    { x: 132, y: 92, r: 24, c: '#479444' },
    { x: 46, y: 118, r: 30, c: '#56ad53' },
    { x: 88, y: 80, r: 18, c: '#4b9e49' },
  ];
  for (const p of patches) {
    g.fillStyle = p.c;
    g.beginPath();
    g.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    g.fill();
  }
  // Tiny grass blade tufts
  g.strokeStyle = '#3f863d';
  g.lineWidth = 2;
  const tufts = [
    [14, 18], [62, 42], [118, 34], [28, 76], [78, 128], [142, 134], [104, 62], [44, 148],
  ];
  for (const [tx, ty] of tufts) {
    g.beginPath();
    g.moveTo(tx, ty);
    g.lineTo(tx - 4, ty - 7);
    g.moveTo(tx, ty);
    g.lineTo(tx + 3, ty - 8);
    g.stroke();
  }
  cachedGrassPattern = ctx.createPattern(tile, 'repeat');
  return cachedGrassPattern;
}

export function renderLobbyScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
  previewWeapon: WeaponId
) {
  ctx.save();

  // Warm sunlit tropical sky horizon backdrop
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#1461a8');
  sky.addColorStop(0.36, '#39a0d8');
  sky.addColorStop(0.62, '#a7e4f2');
  sky.addColorStop(0.64, '#1393ab');
  sky.addColorStop(1, '#094f6e');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Warm afternoon sun halo on the left-upper sky
  const sunX = w * 0.22;
  const sunY = h * 0.24;
  const sunGlow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, Math.max(w, h) * 0.38);
  sunGlow.addColorStop(0, 'rgba(255, 245, 200, 0.92)');
  sunGlow.addColorStop(0.12, 'rgba(255, 214, 120, 0.45)');
  sunGlow.addColorStop(1, 'rgba(255, 214, 120, 0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(0, 0, w, h);

  // Soft puffy tropical clouds (separate beginPath per puff to avoid evenodd cutouts)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  for (let i = 0; i < 4; i++) {
    const cx = ((i * w * 0.31 + time * (7 + i * 2)) % (w + 300)) - 150;
    const cy = h * (0.14 + (i % 2) * 0.11);
    const s = 0.85 + (i % 3) * 0.18;
    const puffs = [
      { ox: 0, oy: 0, rx: 52 * s, ry: 22 * s },
      { ox: -36 * s, oy: 6 * s, rx: 32 * s, ry: 16 * s },
      { ox: 38 * s, oy: 5 * s, rx: 34 * s, ry: 17 * s },
      { ox: -14 * s, oy: -12 * s, rx: 28 * s, ry: 16 * s },
      { ox: 18 * s, oy: -10 * s, rx: 24 * s, ry: 15 * s },
    ];
    for (const pf of puffs) {
      ctx.beginPath();
      ctx.ellipse(cx + pf.ox, cy + pf.oy, pf.rx, pf.ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Distant volcanic island silhouette on horizon with layered ridges
  const horizonY = h * 0.61;
  ctx.fillStyle = '#257c8a';
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  ctx.quadraticCurveTo(w * 0.14, horizonY - 68, w * 0.28, horizonY - 14);
  ctx.quadraticCurveTo(w * 0.44, horizonY - 92, w * 0.60, horizonY - 20);
  ctx.quadraticCurveTo(w * 0.79, horizonY - 104, w * 0.96, horizonY - 22);
  ctx.lineTo(w, horizonY);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#1b5f6d';
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  ctx.quadraticCurveTo(w * 0.12, horizonY - 34, w * 0.24, horizonY - 8);
  ctx.quadraticCurveTo(w * 0.48, horizonY - 46, w * 0.72, horizonY - 12);
  ctx.quadraticCurveTo(w * 0.88, horizonY - 44, w, horizonY - 6);
  ctx.lineTo(w, horizonY);
  ctx.closePath();
  ctx.fill();

  // Animated shimmering sea waves
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 8; i++) {
    const wy = horizonY + 18 + i * (h * 0.044);
    const waveShift = Math.sin(time * 1.4 + i * 0.9) * 18;
    ctx.beginPath();
    ctx.moveTo(w * 0.08 + waveShift, wy);
    ctx.lineTo(w * 0.24 + waveShift, wy);
    ctx.moveTo(w * 0.58 - waveShift, wy + 8);
    ctx.lineTo(w * 0.78 - waveShift, wy + 8);
    ctx.stroke();
  }

  // Lobby island foreground (tropical sand + lush grass bluff + compound silhouette + stone stage deck)
  const isPortrait = h > w;
  const heroX = isPortrait ? w * 0.5 : w * 0.60;
  const heroBaseY = isPortrait ? h * 0.62 : h * 0.78;

  // Sandy beach shoreline mound
  ctx.fillStyle = '#e7c98d';
  ctx.beginPath();
  ctx.moveTo(-80, h + 40);
  ctx.quadraticCurveTo(heroX - 420, heroBaseY - 48, heroX - 180, heroBaseY - 38);
  ctx.quadraticCurveTo(heroX + 120, heroBaseY - 62, heroX + 430, heroBaseY - 16);
  ctx.quadraticCurveTo(w, heroBaseY + 20, w + 80, h + 40);
  ctx.closePath();
  ctx.fill();

  // Shoreline white foam edge
  ctx.strokeStyle = 'rgba(240, 253, 255, 0.7)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-80, heroBaseY + 12);
  ctx.quadraticCurveTo(heroX - 360, heroBaseY - 50, heroX - 160, heroBaseY - 40);
  ctx.quadraticCurveTo(heroX + 130, heroBaseY - 64, w + 60, heroBaseY + 10);
  ctx.stroke();

  // Lush emerald grass hill
  const grassGrad = ctx.createLinearGradient(0, heroBaseY - 26, 0, h);
  grassGrad.addColorStop(0, '#5bb853');
  grassGrad.addColorStop(0.55, '#3b9240');
  grassGrad.addColorStop(1, '#235e2e');
  ctx.fillStyle = grassGrad;
  ctx.beginPath();
  ctx.moveTo(-60, h + 40);
  ctx.quadraticCurveTo(heroX - 380, heroBaseY - 10, heroX - 140, heroBaseY - 16);
  ctx.quadraticCurveTo(heroX + 140, heroBaseY - 30, heroX + 380, heroBaseY + 2);
  ctx.quadraticCurveTo(w, heroBaseY + 34, w + 60, h + 40);
  ctx.closePath();
  ctx.fill();

  // Distant Bermuda-style bungalow house on right-mid bluff
  if (!isPortrait) {
    ctx.save();
    ctx.translate(heroX + 275, heroBaseY - 34);
    ctx.fillStyle = '#efe2ca';
    ctx.fillRect(-46, -42, 92, 46);
    ctx.fillStyle = '#334155';
    ctx.fillRect(-10, -28, 20, 32);
    ctx.fillStyle = '#0ea5e9';
    ctx.fillRect(-34, -26, 16, 14);
    ctx.fillRect(18, -26, 16, 14);
    // Terracotta pitched roof
    ctx.fillStyle = '#c24d32';
    ctx.beginPath();
    ctx.moveTo(-56, -40);
    ctx.lineTo(0, -74);
    ctx.lineTo(56, -40);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#7c2d12';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  // Coastal rock accents
  const drawLobbyRock = (rx: number, ry: number, rw: number, rh: number) => {
    ctx.fillStyle = '#64748b';
    ctx.beginPath();
    ctx.ellipse(rx, ry, rw, rh, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.ellipse(rx - rw * 0.25, ry - rh * 0.25, rw * 0.45, rh * 0.45, 0, Math.PI, Math.PI * 2);
    ctx.fill();
  };
  drawLobbyRock(heroX - 245, heroBaseY + 26, 36, 22);
  drawLobbyRock(heroX - 210, heroBaseY + 30, 22, 16);
  drawLobbyRock(heroX + 200, heroBaseY + 28, 30, 18);

  // Subtle grass blade tufts
  ctx.strokeStyle = '#2e7d34';
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  for (let i = -3; i <= 3; i++) {
    const gx = heroX + i * 82 + (i % 2) * 14;
    const gy = heroBaseY + 42 + Math.abs(i) * 6;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx - 5, gy - 12);
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx + 5, gy - 14);
    ctx.stroke();
  }

  // Concrete helipad/stage pedestal under hero
  ctx.fillStyle = 'rgba(15, 23, 42, 0.34)';
  ctx.beginPath();
  ctx.ellipse(heroX, heroBaseY + 14, 134, 34, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.ellipse(heroX, heroBaseY + 4, 122, 29, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.ellipse(heroX, heroBaseY + 4, 108, 24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(heroX, heroBaseY + 4, 96, 21, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Flanking swaying palm trees
  drawLobbyPalm(ctx, heroX - (isPortrait ? 155 : 235), heroBaseY + 6, -0.2, time, 0.96);
  drawLobbyPalm(ctx, heroX + (isPortrait ? 150 : 210), heroBaseY + 12, 0.18, time + 1.4, 1.04);

  // Subtle decorative Gloo Wall crystal behind hero flank
  ctx.save();
  ctx.translate(heroX + 128, heroBaseY - 12);
  ctx.fillStyle = 'rgba(14, 165, 233, 0.72)';
  ctx.strokeStyle = '#e0f2fe';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-28, 24);
  ctx.lineTo(-22, -26);
  ctx.lineTo(0, -44);
  ctx.lineTo(24, -22);
  ctx.lineTo(28, 24);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(186, 230, 253, 0.45)';
  ctx.beginPath();
  ctx.moveTo(0, -44);
  ctx.lineTo(-10, -14);
  ctx.lineTo(0, 22);
  ctx.lineTo(14, -18);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Wooden supply crate beside pedestal
  ctx.save();
  ctx.translate(heroX - 124, heroBaseY + 8);
  ctx.fillStyle = '#a06a38';
  ctx.fillRect(-26, -40, 52, 40);
  ctx.fillStyle = '#b97f47';
  ctx.fillRect(-26, -40, 52, 12);
  ctx.strokeStyle = '#4e2f12';
  ctx.lineWidth = 3;
  ctx.strokeRect(-26, -40, 52, 40);
  ctx.beginPath();
  ctx.moveTo(-26, -40);
  ctx.lineTo(26, 0);
  ctx.moveTo(26, -40);
  ctx.lineTo(-26, 0);
  ctx.stroke();
  ctx.restore();

  // Hero standing character (athletic tapered Free Fire battle silhouette)
  const breath = Math.sin(time * 2.4) * 2.8;
  const heroScale = isPortrait ? 1.15 : 1.38;
  ctx.save();
  ctx.translate(heroX, heroBaseY + 2);
  ctx.scale(heroScale, heroScale);

  // Ground contact shadow
  ctx.fillStyle = 'rgba(10, 18, 28, 0.4)';
  ctx.beginPath();
  ctx.ellipse(0, 3, 38, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Tactical stance legs (wider heroic A-frame)
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.moveTo(-22, -62);
  ctx.lineTo(-5, -62);
  ctx.lineTo(-9, -6);
  ctx.lineTo(-28, -6);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(5, -62);
  ctx.lineTo(22, -62);
  ctx.lineTo(28, -6);
  ctx.lineTo(9, -6);
  ctx.closePath();
  ctx.fill();

  // Boots with bright soles
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(-30, -14, 24, 15, 4);
  ctx.roundRect(7, -14, 24, 15, 4);
  ctx.fill();
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(-28, -4, 20, 3);
  ctx.fillRect(9, -4, 20, 3);
  // Gold knee pads
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.roundRect(-24, -40, 14, 11, 3);
  ctx.roundRect(10, -40, 14, 11, 3);
  ctx.fill();

  // Tactical backpack behind shoulders
  ctx.fillStyle = '#292524';
  ctx.beginPath();
  ctx.roundRect(-34, -128 + breath, 68, 52, 12);
  ctx.fill();

  // Athletic tapered battle jacket (red/gold Desi Fire hero)
  ctx.fillStyle = '#dc2626';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-34, -126 + breath);
  ctx.lineTo(34, -126 + breath);
  ctx.lineTo(24, -60 + breath * 0.4);
  ctx.lineTo(-24, -60 + breath * 0.4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Inner black compression shirt & armored chest plate
  ctx.fillStyle = '#18181b';
  ctx.beginPath();
  ctx.moveTo(-16, -126 + breath);
  ctx.lineTo(16, -126 + breath);
  ctx.lineTo(12, -62 + breath * 0.4);
  ctx.lineTo(-12, -62 + breath * 0.4);
  ctx.closePath();
  ctx.fill();

  // High collar + gold shoulder trim & belt
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(-26, -68 + breath * 0.4, 52, 8);
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(-32, -126 + breath, 12, 8);
  ctx.fillRect(20, -126 + breath, 12, 8);
  ctx.fillStyle = '#7f1d1d';
  ctx.fillRect(-16, -128 + breath, 32, 9);

  // Neck
  ctx.fillStyle = '#c48a57';
  ctx.fillRect(-7, -138 + breath, 14, 14);

  // Head with crisp jawline
  ctx.fillStyle = '#d9a06c';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, -156 + breath, 20, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Stylized spiky hair
  ctx.fillStyle = '#18181b';
  ctx.beginPath();
  ctx.moveTo(-21, -158 + breath);
  ctx.lineTo(-24, -172 + breath);
  ctx.lineTo(-10, -184 + breath);
  ctx.lineTo(-2, -176 + breath);
  ctx.lineTo(8, -187 + breath);
  ctx.lineTo(22, -174 + breath);
  ctx.lineTo(21, -158 + breath);
  ctx.closePath();
  ctx.fill();

  // Red headband with wind-animated ribbon tail
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(-21, -166 + breath, 42, 7);
  ctx.beginPath();
  ctx.moveTo(20, -164 + breath);
  ctx.quadraticCurveTo(40, -158 + Math.sin(time * 5) * 6 + breath, 48, -142 + Math.cos(time * 4) * 5 + breath);
  ctx.lineTo(38, -140 + breath);
  ctx.closePath();
  ctx.fill();

  // Sleek visor aviator glasses with sky reflection glint
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(-16, -158 + breath, 13, 9, 2);
  ctx.roundRect(3, -158 + breath, 13, 9, 2);
  ctx.fill();
  ctx.fillRect(-3, -156 + breath, 6, 3);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(-14, -156 + breath, 6, 3);
  ctx.fillRect(5, -156 + breath, 6, 3);

  // Equipped weapon held across chest with sharper detail
  const wDef = WEAPONS[previewWeapon];
  ctx.save();
  ctx.translate(4, -95 + breath);
  ctx.rotate(-0.16 + Math.sin(time * 1.8) * 0.02);
  // Receiver & barrel
  ctx.fillStyle = wDef.color;
  ctx.strokeStyle = '#090e18';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-40, -9, 94, 15, 3);
  ctx.fill();
  ctx.stroke();
  // Accent stock / rail
  ctx.fillStyle = wDef.accent;
  ctx.fillRect(-39, -7, 23, 11);
  ctx.fillRect(8, -12, 26, 4);
  if (previewWeapon === 'ak47' || previewWeapon === 'm4a1') {
    ctx.fillStyle = wDef.accent;
    ctx.beginPath();
    ctx.moveTo(-2, 6);
    ctx.lineTo(9, 6);
    ctx.lineTo(14, 24);
    ctx.lineTo(2, 24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(53, -5, 19, 6);
  // Gloved hands gripping weapon
  ctx.fillStyle = '#18181b';
  ctx.beginPath();
  ctx.arc(16, 6, 7.5, 0, Math.PI * 2);
  ctx.arc(-15, 5, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.restore(); // end hero

  // Gentle sunlit floating particles
  ctx.fillStyle = 'rgba(255, 250, 210, 0.65)';
  for (let i = 0; i < 16; i++) {
    const px = ((i * 97 + time * 16) % (w + 40)) - 20;
    const py = ((i * 73 - time * 10 + 2000) % h);
    ctx.beginPath();
    ctx.arc(px, py, 1.5 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawLobbyPalm(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  lean: number,
  time: number,
  scale: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  const sway = Math.sin(time * 1.4 + x * 0.01) * 0.05;
  ctx.rotate(lean + sway);
  // Trunk
  ctx.strokeStyle = '#7c5333';
  ctx.lineWidth = 18;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(18, -90, 4, -185);
  ctx.stroke();

  // Fronds
  ctx.translate(4, -185);
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI + (i / 5) * Math.PI * 1.55 + Math.sin(time * 2 + i) * 0.04;
    ctx.save();
    ctx.rotate(a);
    ctx.fillStyle = i % 2 === 0 ? '#2f8c3f' : '#3ca64b';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(46, -24, 96, 8);
    ctx.quadraticCurveTo(46, 10, 0, 0);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

export function renderGameScene(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  state: RenderState
) {
  const { world, camX, camY, zoom, shakeX, shakeY, time, phase, player } = state;
  const cx = world.size / 2;
  const cy = world.size / 2;

  ctx.save();

  // Deep turquoise ocean background
  ctx.fillStyle = '#0e7490';
  ctx.fillRect(0, 0, w, h);

  // World camera transform
  ctx.translate(w / 2 + shakeX, h / 2 + shakeY);
  ctx.scale(zoom, zoom);
  ctx.translate(-camX, -camY);

  // Subtle animated water wave rings outside island
  const foamPulse = Math.sin(time * 2.2) * 8;
  ctx.strokeStyle = 'rgba(207, 250, 254, 0.25)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, world.islandRadius + 95 + foamPulse, 0, Math.PI * 2);
  ctx.stroke();

  // Shallow turquoise lagoon ring
  ctx.fillStyle = '#22b8cf';
  ctx.beginPath();
  ctx.arc(cx, cy, world.islandRadius + 56, 0, Math.PI * 2);
  ctx.fill();

  // Shoreline white foam
  ctx.fillStyle = 'rgba(240, 253, 255, 0.72)';
  ctx.beginPath();
  ctx.arc(cx, cy, world.islandRadius + 20 + foamPulse * 0.45, 0, Math.PI * 2);
  ctx.fill();

  // Golden beach ring
  ctx.fillStyle = '#e5c687';
  ctx.beginPath();
  ctx.arc(cx, cy, world.islandRadius + 8, 0, Math.PI * 2);
  ctx.fill();

  // Main emerald island turf
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, world.islandRadius - 62, 0, Math.PI * 2);
  ctx.clip();
  const grassPat = getGrassPattern(ctx);
  ctx.fillStyle = grassPat || '#4ea34b';
  ctx.fillRect(0, 0, world.size, world.size);

  // Roads
  for (const r of world.roads) {
    if (r.points.length < 2) continue;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // Dirt shoulder
    ctx.strokeStyle = '#c4a875';
    ctx.lineWidth = r.width + 18;
    ctx.beginPath();
    ctx.moveTo(r.points[0].x, r.points[0].y);
    for (let i = 1; i < r.points.length; i++) ctx.lineTo(r.points[i].x, r.points[i].y);
    ctx.stroke();
    // Asphalt
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = r.width;
    ctx.stroke();
    // Center dashed stripe
    ctx.setLineDash([24, 22]);
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.55)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Training restock pads
  if (world.trainingPads) {
    for (const pad of world.trainingPads) {
      const col = pad.type === 'gloo' ? '#0ea5e9' : pad.type === 'medkit' ? '#22c55e' : '#f59e0b';
      ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
      ctx.beginPath();
      ctx.roundRect(pad.x - 54, pad.y - 26, 108, 52, 10);
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 13px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pad.label, pad.x, pad.y);
    }
  }

  ctx.restore(); // end turf clip

  // Compute viewport culling bounds in world coordinates
  const halfViewW = w / (2 * zoom) + 180;
  const halfViewH = h / (2 * zoom) + 180;
  const minVX = camX - halfViewW;
  const maxVX = camX + halfViewW;
  const minVY = camY - halfViewH;
  const maxVY = camY + halfViewH;

  // Building ground shadows & interior floors
  for (const b of world.buildings) {
    if (b.x + b.w < minVX || b.x - b.w > maxVX || b.y + b.h < minVY || b.y - b.h > maxVY) continue;
    drawBuildingFloor(ctx, b);
  }

  // Ground loot items with glowing rings
  for (const item of world.loot) {
    if (item.collected) continue;
    if (item.x < minVX || item.x > maxVX || item.y < minVY || item.y > maxVY) continue;
    drawLoot(ctx, item, time);
  }

  // Rocks
  for (const rock of world.rocks) {
    if (rock.x < minVX || rock.x > maxVX || rock.y < minVY || rock.y > maxVY) continue;
    drawRock(ctx, rock);
  }

  // Crates
  for (const crate of world.crates) {
    if (crate.hp <= 0) continue;
    if (crate.x < minVX || crate.x > maxVX || crate.y < minVY || crate.y > maxVY) continue;
    drawCrate(ctx, crate);
  }

  // Gloo Walls (iconic glowing curved blue energy/ice shield)
  for (const gw of state.glooWalls) {
    drawGlooWall(ctx, gw);
  }

  // Draw actors (ground actors first, airborne later)
  for (const actor of state.actors) {
    if (!actor.alive && actor.koTimer <= 0) continue;
    if (actor.airborne) continue;
    if (actor.x < minVX || actor.x > maxVX || actor.y < minVY || actor.y > maxVY) continue;
    drawActor(ctx, actor, time);
  }

  // Building walls & roofs (roof fades when player is inside)
  for (const b of world.buildings) {
    if (b.x + b.w < minVX || b.x - b.w > maxVX || b.y + b.h < minVY || b.y - b.h > maxVY) continue;
    const playerInside = phase === 'ground' && isInsideBuilding(player.x, player.y, b, 10);
    drawBuildingWallsAndRoof(ctx, b, playerInside);
  }

  // Trees (drawn over actors slightly for tactical canopy cover)
  for (const tree of world.trees) {
    if (tree.x + 80 < minVX || tree.x - 80 > maxVX || tree.y + 80 < minVY || tree.y - 80 > maxVY) continue;
    drawTree(ctx, tree, time, player);
  }

  // Projectiles / bullet tracers
  for (const p of state.projectiles) {
    if (!p.active) continue;
    ctx.save();
    ctx.strokeStyle = p.color;
    ctx.lineWidth = p.isEnemy ? 2.8 : 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p.prevX, p.prevY);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();

    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Airborne actors (parachute / surfboard glide)
  for (const actor of state.actors) {
    if (!actor.alive || !actor.airborne) continue;
    drawParachuter(ctx, actor, time);
  }

  // Airplane flyover
  if (state.plane) {
    drawPlane(ctx, state.plane, time);
  }

  // Particles
  for (const pt of state.particles) {
    if (!pt.active) continue;
    const alpha = Math.max(0, pt.life / pt.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    if (pt.ring) {
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = 3;
      const r = pt.size * (1.8 - alpha * 0.9);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y - pt.z, r, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y - pt.z, pt.size * (0.4 + alpha * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Aim sightline for player on ground (subtle crisp laser guide)
  if (phase === 'ground' && player.alive && player.activeSlot !== 2) {
    const wep = WEAPONS[player.slots[player.activeSlot].id];
    const distToAim = Math.min(wep.range * (player.scoping ? 0.62 : 0.24), Math.hypot(state.aimWorldX - player.x, state.aimWorldY - player.y));
    if (distToAim > 36) {
      ctx.save();
      ctx.strokeStyle = player.scoping ? 'rgba(250, 204, 21, 0.55)' : 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = player.scoping ? 2 : 1.4;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.moveTo(player.x + Math.cos(player.angle) * 28, player.y + Math.sin(player.angle) * 28);
      ctx.lineTo(player.x + Math.cos(player.angle) * distToAim, player.y + Math.sin(player.angle) * distToAim);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  }

  // Shrinking Safe Zone (Blue danger ring + White next circle)
  if (state.zone.currentR > 0 || state.zone.targetR > 0) {
    // Next safe zone white circle
    if (state.zone.targetR > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.lineWidth = 4;
      ctx.setLineDash([14, 10]);
      ctx.beginPath();
      ctx.arc(state.zone.targetX, state.zone.targetY, state.zone.targetR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Danger zone exterior mask clamped tightly to current viewport bounds
    ctx.save();
    ctx.fillStyle = 'rgba(14, 116, 240, 0.25)';
    ctx.beginPath();
    ctx.rect(minVX, minVY, maxVX - minVX, maxVY - minVY);
    ctx.arc(state.zone.currentX, state.zone.currentY, Math.max(0, state.zone.currentR), 0, Math.PI * 2, true);
    ctx.fill('evenodd');

    // Crisp glowing wall edge
    ctx.strokeStyle = state.zone.shrinking ? '#ef4444' : '#38bdf8';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(state.zone.currentX, state.zone.currentY, Math.max(0, state.zone.currentR), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Floating damage numbers (Red = Headshot, White/Yellow = Bodyshot)
  for (const ft of state.floatingTexts) {
    if (!ft.active) continue;
    const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `800 ${Math.round((ft.isHeadshot ? 24 : 18) * ft.scale)}px "Barlow Condensed", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = ft.isHeadshot ? 5 : 4;
    ctx.strokeStyle = '#090e18';
    ctx.strokeText(ft.text, ft.x, ft.y - ft.z);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y - ft.z);
    ctx.restore();
  }

  // Compound nameplates on ground (subtle tactical callout)
  if (phase === 'plane' || phase === 'parachute') {
    ctx.font = '800 22px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    for (const comp of world.compounds) {
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(9, 14, 24, 0.8)';
      ctx.strokeText(comp.name.toUpperCase(), comp.x, comp.y);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.fillText(comp.name.toUpperCase(), comp.x, comp.y);
    }
  }

  ctx.restore(); // end world camera

  // Subtle screen-space damage/zone vignette
  if (state.damageVignette > 0.01) {
    const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.28, w / 2, h / 2, Math.max(w, h) * 0.7);
    grad.addColorStop(0, 'rgba(220, 38, 38, 0)');
    grad.addColorStop(1, `rgba(220, 38, 38, ${Math.min(0.55, state.damageVignette)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  if (state.healGlow > 0.01) {
    const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.7);
    grad.addColorStop(0, 'rgba(34, 197, 94, 0)');
    grad.addColorStop(1, `rgba(34, 197, 94, ${Math.min(0.32, state.healGlow)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }
}

function drawBuildingFloor(ctx: CanvasRenderingContext2D, b: Building) {
  const hw = b.w / 2;
  const hh = b.h / 2;
  // Ground cast shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
  ctx.fillRect(b.x - hw + 14, b.y - hh + 16, b.w, b.h);
  // Concrete/wood interior floor
  ctx.fillStyle = '#d6cab4';
  ctx.fillRect(b.x - hw, b.y - hh, b.w, b.h);
  // Subtle tile lines
  ctx.strokeStyle = 'rgba(100, 82, 58, 0.16)';
  ctx.lineWidth = 1;
  for (let gx = b.x - hw + 32; gx < b.x + hw; gx += 32) {
    ctx.beginPath();
    ctx.moveTo(gx, b.y - hh);
    ctx.lineTo(gx, b.y + hh);
    ctx.stroke();
  }
}

function drawBuildingWallsAndRoof(ctx: CanvasRenderingContext2D, b: Building, playerInside: boolean) {
  const walls = getBuildingWalls(b);
  ctx.fillStyle = b.wallColor;
  ctx.strokeStyle = '#4b3b2c';
  ctx.lineWidth = 2;
  for (const wall of walls) {
    ctx.fillRect(wall.minX, wall.minY, wall.maxX - wall.minX, wall.maxY - wall.minY);
    ctx.strokeRect(wall.minX, wall.minY, wall.maxX - wall.minX, wall.maxY - wall.minY);
  }

  // Roof (fades away cleanly when player steps inside)
  ctx.save();
  ctx.globalAlpha = playerInside ? 0.12 : 1;
  const hw = b.w / 2;
  const hh = b.h / 2;
  const overhang = 6;
  const rx = b.x - hw - overhang;
  const ry = b.y - hh - overhang;
  const rw = b.w + overhang * 2;
  const rh = b.h + overhang * 2;

  ctx.fillStyle = b.roofColor;
  ctx.fillRect(rx, ry, rw, rh);

  // Stylized pitched ridge shading
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fillRect(rx, ry, rw, rh * 0.48);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
  ctx.fillRect(rx, ry + rh * 0.5, rw, rh * 0.5);

  // Ridge beam
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(rx + 6, b.y);
  ctx.lineTo(rx + rw - 6, b.y);
  ctx.stroke();

  // Corrugated roof rib lines
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.12)';
  ctx.lineWidth = 2;
  for (let x = rx + 20; x < rx + rw - 10; x += 22) {
    ctx.beginPath();
    ctx.moveTo(x, ry);
    ctx.lineTo(x, ry + rh);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(rx, ry, rw, rh);
  ctx.restore();
}

function drawCrate(ctx: CanvasRenderingContext2D, c: Crate) {
  const hw = c.w / 2;
  const hh = c.h / 2;
  // Shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.3)';
  ctx.fillRect(c.x - hw + 7, c.y - hh + 8, c.w, c.h);

  // Base wood box
  ctx.fillStyle = '#b47a43';
  ctx.fillRect(c.x - hw, c.y - hh, c.w, c.h);
  // Top lit bevel
  ctx.fillStyle = '#cc9156';
  ctx.fillRect(c.x - hw + 3, c.y - hh + 3, c.w - 6, c.h * 0.45);
  // Cross brace
  ctx.strokeStyle = '#6c421e';
  ctx.lineWidth = 3;
  ctx.strokeRect(c.x - hw, c.y - hh, c.w, c.h);
  ctx.beginPath();
  ctx.moveTo(c.x - hw + 4, c.y - hh + 4);
  ctx.lineTo(c.x + hw - 4, c.y + hh - 4);
  ctx.moveTo(c.x + hw - 4, c.y - hh + 4);
  ctx.lineTo(c.x - hw + 4, c.y + hh - 4);
  ctx.stroke();
  // Damage crack indicator
  if (c.hp < c.maxHp * 0.7 && c.maxHp < 1000) {
    ctx.strokeStyle = '#311a08';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(c.x - 8, c.y - 10);
    ctx.lineTo(c.x + 2, c.y);
    ctx.lineTo(c.x + 9, c.y - 4);
    ctx.stroke();
  }
}

function drawRock(ctx: CanvasRenderingContext2D, r: Rock) {
  ctx.save();
  ctx.translate(r.x, r.y);
  ctx.rotate(r.rotation);
  // Shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
  ctx.beginPath();
  ctx.ellipse(6, 7, r.radius, r.radius * 0.85, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = r.shade;
  ctx.beginPath();
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const rad = r.radius * (i % 2 === 0 ? 1 : 0.82);
    const px = Math.cos(a) * rad;
    const py = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#3f454b';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Lit top facet
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.beginPath();
  ctx.arc(-r.radius * 0.2, -r.radius * 0.22, r.radius * 0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTree(ctx: CanvasRenderingContext2D, t: Tree, time: number, player: Actor) {
  const distToPlayer = Math.hypot(player.x - t.x, player.y - t.y);
  const fade = distToPlayer < t.canopyRadius + 16 && !player.airborne ? 0.55 : 1;
  const swayX = Math.sin(time * 1.4 + t.swayOffset) * 3.5;
  const swayY = Math.cos(time * 1.1 + t.swayOffset) * 2.2;

  // Ground canopy shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.2)';
  ctx.beginPath();
  ctx.arc(t.x + 12, t.y + 14, t.canopyRadius * 0.9, 0, Math.PI * 2);
  ctx.fill();

  // Trunk
  ctx.fillStyle = '#6d4c33';
  ctx.beginPath();
  ctx.arc(t.x, t.y, t.trunkRadius, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.globalAlpha = fade;
  ctx.translate(t.x + swayX, t.y + swayY);
  if (t.kind === 'palm') {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + t.swayOffset;
      ctx.save();
      ctx.rotate(a);
      ctx.fillStyle = i % 2 === 0 ? t.tint : '#52b454';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(t.canopyRadius * 0.55, -13, t.canopyRadius, 0);
      ctx.quadraticCurveTo(t.canopyRadius * 0.55, 13, 0, 0);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#5c3c24';
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Layered stylized banyan foliage clusters
    ctx.fillStyle = t.tint;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + t.swayOffset;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * t.canopyRadius * 0.36, Math.sin(a) * t.canopyRadius * 0.36, t.canopyRadius * 0.58, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(134, 239, 128, 0.25)';
    ctx.beginPath();
    ctx.arc(-8, -8, t.canopyRadius * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawLoot(ctx: CanvasRenderingContext2D, item: LootItem, time: number) {
  const pulse = 0.88 + Math.sin(time * 4.5 + item.bobPhase) * 0.14;
  let glow = '#facc15';
  let label = '';
  if (item.type === 'ak47') {
    glow = '#f97316';
    label = 'AK-47';
  } else if (item.type === 'm4a1') {
    glow = '#38bdf8';
    label = 'M4A1';
  } else if (item.type === 'm1887') {
    glow = '#eab308';
    label = 'M1887';
  } else if (item.type === 'medkit') {
    glow = '#22c55e';
    label = 'MEDKIT';
  } else if (item.type === 'gloo') {
    glow = '#06b6d4';
    label = `GLOO x${item.amount}`;
  } else if (item.type === 'vest') {
    glow = '#a855f7';
    label = `VEST L${item.level ?? 1}`;
  } else if (item.type === 'helmet') {
    glow = '#a855f7';
    label = `HELM L${item.level ?? 1}`;
  } else {
    glow = '#fde047';
    label = 'AMMO';
  }

  ctx.save();
  ctx.translate(item.x, item.y);

  // Glowing ground ring
  ctx.strokeStyle = glow;
  ctx.lineWidth = 2.6;
  ctx.globalAlpha = 0.72;
  ctx.beginPath();
  ctx.arc(0, 0, 20 * pulse, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = glow;
  ctx.globalAlpha = 0.18;
  ctx.beginPath();
  ctx.arc(0, 0, 18 * pulse, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 1;
  const bob = Math.sin(time * 3.5 + item.bobPhase) * 2.5;
  ctx.translate(0, bob);

  if (item.type === 'medkit') {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#14532d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-11, -9, 22, 18, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#16a34a';
    ctx.fillRect(-3, -6, 6, 12);
    ctx.fillRect(-6, -3, 12, 6);
  } else if (item.type === 'gloo') {
    ctx.fillStyle = '#0ea5e9';
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.lineTo(10, -4);
    ctx.lineTo(8, 10);
    ctx.lineTo(-8, 10);
    ctx.lineTo(-10, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (item.type === 'vest') {
    ctx.fillStyle = item.level === 3 ? '#f59e0b' : item.level === 2 ? '#a855f7' : '#64748b';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-9, -10);
    ctx.lineTo(-3, -10);
    ctx.lineTo(0, -5);
    ctx.lineTo(3, -10);
    ctx.lineTo(9, -10);
    ctx.lineTo(11, 10);
    ctx.lineTo(-11, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (item.type === 'helmet') {
    ctx.fillStyle = item.level === 3 ? '#f59e0b' : item.level === 2 ? '#a855f7' : '#64748b';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 2, 11, Math.PI, 0);
    ctx.lineTo(12, 7);
    ctx.lineTo(-12, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (item.type === 'ammo') {
    ctx.fillStyle = '#eab308';
    ctx.strokeStyle = '#422006';
    ctx.lineWidth = 2;
    ctx.fillRect(-10, -7, 20, 14);
    ctx.strokeRect(-10, -7, 20, 14);
  } else {
    // Gun silhouette
    const wDef = WEAPONS[item.type as WeaponId];
    ctx.fillStyle = wDef.color;
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1.4;
    ctx.fillRect(-16, -4, 32, 7);
    ctx.strokeRect(-16, -4, 32, 7);
    ctx.fillStyle = wDef.accent;
    ctx.fillRect(-16, -4, 9, 7);
    ctx.fillRect(0, 3, 5, 7);
  }

  // Crisp small label underneath
  ctx.font = '800 10px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.strokeStyle = 'rgba(9, 14, 24, 0.9)';
  ctx.lineWidth = 3;
  ctx.strokeText(label, 0, 24 - bob);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, 0, 24 - bob);
  ctx.restore();
}

function drawGlooWall(ctx: CanvasRenderingContext2D, gw: GlooWall) {
  const scale = 0.65 + 0.35 * Math.min(1, gw.spawnAnim);
  const r = gw.radius * scale;
  const startA = gw.angle - gw.halfArc;
  const endA = gw.angle + gw.halfArc;
  const hpRatio = Math.max(0, gw.hp / gw.maxHp);

  ctx.save();
  // Cast shadow
  ctx.strokeStyle = 'rgba(8, 47, 73, 0.38)';
  ctx.lineWidth = 22;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(gw.x + 8, gw.y + 10, r, startA, endA);
  ctx.stroke();

  // Base thick icy shield
  ctx.strokeStyle = gw.hitFlash > 0 ? '#ffffff' : '#0284c7';
  ctx.lineWidth = 20;
  ctx.beginPath();
  ctx.arc(gw.x, gw.y, r, startA, endA);
  ctx.stroke();

  // Mid crystalline cyan core
  ctx.strokeStyle = gw.hitFlash > 0 ? '#e0f2fe' : '#38bdf8';
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.arc(gw.x, gw.y, r, startA, endA);
  ctx.stroke();

  // Glossy white top highlight rim
  ctx.strokeStyle = '#e0f2fe';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(gw.x, gw.y, r + 3, startA + 0.08, endA - 0.08);
  ctx.stroke();

  // Faceted vertical crystal pillars along arc
  const pillars = 5;
  for (let i = 0; i <= pillars; i++) {
    const a = startA + ((endA - startA) * i) / pillars;
    const px = gw.x + Math.cos(a) * r;
    const py = gw.y + Math.sin(a) * r;
    ctx.fillStyle = hpRatio < 0.4 && i % 2 === 0 ? '#7dd3fc' : '#bae6fd';
    ctx.beginPath();
    ctx.arc(px, py, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle damage fracture line when below 60% HP
  if (hpRatio < 0.65) {
    const mx = gw.x + Math.cos(gw.angle) * r;
    const my = gw.y + Math.sin(gw.angle) * r;
    ctx.strokeStyle = 'rgba(12, 74, 110, 0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(mx - 10, my - 8);
    ctx.lineTo(mx, my + 2);
    ctx.lineTo(mx + 11, my - 6);
    ctx.stroke();
  }
  ctx.restore();
}

function drawActor(ctx: CanvasRenderingContext2D, a: Actor, time: number) {
  ctx.save();
  ctx.translate(a.x, a.y);

  // KO topple dissolve animation
  if (!a.alive) {
    ctx.globalAlpha = Math.max(0, a.koTimer / 0.45);
    ctx.rotate(a.koAngle);
    ctx.fillStyle = a.shirtColor;
    ctx.beginPath();
    ctx.ellipse(0, 0, 22, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // Ground shadow
  const jumpScale = 1 + a.z * 0.01;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.34)';
  ctx.beginPath();
  ctx.ellipse(5, 6, 17, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  // Enemy windup telegraph ring before shooting (high readability!)
  if (!a.isPlayer && a.aiWindup > 0) {
    ctx.save();
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 24 + Math.sin(time * 28) * 3, 0, Math.PI * 2);
    ctx.stroke();
    // Warning exclamation mark above bot
    ctx.fillStyle = '#fef08a';
    ctx.font = '800 18px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 4;
    ctx.strokeText('!', 0, -32);
    ctx.fillText('!', 0, -32);
    ctx.restore();
  }

  // Subtle player ring beneath boots for crisp figure-ground
  if (a.isPlayer) {
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 23, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.translate(0, -a.z);
  const crouchScale = a.crouching ? 0.86 : 1;
  ctx.scale(jumpScale * crouchScale, jumpScale * crouchScale);

  // Rotate body toward aim angle
  ctx.save();
  ctx.rotate(a.angle);

  // Swing feet synced to walkDist
  const stride = Math.sin(a.walkDist * 0.14) * 7;
  ctx.fillStyle = a.pantsColor;
  ctx.beginPath();
  ctx.ellipse(stride, -8, 8, 5, 0, 0, Math.PI * 2);
  ctx.ellipse(-stride, 8, 8, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Backpack
  ctx.fillStyle = '#362d26';
  ctx.beginPath();
  ctx.roundRect(-19, -11, 10, 22, 4);
  ctx.fill();

  // Shoulders & torso
  ctx.fillStyle = a.hitFlash > 0 ? '#ffffff' : a.shirtColor;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-11, -15, 22, 30, 8);
  ctx.fill();
  ctx.stroke();

  // Vest overlay if armored
  if (a.vestLevel > 0) {
    ctx.fillStyle = a.hitFlash > 0 ? '#ffffff' : a.vestLevel === 3 ? '#f59e0b' : a.vestLevel === 2 ? '#64748b' : '#334155';
    ctx.fillRect(-7, -11, 14, 22);
  }

  // Weapon held forward
  const slot = a.slots[a.activeSlot];
  const wep = WEAPONS[slot.id];
  const kick = a.recoilOffset;
  if (wep.isMelee) {
    // Punch swing
    const punch = kick > 0 ? 12 : 0;
    ctx.fillStyle = a.skinColor;
    ctx.beginPath();
    ctx.arc(14 + punch, 10, 6, 0, Math.PI * 2);
    ctx.arc(12, -10, 5.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Arms gripping rifle/shotgun
    ctx.fillStyle = a.skinColor;
    ctx.beginPath();
    ctx.arc(12 - kick * 0.4, 9, 5, 0, Math.PI * 2);
    ctx.arc(20 - kick * 0.4, 4, 4.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = wep.color;
    ctx.fillRect(6 - kick, 2, wep.id === 'm1887' ? 28 : 34, 6);
    ctx.fillStyle = wep.accent;
    ctx.fillRect(6 - kick, 2, 10, 6);
    if (wep.id !== 'm1887') {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(38 - kick, 3.2, 6, 3.6);
    }

    // Muzzle flash burst
    if (a.muzzleFlash > 0) {
      ctx.save();
      ctx.translate(42 - kick, 5);
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(0, 0, wep.id === 'm1887' ? 14 : 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(18, 0);
      ctx.lineTo(0, 10);
      ctx.lineTo(-4, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // Head & helmet
  ctx.fillStyle = a.hitFlash > 0 ? '#ffffff' : a.skinColor;
  ctx.beginPath();
  ctx.arc(1, 0, 10.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Helmet/headband
  ctx.fillStyle = a.hitFlash > 0
    ? '#ffffff'
    : a.helmetLevel >= 3
      ? '#eab308'
      : a.helmetLevel === 2
        ? '#475569'
        : a.helmetLevel === 1
          ? '#64748b'
          : a.hatColor;
  ctx.beginPath();
  ctx.arc(-1.5, 0, 10.5, Math.PI * 0.55, Math.PI * 1.45);
  ctx.lineTo(6, -7);
  ctx.lineTo(6, 7);
  ctx.closePath();
  ctx.fill();

  ctx.restore(); // end rotation

  // Healing ring visual
  if (a.healing) {
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 26, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - a.healTimer / 1.8));
    ctx.stroke();
  }

  // Bot HP bar & name (compact)
  if (!a.isPlayer) {
    const bw = 38;
    const ratio = Math.max(0, a.hp / a.maxHp);
    ctx.fillStyle = 'rgba(9, 14, 24, 0.72)';
    ctx.fillRect(-bw / 2, -32, bw, 5);
    ctx.fillStyle = ratio > 0.5 ? '#ef4444' : '#f97316';
    ctx.fillRect(-bw / 2 + 1, -31, (bw - 2) * ratio, 3);
    if (a.isDummy) {
      ctx.font = '700 10px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde047';
      ctx.fillText('TARGET', 0, -37);
    }
  }

  ctx.restore();
}

function drawParachuter(ctx: CanvasRenderingContext2D, a: Actor, time: number) {
  const height = a.z;
  const scale = 0.7 + height * 0.0042;
  // Shadow on ground
  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
  const sr = Math.max(8, 22 - height * 0.06);
  ctx.beginPath();
  ctx.ellipse(a.x + height * 0.25, a.y + height * 0.25, sr, sr * 0.7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Character descending on surfboard + parachute
  ctx.translate(a.x, a.y - height * 0.35);
  ctx.scale(scale, scale);

  // Surfboard
  ctx.save();
  ctx.rotate(a.angle);
  ctx.fillStyle = a.isPlayer ? '#f59e0b' : '#38bdf8';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 26, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Rider silhouette
  ctx.fillStyle = a.shirtColor;
  ctx.beginPath();
  ctx.arc(0, 0, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Colorful parachute canopy swaying overhead
  const sway = Math.sin(time * 3 + a.x * 0.01) * 4;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-26 + sway, -34);
  ctx.lineTo(-4, -2);
  ctx.moveTo(26 + sway, -34);
  ctx.lineTo(4, -2);
  ctx.stroke();

  ctx.fillStyle = a.isPlayer ? '#ef4444' : '#0284c7';
  ctx.beginPath();
  ctx.ellipse(sway, -40, 32, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = a.isPlayer ? '#facc15' : '#e0f2fe';
  ctx.beginPath();
  ctx.ellipse(sway, -40, 13, 15, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(sway, -40, 32, 16, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawPlane(ctx: CanvasRenderingContext2D, plane: PlaneState, time: number) {
  ctx.save();
  // Distant shadow on island
  ctx.translate(plane.x + 120, plane.y + 120);
  ctx.rotate(plane.angle);
  ctx.fillStyle = 'rgba(9, 14, 24, 0.24)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 86, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(-16, -98, 28, 196);
  ctx.restore();

  ctx.save();
  ctx.translate(plane.x, plane.y);
  ctx.rotate(plane.angle);

  // Contrails
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(-12, -52);
  ctx.lineTo(-160, -52);
  ctx.moveTo(-12, 52);
  ctx.lineTo(-160, 52);
  ctx.stroke();

  // Main wings
  ctx.fillStyle = '#cbd5e1';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(22, -14);
  ctx.lineTo(-22, -108);
  ctx.lineTo(-42, -104);
  ctx.lineTo(-20, -14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(22, 14);
  ctx.lineTo(-22, 108);
  ctx.lineTo(-42, 104);
  ctx.lineTo(-20, 14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Orange livery stripes on wings
  ctx.fillStyle = '#f97316';
  ctx.fillRect(-18, -76, 14, 24);
  ctx.fillRect(-18, 52, 14, 24);

  // Tail fins
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.moveTo(-58, -8);
  ctx.lineTo(-86, -42);
  ctx.lineTo(-98, -36);
  ctx.lineTo(-82, 0);
  ctx.lineTo(-98, 36);
  ctx.lineTo(-86, 42);
  ctx.lineTo(-58, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Fuselage
  ctx.fillStyle = '#f1f5f9';
  ctx.beginPath();
  ctx.ellipse(0, 0, 92, 20, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Racing stripe along fuselage
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(-70, -4, 140, 8);

  // Cockpit glass
  ctx.fillStyle = '#0ea5e9';
  ctx.beginPath();
  ctx.ellipse(54, 0, 18, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Spinning prop blurs
  const spin = Math.abs(Math.sin(time * 40)) * 18 + 6;
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.85)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(22, -52 - spin);
  ctx.lineTo(22, -52 + spin);
  ctx.moveTo(22, 52 - spin);
  ctx.lineTo(22, 52 + spin);
  ctx.stroke();

  ctx.restore();
}

export function renderMinimap(
  ctx: CanvasRenderingContext2D,
  size: number,
  state: RenderState
) {
  const { world, zone, player, plane, pings } = state;
  const s = size / world.size;

  ctx.clearRect(0, 0, size, size);
  ctx.save();

  // Ocean bg
  ctx.fillStyle = '#0c4a6e';
  ctx.fillRect(0, 0, size, size);

  // Island
  ctx.fillStyle = '#479444';
  ctx.beginPath();
  ctx.arc(world.size * 0.5 * s, world.size * 0.5 * s, world.islandRadius * s, 0, Math.PI * 2);
  ctx.fill();

  // Roads
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 2;
  for (const r of world.roads) {
    if (r.points.length < 2) continue;
    ctx.beginPath();
    ctx.moveTo(r.points[0].x * s, r.points[0].y * s);
    for (let i = 1; i < r.points.length; i++) ctx.lineTo(r.points[i].x * s, r.points[i].y * s);
    ctx.stroke();
  }

  // Buildings
  ctx.fillStyle = '#d97706';
  for (const b of world.buildings) {
    ctx.fillRect((b.x - b.w / 2) * s, (b.y - b.h / 2) * s, Math.max(2, b.w * s), Math.max(2, b.h * s));
  }

  // Safe zone exterior tint
  if (zone.currentR > 0) {
    ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
    ctx.beginPath();
    ctx.rect(0, 0, size, size);
    ctx.arc(zone.currentX * s, zone.currentY * s, zone.currentR * s, 0, Math.PI * 2, true);
    ctx.fill('evenodd');

    ctx.strokeStyle = zone.shrinking ? '#ef4444' : '#38bdf8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(zone.currentX * s, zone.currentY * s, zone.currentR * s, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Next safe zone white circle
  if (zone.targetR > 0) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(zone.targetX * s, zone.targetY * s, zone.targetR * s, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Plane flight path
  if (plane) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(plane.startX * s, plane.startY * s);
    ctx.lineTo(plane.endX * s, plane.endY * s);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(plane.x * s, plane.y * s, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Gunfire pings (red radar pulses!)
  for (const ping of pings) {
    if (ping.isPlayer) continue;
    const alpha = Math.max(0, ping.life / ping.maxLife);
    ctx.fillStyle = `rgba(239, 68, 68, ${alpha})`;
    ctx.beginPath();
    ctx.arc(ping.x * s, ping.y * s, 4.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Player directional arrow
  const px = player.x * s;
  const py = player.y * s;
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(player.angle);
  ctx.fillStyle = '#facc15';
  ctx.strokeStyle = '#090e18';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(6, 0);
  ctx.lineTo(-4.5, -4);
  ctx.lineTo(-2.5, 0);
  ctx.lineTo(-4.5, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}
