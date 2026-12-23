import { sound } from './audio';
import { generateClassicMap, generateTrainingMap } from './mapGen';
import { renderGameScene, renderLobbyScene, renderMinimap } from './renderer';
import {
  actorRadiusCheck,
  calculateDamage,
  checkMatchOutcome,
  clamp,
  crateAABB,
  damp,
  dist,
  distSq,
  getBuildingWalls,
  normalizeAngle,
  resolveCircleAABB,
  resolveCircleGlooWall,
  segmentHitsGlooWall,
  segmentIntersectsAABB,
  stepSafeZone,
  ZONE_STAGES,
} from './rules';
import {
  ACTOR_RADIUS,
  Actor,
  AppState,
  BOT_NAMES,
  BotArchetype,
  FloatingText,
  GLOO_HALF_ARC,
  GLOO_MAX_HP,
  GLOO_RADIUS,
  GameMode,
  GlooWall,
  GunfirePing,
  HudSnapshot,
  KillFeedEntry,
  LootItem,
  LootType,
  MEDKIT_CAST_TIME,
  MEDKIT_HEAL,
  MatchPhase,
  PLAYER_MAX_EP,
  PLAYER_MAX_HP,
  Particle,
  PlaneState,
  Projectile,
  SafeZone,
  WEAPONS,
  WeaponId,
  WorldData,
} from './types';

const BOT_COUNT = 17; // 18 total survivors including player
const MAX_PROJECTILES = 140;
const MAX_PARTICLES = 220;
const MAX_FLOATING = 48;

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private onHudUpdate: (snap: HudSnapshot) => void;

  private rafId = 0;
  private lastTs = 0;
  private hudAccum = 0;
  private time = 0;

  private viewW = 1280;
  private viewH = 720;
  private dpr = 1;
  private needsStaticRender = true;

  public appState: AppState = 'title';
  public mode: GameMode = 'classic';
  public phase: MatchPhase = 'lobby';
  public previewWeapon: WeaponId = 'ak47';

  private world: WorldData;
  private actors: Actor[] = [];
  private player!: Actor;
  private glooWalls: GlooWall[] = [];
  private projectiles: Projectile[] = [];
  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];
  private pings: GunfirePing[] = [];
  private killFeed: KillFeedEntry[] = [];
  private feedId = 1;
  private glooId = 1;
  private lootId = 1000;

  private zone!: SafeZone;
  private plane: PlaneState | null = null;

  private camX = 0;
  private camY = 0;
  private zoom = 1;
  private trauma = 0;
  private shakeX = 0;
  private shakeY = 0;
  private hitstop = 0;
  private hitMarker = 0;
  private hitMarkerHeadshot = false;
  private damageVignette = 0;
  private healGlow = 0;
  private survivalTime = 0;
  private totalActors = BOT_COUNT + 1;
  private endDelay = 0;
  private pendingOutcome: 'victory' | 'defeat' | null = null;
  private finalRank = 1;
  private finalVictory = false;
  private stepAccum = 0;

  // Input state
  private keys = new Set<string>();
  private pointerWorldX = 0;
  private pointerWorldY = 0;
  private pointerClientX = 0;
  private pointerClientY = 0;
  private pointerActive = false;
  private mouseFire = false;
  private touchFire = false;
  private joyX = 0;
  private joyY = 0;
  private joyActive = false;

  // Pools
  private ptCursor = 0;
  private prCursor = 0;
  private ftCursor = 0;

  constructor(
    canvas: HTMLCanvasElement,
    onHudUpdate: (snap: HudSnapshot) => void
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not acquire 2D canvas context');
    this.ctx = context;
    this.onHudUpdate = onHudUpdate;

    // Pre-allocate object pools
    for (let i = 0; i < MAX_PROJECTILES; i++) {
      this.projectiles.push({
        active: false,
        ownerId: '',
        x: 0,
        y: 0,
        prevX: 0,
        prevY: 0,
        vx: 0,
        vy: 0,
        damage: 0,
        headshotMult: 2,
        rangeLeft: 0,
        color: '#fde047',
        fromScope: false,
        isEnemy: false,
      });
    }
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        size: 4,
        life: 0,
        maxLife: 1,
        color: '#fff',
        gravity: 0,
      });
    }
    for (let i = 0; i < MAX_FLOATING; i++) {
      this.floatingTexts.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vy: 0,
        text: '',
        color: '#fff',
        scale: 1,
        life: 0,
        maxLife: 1,
        isHeadshot: false,
      });
    }

    this.world = generateClassicMap(2026);
    this.resetWorld('classic', 'lobby');
    this.resize();
    this.bindEvents();
    this.syncBodyState();
    this.emitHud();
    this.lastTs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  public setMinimapCanvas(el: HTMLCanvasElement | null) {
    this.minimapCanvas = el;
  }

  public destroy() {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.canvas.removeEventListener('contextmenu', this.handleContextMenu);
  }

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleVisibility);
    this.canvas.addEventListener('pointermove', this.handlePointerMove);
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointerup', this.handlePointerUp);
    this.canvas.addEventListener('contextmenu', this.handleContextMenu);
  }

  private handleResize = () => this.resize();

  public resize() {
    const parent = this.canvas.parentElement;
    const rect = parent ? parent.getBoundingClientRect() : { width: window.innerWidth, height: window.innerHeight };
    this.viewW = Math.max(320, Math.floor(rect.width));
    this.viewH = Math.max(320, Math.floor(rect.height));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.floor(this.viewW * this.dpr);
    this.canvas.height = Math.floor(this.viewH * this.dpr);
    this.canvas.style.width = `${this.viewW}px`;
    this.canvas.style.height = `${this.viewH}px`;
    this.needsStaticRender = true;
  }

  private handleContextMenu = (e: MouseEvent) => e.preventDefault();

  private handleBlur = () => {
    this.keys.clear();
    this.mouseFire = false;
    this.touchFire = false;
    this.joyActive = false;
    this.joyX = 0;
    this.joyY = 0;
  };

  private handleVisibility = () => {
    if (document.hidden) this.handleBlur();
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    const rect = this.canvas.getBoundingClientRect();
    this.pointerClientX = e.clientX - rect.left;
    this.pointerClientY = e.clientY - rect.top;
    this.pointerActive = true;
    this.updatePointerWorld();
  };

  private handlePointerDown = (e: PointerEvent) => {
    sound.unlock();
    if (this.appState !== 'playing') return;
    if (e.pointerType === 'touch') return;
    const rect = this.canvas.getBoundingClientRect();
    this.pointerClientX = e.clientX - rect.left;
    this.pointerClientY = e.clientY - rect.top;
    this.pointerActive = true;
    this.updatePointerWorld();
    if (e.button === 0 && this.phase === 'ground') {
      this.mouseFire = true;
    } else if (e.button === 2 && this.phase === 'ground') {
      this.toggleScope();
    }
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    if (e.button === 0) this.mouseFire = false;
  };

  private updatePointerWorld() {
    this.pointerWorldX = (this.pointerClientX - this.viewW / 2) / this.zoom + this.camX;
    this.pointerWorldY = (this.pointerClientY - this.viewH / 2) / this.zoom + this.camY;
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    sound.unlock();
    const code = e.code;

    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    if (this.appState === 'title') {
      if (code === 'Enter' || code === 'Space') {
        this.startMatch(this.mode);
      }
      return;
    }

    if (this.appState === 'gameover') {
      if (code === 'Enter' || code === 'Space') {
        this.startMatch(this.mode);
      }
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (!e.repeat) this.togglePause();
      return;
    }

    if (code === 'KeyM' && !e.repeat) {
      this.toggleMute();
      return;
    }

    if (this.appState !== 'playing') return;

    this.keys.add(code);

    if (e.repeat) return;

    if (this.phase === 'plane' && (code === 'Space' || code === 'KeyF' || code === 'KeyE')) {
      this.ejectFromPlane();
      return;
    }

    if (this.phase === 'ground') {
      if (code === 'Space') this.jump();
      if (code === 'KeyC') this.toggleCrouch();
      if (code === 'KeyR') this.startReload();
      if (code === 'KeyG' || code === 'KeyQ') this.deployGlooWall();
      if (code === 'KeyH' || code === 'Digit4') this.useMedkit();
      if (code === 'Digit1') this.switchWeapon(0);
      if (code === 'Digit2') this.switchWeapon(1);
      if (code === 'Digit3') this.switchWeapon(2);
      if (code === 'KeyE' || code === 'KeyF') this.pickupNearestLoot();
      if (code === 'ShiftLeft' || code === 'ShiftRight') this.toggleScope();
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  // --- Public UI / Mobile Control API ---

  public setMode(mode: GameMode) {
    this.mode = mode;
    this.emitHud();
  }

  public setPreviewWeapon(weapon: WeaponId) {
    this.previewWeapon = weapon;
    sound.unlock();
    sound.playReload(true);
  }

  public startMatch(mode: GameMode = this.mode, fromGesture = true) {
    if (fromGesture) sound.unlock();
    this.mode = mode;
    this.keys.clear();
    this.mouseFire = false;
    this.touchFire = false;
    this.joyActive = false;
    this.joyX = 0;
    this.joyY = 0;
    this.pendingOutcome = null;
    this.endDelay = 0;

    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }

    this.resetWorld(mode, mode === 'training' ? 'ground' : 'plane');
    this.appState = 'playing';
    this.syncBodyState();
    this.emitHud();
  }

  public returnToLobby() {
    this.keys.clear();
    this.mouseFire = false;
    this.touchFire = false;
    this.pendingOutcome = null;
    this.endDelay = 0;
    this.appState = 'title';
    this.phase = 'lobby';
    this.resetWorld(this.mode, 'lobby');
    this.syncBodyState();
    this.emitHud();
  }

  public togglePause() {
    if (this.appState === 'playing') {
      this.appState = 'paused';
      this.keys.clear();
      this.mouseFire = false;
      this.touchFire = false;
    } else if (this.appState === 'paused') {
      this.appState = 'playing';
      this.lastTs = performance.now();
    }
    this.syncBodyState();
    this.emitHud();
  }

  public toggleMute() {
    sound.unlock();
    sound.toggleMute();
    this.emitHud();
  }

  public setJoystick(dx: number, dy: number, active: boolean) {
    this.joyX = dx;
    this.joyY = dy;
    this.joyActive = active;
  }

  public setTouchFire(firing: boolean) {
    sound.unlock();
    this.touchFire = firing;
  }

  public ejectFromPlane() {
    if (this.phase !== 'plane' || !this.plane) return;
    sound.unlock();
    sound.playEject();
    this.phase = 'parachute';
    this.player.x = this.plane.x;
    this.player.y = this.plane.y;
    this.player.z = 160;
    this.player.airborne = true;
    this.player.angle = this.plane.angle;
    this.syncBodyState();
    this.emitHud();
  }

  public jump() {
    if (this.phase !== 'ground' || !this.player.alive) return;
    if (this.player.z <= 0.1) {
      this.player.vz = 260;
      this.player.crouching = false;
      this.spawnBurst(this.player.x, this.player.y, 0, '#d6c5a3', 5, 70);
    }
  }

  public toggleCrouch() {
    if (this.phase !== 'ground' || !this.player.alive) return;
    this.player.crouching = !this.player.crouching;
    this.emitHud();
  }

  public toggleScope() {
    if (this.phase !== 'ground' || !this.player.alive) return;
    if (this.player.activeSlot === 2) return;
    this.player.scoping = !this.player.scoping;
    this.emitHud();
  }

  public switchWeapon(slot: 0 | 1 | 2) {
    if (!this.player.alive) return;
    if (this.player.activeSlot === slot) return;
    this.player.activeSlot = slot;
    this.player.reloading = false;
    this.player.reloadTimer = 0;
    if (slot === 2) this.player.scoping = false;
    sound.playReload(false);
    this.emitHud();
  }

  public startReload() {
    const a = this.player;
    if (!a.alive || a.reloading || a.activeSlot === 2) return;
    const slot = a.slots[a.activeSlot];
    const def = WEAPONS[slot.id];
    if (slot.mag >= def.magSize || (this.mode === 'classic' && slot.reserve <= 0)) return;
    a.reloading = true;
    a.reloadDuration = def.reloadTime;
    a.reloadTimer = def.reloadTime;
    a.healing = false;
    sound.playReload(false);
    this.emitHud();
  }

  public deployGlooWall(actor: Actor = this.player): boolean {
    if (this.phase !== 'ground' || !actor.alive) return false;
    if (actor.glooCount <= 0) return false;

    actor.glooCount -= 1;
    const wall: GlooWall = {
      id: `gloo_${this.glooId++}`,
      ownerId: actor.id,
      x: actor.x,
      y: actor.y,
      angle: actor.angle,
      radius: GLOO_RADIUS,
      halfArc: GLOO_HALF_ARC,
      hp: GLOO_MAX_HP,
      maxHp: GLOO_MAX_HP,
      spawnAnim: 0,
      hitFlash: 0,
    };
    this.glooWalls.push(wall);
    if (this.glooWalls.length > 18) this.glooWalls.shift();

    const fx = actor.x + Math.cos(actor.angle) * GLOO_RADIUS;
    const fy = actor.y + Math.sin(actor.angle) * GLOO_RADIUS;
    this.spawnBurst(fx, fy, 10, '#7dd3fc', 12, 130);
    this.spawnRing(fx, fy, 8, '#e0f2fe', 46);
    if (actor.isPlayer) {
      sound.playGlooDeploy();
      this.trauma = Math.min(1, this.trauma + 0.25);
      this.emitHud();
    }
    return true;
  }

  public useMedkit() {
    const a = this.player;
    if (this.phase !== 'ground' || !a.alive) return;
    if (a.medkitCount <= 0 || a.healing || a.hp >= a.maxHp) return;
    a.healing = true;
    a.healTimer = MEDKIT_CAST_TIME;
    a.scoping = false;
    sound.playMedkit(false);
    this.emitHud();
  }

  public pickupNearestLoot() {
    if (this.phase !== 'ground' || !this.player.alive) return;
    const loot = this.findNearestLoot(this.player.x, this.player.y, 76);
    if (!loot) return;
    this.applyLoot(this.player, loot, true);
    this.emitHud();
  }

  private syncBodyState() {
    document.body.dataset.state = this.appState;
    document.body.dataset.phase = this.phase;
    this.needsStaticRender = true;
  }

  private resetWorld(mode: GameMode, initialPhase: MatchPhase) {
    this.world = mode === 'training' ? generateTrainingMap() : generateClassicMap(Math.floor(Math.random() * 9000) + 100);
    this.phase = initialPhase;
    this.actors = [];
    this.glooWalls = [];
    this.pings = [];
    this.killFeed = [];
    this.survivalTime = 0;
    this.damageVignette = 0;
    this.healGlow = 0;
    this.hitstop = 0;
    this.hitMarker = 0;
    this.trauma = 0;
    for (const p of this.projectiles) p.active = false;
    for (const pt of this.particles) pt.active = false;
    for (const ft of this.floatingTexts) ft.active = false;

    const c = this.world.size / 2;

    // Safe Zone
    const initR = mode === 'training' ? this.world.islandRadius * 1.4 : this.world.islandRadius * 1.02;
    const targetR = mode === 'training' ? initR : initR * ZONE_STAGES[0].ratio;
    const shiftA = Math.random() * Math.PI * 2;
    const shiftD = mode === 'training' ? 0 : Math.random() * 240;
    this.zone = {
      currentX: c,
      currentY: c,
      currentR: initR,
      startX: c,
      startY: c,
      startR: initR,
      targetX: c + Math.cos(shiftA) * shiftD,
      targetY: c + Math.sin(shiftA) * shiftD,
      targetR,
      stage: 0,
      shrinking: false,
      timer: mode === 'training' ? 999 : ZONE_STAGES[0].wait,
      duration: ZONE_STAGES[0].wait,
      dps: ZONE_STAGES[0].dps,
    };

    // Player setup
    const startWeapon = this.previewWeapon === 'fist' ? 'ak47' : this.previewWeapon;
    this.player = this.makeActor({
      id: 'player',
      name: 'DESI_HERO',
      isPlayer: true,
      archetype: 'rusher',
      x: c,
      y: mode === 'training' ? c + 190 : c,
      shirtColor: '#dc2626',
      pantsColor: '#1e293b',
      skinColor: '#d9a06c',
      hatColor: '#ef4444',
    });

    if (mode === 'training') {
      this.player.slots = [
        { id: 'ak47', mag: WEAPONS.ak47.magSize, reserve: 360 },
        { id: 'm1887', mag: WEAPONS.m1887.magSize, reserve: 98 },
        { id: 'fist', mag: 0, reserve: 0 },
      ];
      this.player.glooCount = 8;
      this.player.medkitCount = 5;
      this.player.vestLevel = 2;
      this.player.helmetLevel = 2;
      this.player.ep = 120;
    } else {
      this.player.slots = [
        { id: startWeapon, mag: WEAPONS[startWeapon].magSize, reserve: WEAPONS[startWeapon].ammoPerPickup * 2 },
        { id: 'm1887', mag: WEAPONS.m1887.magSize, reserve: 18 },
        { id: 'fist', mag: 0, reserve: 0 },
      ];
      this.player.glooCount = 3;
      this.player.medkitCount = 2;
      this.player.ep = 50;
    }
    this.player.angle = -Math.PI / 2;
    this.actors.push(this.player);

    // Plane setup for Classic Match
    if (mode === 'classic' && initialPhase === 'plane') {
      const a = Math.random() * Math.PI * 2;
      const distEdge = this.world.islandRadius + 180;
      const sx = c + Math.cos(a) * distEdge;
      const sy = c + Math.sin(a) * distEdge;
      const ex = c - Math.cos(a) * distEdge;
      const ey = c - Math.sin(a) * distEdge;
      this.plane = {
        startX: sx,
        startY: sy,
        endX: ex,
        endY: ey,
        x: sx,
        y: sy,
        angle: Math.atan2(ey - sy, ex - sx),
        progress: 0,
        duration: 15,
      };
      this.player.x = sx;
      this.player.y = sy;
      this.player.airborne = true;
      this.player.z = 160;
    } else {
      this.plane = null;
    }

    // Bots setup
    const shirts = ['#0284c7', '#7c3aed', '#059669', '#d97706', '#db2777', '#4f46e5', '#0f766e'];
    const archetypes: BotArchetype[] = ['rusher', 'sniper', 'flanker'];
    const count = mode === 'training' ? 6 : BOT_COUNT;
    this.totalActors = count + 1;

    for (let i = 0; i < count; i++) {
      const arch = archetypes[i % archetypes.length];
      const isDummy = mode === 'training' && i < 3;
      let bx = c;
      let by = c;
      if (mode === 'training') {
        if (isDummy) {
          bx = c - 170 + i * 170;
          by = c - 110;
        } else {
          const ang = ((i - 3) / 3) * Math.PI * 2;
          bx = c + Math.cos(ang) * 320;
          by = c + Math.sin(ang) * 240 - 80;
        }
      } else {
        const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
        const rad = 280 + Math.random() * (this.world.islandRadius - 420);
        bx = c + Math.cos(ang) * rad;
        by = c + Math.sin(ang) * rad;
      }

      const bot = this.makeActor({
        id: `bot_${i + 1}`,
        name: isDummy ? `Target_${i + 1}` : BOT_NAMES[i % BOT_NAMES.length],
        isPlayer: false,
        isDummy,
        archetype: arch,
        x: bx,
        y: by,
        shirtColor: isDummy ? '#f59e0b' : shirts[i % shirts.length],
        pantsColor: '#1f2937',
        skinColor: i % 2 === 0 ? '#c68b59' : '#e0ac7e',
        hatColor: isDummy ? '#b91c1c' : '#1e293b',
      });

      const primary: WeaponId = arch === 'sniper' ? 'm4a1' : arch === 'rusher' ? 'm1887' : 'ak47';
      bot.slots = [
        { id: primary, mag: WEAPONS[primary].magSize, reserve: 180 },
        { id: 'ak47', mag: WEAPONS.ak47.magSize, reserve: 120 },
        { id: 'fist', mag: 0, reserve: 0 },
      ];
      bot.vestLevel = isDummy ? 0 : Math.random() < 0.45 ? 1 : 0;
      bot.helmetLevel = isDummy ? 0 : Math.random() < 0.3 ? 1 : 0;
      bot.glooCount = isDummy ? 0 : 2;
      bot.hp = isDummy ? 160 : 155;
      bot.maxHp = bot.hp;
      bot.ghostHp = bot.hp;

      if (mode === 'classic' && initialPhase === 'plane') {
        bot.airborne = true;
        bot.z = 160;
        bot.ejectDelay = 0.8 + Math.random() * 8.5;
        if (this.plane) {
          bot.x = this.plane.startX;
          bot.y = this.plane.startY;
        }
      }
      this.actors.push(bot);
    }

    this.camX = this.player.x;
    this.camY = this.player.y;
  }

  private makeActor(opts: {
    id: string;
    name: string;
    isPlayer: boolean;
    isDummy?: boolean;
    archetype: BotArchetype;
    x: number;
    y: number;
    shirtColor: string;
    pantsColor: string;
    skinColor: string;
    hatColor: string;
  }): Actor {
    return {
      ...opts,
      z: 0,
      vz: 0,
      vx: 0,
      vy: 0,
      angle: 0,
      hp: PLAYER_MAX_HP,
      maxHp: PLAYER_MAX_HP,
      ep: 0,
      maxEp: PLAYER_MAX_EP,
      ghostHp: PLAYER_MAX_HP,
      vestLevel: 0,
      helmetLevel: 0,
      glooCount: 0,
      medkitCount: 0,
      slots: [
        { id: 'ak47', mag: 30, reserve: 60 },
        { id: 'm1887', mag: 2, reserve: 14 },
        { id: 'fist', mag: 0, reserve: 0 },
      ],
      activeSlot: 0,
      crouching: false,
      scoping: false,
      fireCooldown: 0,
      reloading: false,
      reloadTimer: 0,
      reloadDuration: 1.5,
      healing: false,
      healTimer: 0,
      walkDist: 0,
      muzzleFlash: 0,
      hitFlash: 0,
      recoilOffset: 0,
      kills: 0,
      damageDealt: 0,
      headshots: 0,
      alive: true,
      koTimer: 0,
      koAngle: 0,
      airborne: false,
      aiState: 'roam',
      aiTimer: 0.5 + Math.random(),
      aiTargetX: opts.x,
      aiTargetY: opts.y,
      aiTargetId: null,
      aiStrafeDir: Math.random() < 0.5 ? 1 : -1,
      aiWindup: 0,
      aiBurstCount: 0,
      aiGlooCooldown: 0,
      lastFireSoundAt: 0,
    };
  }

  // --- Main Loop ---

  private loop = (ts: number) => {
    const rawDt = (ts - this.lastTs) / 1000;
    this.lastTs = ts;
    const dt = Math.min(Math.max(rawDt, 0), 0.05);
    this.time += dt;

    if (this.appState === 'title') {
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      renderLobbyScene(this.ctx, this.viewW, this.viewH, this.time, this.previewWeapon);
      this.rafId = requestAnimationFrame(this.loop);
      return;
    }

    if (this.appState === 'playing') {
      this.update(dt);
      this.render();
    } else if (this.needsStaticRender) {
      this.needsStaticRender = false;
      this.render();
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  private update(dt: number) {
    // Camera shake decays even during hitstop
    this.trauma = Math.max(0, this.trauma - dt * 2.4);
    const shakeMag = this.trauma * this.trauma * 14;
    this.shakeX = (Math.random() * 2 - 1) * shakeMag;
    this.shakeY = (Math.random() * 2 - 1) * shakeMag;

    this.hitMarker = Math.max(0, this.hitMarker - dt * 4.5);
    this.damageVignette = Math.max(0, this.damageVignette - dt * 1.4);
    this.healGlow = Math.max(0, this.healGlow - dt * 1.2);

    // Handle hitstop freeze for juicy headshot/kill impact
    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - dt);
      return;
    }

    // Delayed end transition for dramatic beat
    if (this.pendingOutcome) {
      this.endDelay -= dt;
      this.updateParticles(dt);
      this.updateFloatingTexts(dt);
      if (this.endDelay <= 0) {
        this.finalVictory = this.pendingOutcome === 'victory';
        this.finalRank = this.finalVictory ? 1 : this.countAlive() + 1;
        this.pendingOutcome = null;
        this.appState = 'gameover';
        this.syncBodyState();
        this.emitHud();
      }
      return;
    }

    this.survivalTime += dt;

    // Airplane phase update
    if (this.plane) {
      this.plane.progress += dt / this.plane.duration;
      const p = clamp(this.plane.progress, 0, 1);
      this.plane.x = this.plane.startX + (this.plane.endX - this.plane.startX) * p;
      this.plane.y = this.plane.startY + (this.plane.endY - this.plane.startY) * p;

      if (this.phase === 'plane') {
        this.player.x = this.plane.x;
        this.player.y = this.plane.y;
        this.player.angle = this.plane.angle;
        if (this.plane.progress >= 0.85) {
          this.ejectFromPlane();
        }
      }

      // Eject bots progressively over island
      for (const a of this.actors) {
        if (!a.isPlayer && a.alive && a.airborne && a.ejectDelay !== undefined) {
          a.ejectDelay -= dt;
          if (a.ejectDelay <= 0) {
            a.x = this.plane.x + (Math.random() - 0.5) * 90;
            a.y = this.plane.y + (Math.random() - 0.5) * 90;
            a.ejectDelay = undefined;
          } else {
            a.x = this.plane.x;
            a.y = this.plane.y;
          }
        }
      }

      if (this.plane.progress >= 1) {
        this.plane = null;
      }
    }

    // Safe Zone progression (Classic only)
    if (this.mode === 'classic' && this.phase !== 'lobby') {
      stepSafeZone(this.zone, dt);
    }

    // Update actors
    this.updatePlayer(dt);
    for (const a of this.actors) {
      if (!a.isPlayer) this.updateBot(a, dt);
      if (!a.alive && a.koTimer > 0) a.koTimer = Math.max(0, a.koTimer - dt);
    }

    // Update Gloo walls
    for (let i = this.glooWalls.length - 1; i >= 0; i--) {
      const gw = this.glooWalls[i];
      gw.spawnAnim = Math.min(1, gw.spawnAnim + dt * 6);
      gw.hitFlash = Math.max(0, gw.hitFlash - dt * 8);
      if (gw.hp <= 0) {
        const fx = gw.x + Math.cos(gw.angle) * gw.radius;
        const fy = gw.y + Math.sin(gw.angle) * gw.radius;
        this.spawnBurst(fx, fy, 12, '#7dd3fc', 16, 170);
        this.glooWalls.splice(i, 1);
      }
    }

    // Update projectiles, particles, texts, pings, kill feed
    this.updateProjectiles(dt);
    this.updateParticles(dt);
    this.updateFloatingTexts(dt);

    for (let i = this.pings.length - 1; i >= 0; i--) {
      this.pings[i].life -= dt;
      if (this.pings[i].life <= 0) this.pings.splice(i, 1);
    }
    for (let i = this.killFeed.length - 1; i >= 0; i--) {
      this.killFeed[i].life -= dt;
      if (this.killFeed[i].life <= 0) this.killFeed.splice(i, 1);
    }

    // Smooth camera framing
    const isPortrait = this.viewH > this.viewW;
    const baseZoom = isPortrait
      ? clamp(this.viewW / 610, 0.62, 0.92)
      : clamp(Math.min(this.viewW / 1080, this.viewH / 640), 0.78, 1.08);
    const targetZoom =
      this.phase === 'plane'
        ? baseZoom * 0.56
        : this.phase === 'parachute'
          ? baseZoom * (0.62 + (1 - clamp(this.player.z / 160, 0, 1)) * 0.38)
          : this.player.scoping
            ? baseZoom * 0.88
            : baseZoom;
    this.zoom = damp(this.zoom, targetZoom, 6, dt);

    let lookX = this.player.x;
    let lookY = this.player.y;
    if (this.phase === 'ground' && this.pointerActive && this.player.scoping) {
      lookX += Math.cos(this.player.angle) * 95;
      lookY += Math.sin(this.player.angle) * 95;
    }
    this.camX = damp(this.camX, lookX, 8, dt);
    this.camY = damp(this.camY, lookY, 8, dt);
    if (this.pointerActive) this.updatePointerWorld();

    // Check Booyah / Defeat outcome
    const alive = this.countAlive();
    const outcome = checkMatchOutcome(alive, this.player.alive, this.mode);
    if (outcome !== 'ongoing' && !this.pendingOutcome) {
      this.pendingOutcome = outcome;
      this.endDelay = outcome === 'victory' ? 0.55 : 0.65;
      if (outcome === 'victory') sound.playBooyah();
      else sound.playDefeat();
    }

    // Throttled HUD updates (~12Hz)
    this.hudAccum += dt;
    if (this.hudAccum >= 0.08) {
      this.hudAccum = 0;
      this.emitHud();
    }
  }

  private updatePlayer(dt: number) {
    const p = this.player;
    if (!p.alive) return;

    // Ghost HP trailing bar
    p.ghostHp = damp(p.ghostHp, p.hp, 4.5, dt);
    p.muzzleFlash = Math.max(0, p.muzzleFlash - dt * 16);
    p.hitFlash = Math.max(0, p.hitFlash - dt * 12);
    p.recoilOffset = damp(p.recoilOffset, 0, 18, dt);
    p.fireCooldown = Math.max(0, p.fireCooldown - dt);

    // EP gradually converts to HP (iconic Free Fire mushroom/EP perk)
    if (p.ep > 0 && p.hp < p.maxHp) {
      const conv = Math.min(p.ep, 2.5 * dt, p.maxHp - p.hp);
      p.ep -= conv;
      p.hp += conv;
    }

    // Movement vector from keyboard OR virtual joystick
    let mx = 0;
    let my = 0;
    if (this.joyActive) {
      mx = this.joyX;
      my = this.joyY;
    } else {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) my -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) my += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
      const len = Math.hypot(mx, my);
      if (len > 1) {
        mx /= len;
        my /= len;
      }
    }

    if (this.phase === 'plane') return;

    if (this.phase === 'parachute') {
      const glideSpeed = 290;
      p.x += mx * glideSpeed * dt;
      p.y += my * glideSpeed * dt;
      const clamped = actorRadiusCheck(p.x, p.y, this.world.islandRadius - 60, this.world.size / 2, this.world.size / 2);
      p.x = clamped.x;
      p.y = clamped.y;
      if (Math.hypot(mx, my) > 0.1) {
        p.angle = Math.atan2(my, mx);
      }
      p.z -= 28 * dt;
      if (p.z <= 0) {
        p.z = 0;
        p.airborne = false;
        this.phase = 'ground';
        this.spawnRing(p.x, p.y, 4, '#facc15', 38);
        this.spawnBurst(p.x, p.y, 2, '#d6c5a3', 10, 110);
        sound.playFootstep();
        this.syncBodyState();
        this.emitHud();
      }
      return;
    }

    // Ground phase movement
    const speed = p.healing ? 95 : p.crouching ? 148 : p.scoping ? 175 : 242;
    p.vx = mx * speed;
    p.vy = my * speed;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    this.resolveActorWorld(p);

    const moved = Math.hypot(p.vx, p.vy) * dt;
    if (moved > 0.2 && p.z <= 0.5) {
      p.walkDist += moved;
      this.stepAccum += moved;
      if (this.stepAccum > 52) {
        this.stepAccum = 0;
        sound.playFootstep();
      }
    }

    // Jump gravity
    if (p.z > 0 || p.vz > 0) {
      p.z += p.vz * dt;
      p.vz -= 760 * dt;
      if (p.z <= 0) {
        p.z = 0;
        p.vz = 0;
      }
    }

    // Aiming: desktop uses cursor; mobile auto-locks nearest visible enemy when firing/scoping
    if (this.pointerActive && !this.touchFire && !this.joyActive) {
      p.angle = Math.atan2(this.pointerWorldY - p.y, this.pointerWorldX - p.x);
    } else if (this.touchFire || this.player.scoping) {
      const target = this.findAutoAimTarget(p, 580);
      if (target) {
        const desired = Math.atan2(target.y - p.y, target.x - p.x);
        p.angle += normalizeAngle(desired - p.angle) * (1 - Math.exp(-16 * dt));
      } else if (Math.hypot(mx, my) > 0.2) {
        p.angle = Math.atan2(my, mx);
      }
    } else if (Math.hypot(mx, my) > 0.2) {
      p.angle = Math.atan2(my, mx);
    }

    // Reload timer
    if (p.reloading) {
      p.reloadTimer -= dt;
      if (p.reloadTimer <= 0) {
        this.finishReload(p);
      }
    }

    // Healing timer
    if (p.healing) {
      p.healTimer -= dt;
      if (p.healTimer <= 0) {
        p.healing = false;
        p.hp = Math.min(p.maxHp, p.hp + MEDKIT_HEAL);
        this.healGlow = 0.45;
        this.spawnRing(p.x, p.y, 12, '#4ade80', 42);
        sound.playMedkit(true);
        this.emitHud();
      }
    }

    // Firing
    if ((this.mouseFire || this.touchFire) && !p.reloading && p.fireCooldown <= 0) {
      p.healing = false;
      this.fireWeapon(p);
    }

    // Auto-pickup essentials (ammo, medkit, gloo, upgrade armor)
    this.autoPickupFor(p);

    // Training restock pads
    if (this.world.trainingPads) {
      for (const pad of this.world.trainingPads) {
        if (dist(p.x, p.y, pad.x, pad.y) < 42) {
          if (pad.type === 'gloo' && p.glooCount < 10) {
            p.glooCount = 10;
            sound.playPickup();
            this.spawnText(p.x, p.y - 16, 'GLOO MAX', '#38bdf8', 0.95, false);
          } else if (pad.type === 'medkit' && p.medkitCount < 8) {
            p.medkitCount = 8;
            sound.playPickup();
            this.spawnText(p.x, p.y - 16, 'MEDKITS MAX', '#4ade80', 0.95, false);
          } else if (pad.type === 'ammo') {
            p.slots[0].reserve = 360;
            p.slots[1].reserve = 98;
            sound.playPickup();
          }
        }
      }
    }

    // Zone damage outside blue circle
    if (this.mode === 'classic') {
      const outside = distSq(p.x, p.y, this.zone.currentX, this.zone.currentY) > this.zone.currentR * this.zone.currentR;
      if (outside) {
        p.hp -= this.zone.dps * dt;
        this.damageVignette = Math.max(this.damageVignette, 0.34);
        if (p.hp <= 0) {
          p.hp = 0;
          this.eliminateActor(p, null, 'Blue Zone', false);
        }
      }
    }
  }

  private updateBot(b: Actor, dt: number) {
    if (!b.alive) return;

    b.ghostHp = damp(b.ghostHp, b.hp, 4, dt);
    b.muzzleFlash = Math.max(0, b.muzzleFlash - dt * 16);
    b.hitFlash = Math.max(0, b.hitFlash - dt * 12);
    b.recoilOffset = damp(b.recoilOffset, 0, 18, dt);
    b.fireCooldown = Math.max(0, b.fireCooldown - dt);
    b.aiGlooCooldown = Math.max(0, b.aiGlooCooldown - dt);

    if (b.isDummy) {
      // Target dummies gently sway
      b.angle = Math.PI / 2 + Math.sin(this.time * 1.1 + b.x * 0.01) * 0.2;
      return;
    }

    if (b.airborne) {
      if (b.ejectDelay !== undefined) return; // still on plane
      b.z -= 38 * dt;
      // Steer toward center compounds
      const dx = this.zone.targetX - b.x;
      const dy = this.zone.targetY - b.y;
      const d = Math.hypot(dx, dy);
      if (d > 40) {
        b.x += (dx / d) * 140 * dt;
        b.y += (dy / d) * 140 * dt;
        b.angle = Math.atan2(dy, dx);
      }
      if (b.z <= 0) {
        b.z = 0;
        b.airborne = false;
      }
      return;
    }

    if (b.reloading) {
      b.reloadTimer -= dt;
      if (b.reloadTimer <= 0) this.finishReload(b);
      return;
    }

    // Outside safe zone? Prioritize rotating inside
    const distFromZone = dist(b.x, b.y, this.zone.currentX, this.zone.currentY);
    const outside = this.mode === 'classic' && distFromZone > this.zone.currentR - 40;
    if (outside && distFromZone > this.zone.currentR) {
      b.hp -= this.zone.dps * dt;
      if (b.hp <= 0) {
        b.hp = 0;
        this.eliminateActor(b, null, 'Blue Zone', false);
        return;
      }
    }

    // Scan for nearest grounded opponent (player or other bot)
    let enemy: Actor | null = null;
    let bestD = b.archetype === 'sniper' ? 560 : b.archetype === 'flanker' ? 460 : 390;
    for (const other of this.actors) {
      if (other.id === b.id || !other.alive || other.airborne) continue;
      if (this.mode === 'training' && !other.isPlayer) continue;
      const d = dist(b.x, b.y, other.x, other.y);
      if (d < bestD) {
        bestD = d;
        enemy = other;
      }
    }

    b.aiTimer -= dt;
    let moveX = 0;
    let moveY = 0;

    if (outside) {
      const a = Math.atan2(this.zone.targetY - b.y, this.zone.targetX - b.x);
      moveX = Math.cos(a);
      moveY = Math.sin(a);
      b.angle = a;
      b.aiWindup = 0;
    } else if (enemy) {
      const angTo = Math.atan2(enemy.y - b.y, enemy.x - b.x);
      b.angle += normalizeAngle(angTo - b.angle) * (1 - Math.exp(-7 * dt));

      // Archetype movement policies
      if (b.archetype === 'rusher') {
        if (bestD > 140) {
          moveX = Math.cos(angTo);
          moveY = Math.sin(angTo);
        } else {
          moveX = Math.cos(angTo + (Math.PI / 2) * b.aiStrafeDir) * 0.8;
          moveY = Math.sin(angTo + (Math.PI / 2) * b.aiStrafeDir) * 0.8;
        }
      } else if (b.archetype === 'sniper') {
        if (bestD < 240) {
          moveX = -Math.cos(angTo) * 0.85;
          moveY = -Math.sin(angTo) * 0.85;
        } else if (bestD > 420) {
          moveX = Math.cos(angTo) * 0.6;
          moveY = Math.sin(angTo) * 0.6;
        } else {
          moveX = Math.cos(angTo + (Math.PI / 2) * b.aiStrafeDir) * 0.5;
          moveY = Math.sin(angTo + (Math.PI / 2) * b.aiStrafeDir) * 0.5;
        }
      } else {
        // Flanker orbits laterally
        const orbitAng = angTo + (Math.PI * 0.42) * b.aiStrafeDir;
        moveX = Math.cos(orbitAng);
        moveY = Math.sin(orbitAng);
      }

      if (b.aiTimer <= 0) {
        b.aiTimer = 1.1 + Math.random() * 1.1;
        b.aiStrafeDir *= -1;
      }

      // Defensive Gloo Wall deployment when hurt
      if (b.hp < b.maxHp * 0.48 && b.glooCount > 0 && b.aiGlooCooldown <= 0 && !enemy.isDummy) {
        b.angle = angTo;
        this.deployGlooWall(b);
        b.aiGlooCooldown = 7 + Math.random() * 5;
      }

      // Fair windup telegraph before shooting
      if (this.hasLineOfSight(b.x, b.y, enemy.x, enemy.y)) {
        if (b.aiWindup > 0) {
          b.aiWindup -= dt;
        } else if (b.fireCooldown <= 0) {
          if (b.aiBurstCount <= 0) {
            b.aiWindup = this.mode === 'training' ? 0.65 : 0.45; // crisp visual ! warning before next burst
            b.aiBurstCount = this.mode === 'training' ? 1 : 2 + Math.floor(Math.random() * 2);
          } else {
            this.fireWeapon(b);
            b.aiBurstCount -= 1;
            b.fireCooldown += this.mode === 'training' ? 0.95 : 0.34;
          }
        }
      } else {
        b.aiWindup = 0.28;
      }
    } else {
      b.aiWindup = 0;
      if (b.aiTimer <= 0) {
        b.aiTimer = 2.4 + Math.random() * 2;
        const a = Math.random() * Math.PI * 2;
        const r = Math.random() * Math.max(120, this.zone.targetR * 0.8);
        b.aiTargetX = this.zone.targetX + Math.cos(a) * r;
        b.aiTargetY = this.zone.targetY + Math.sin(a) * r;
      }
      const dx = b.aiTargetX - b.x;
      const dy = b.aiTargetY - b.y;
      const d = Math.hypot(dx, dy);
      if (d > 24) {
        moveX = dx / d;
        moveY = dy / d;
        b.angle = Math.atan2(dy, dx);
      }
    }

    const botSpeed = b.archetype === 'flanker' ? 168 : b.archetype === 'rusher' ? 158 : 138;
    b.x += moveX * botSpeed * dt;
    b.y += moveY * botSpeed * dt;
    this.resolveActorWorld(b);
    b.walkDist += Math.hypot(moveX, moveY) * botSpeed * dt;
  }

  private resolveActorWorld(a: Actor) {
    const island = actorRadiusCheck(a.x, a.y, this.world.islandRadius - 62, this.world.size / 2, this.world.size / 2);
    a.x = island.x;
    a.y = island.y;

    for (const b of this.world.buildings) {
      if (Math.abs(a.x - b.x) > b.w + 40 || Math.abs(a.y - b.y) > b.h + 40) continue;
      for (const wall of getBuildingWalls(b)) {
        const res = resolveCircleAABB(a.x, a.y, ACTOR_RADIUS, wall.minX, wall.minY, wall.maxX, wall.maxY);
        a.x = res.x;
        a.y = res.y;
      }
    }

    for (const crate of this.world.crates) {
      if (crate.hp <= 0) continue;
      const box = crateAABB(crate);
      const res = resolveCircleAABB(a.x, a.y, ACTOR_RADIUS, box.minX, box.minY, box.maxX, box.maxY);
      a.x = res.x;
      a.y = res.y;
    }

    for (const rock of this.world.rocks) {
      const dx = a.x - rock.x;
      const dy = a.y - rock.y;
      const minD = ACTOR_RADIUS + rock.radius * 0.88;
      const d = Math.hypot(dx, dy);
      if (d < minD && d > 1e-4) {
        a.x = rock.x + (dx / d) * minD;
        a.y = rock.y + (dy / d) * minD;
      }
    }

    for (const gw of this.glooWalls) {
      const res = resolveCircleGlooWall(a.x, a.y, ACTOR_RADIUS, gw);
      a.x = res.x;
      a.y = res.y;
    }
  }

  private hasLineOfSight(x1: number, y1: number, x2: number, y2: number): boolean {
    for (const b of this.world.buildings) {
      if (Math.abs(x1 - b.x) > b.w + 600 && Math.abs(x2 - b.x) > b.w + 600) continue;
      for (const wall of getBuildingWalls(b)) {
        if (segmentIntersectsAABB(x1, y1, x2, y2, wall.minX, wall.minY, wall.maxX, wall.maxY)) return false;
      }
    }
    return true;
  }

  private fireWeapon(actor: Actor) {
    const slot = actor.slots[actor.activeSlot];
    const def = WEAPONS[slot.id];

    if (!def.isMelee) {
      if (slot.mag <= 0) {
        if (actor.isPlayer) this.startReload();
        else {
          actor.reloading = true;
          actor.reloadDuration = def.reloadTime;
          actor.reloadTimer = def.reloadTime;
        }
        return;
      }
      slot.mag -= 1;
    }

    actor.fireCooldown = 1 / def.fireRate;
    actor.muzzleFlash = 1;
    actor.recoilOffset = Math.min(8, def.recoilKick * 0.85);

    const distToPlayer = dist(actor.x, actor.y, this.player.x, this.player.y);
    if (actor.isPlayer) {
      sound.playGunshot(def.id, 0.3);
      this.trauma = Math.min(1, this.trauma + (def.id === 'm1887' ? 0.24 : 0.08));
    } else if (distToPlayer < 880 && this.time - actor.lastFireSoundAt > 0.06) {
      actor.lastFireSoundAt = this.time;
      sound.playGunshot(def.id, 0.22 * (1 - distToPlayer / 880));
    }

    if (!def.isMelee && this.pings.length < 18) {
      this.pings.push({ x: actor.x, y: actor.y, life: 1.4, maxLife: 1.4, isPlayer: actor.isPlayer });
    }

    if (def.isMelee) {
      // Immediate melee arc check
      for (const other of this.actors) {
        if (other.id === actor.id || !other.alive || other.airborne) continue;
        const d = dist(actor.x, actor.y, other.x, other.y);
        if (d < def.range + ACTOR_RADIUS) {
          const ang = Math.atan2(other.y - actor.y, other.x - actor.x);
          if (Math.abs(normalizeAngle(ang - actor.angle)) < 0.9) {
            this.applyHit(actor, other, def, d, false);
          }
        }
      }
      return;
    }

    const muzzleX = actor.x + Math.cos(actor.angle) * 34;
    const muzzleY = actor.y + Math.sin(actor.angle) * 34;
    const spreadBase = actor.scoping ? def.scopeSpreadRad : def.spreadRad;
    const botPenalty = actor.isPlayer ? 1 : 2.1;

    for (let i = 0; i < def.pellets; i++) {
      const spread = (Math.random() - 0.5) * spreadBase * botPenalty;
      const a = actor.angle + spread;
      const proj = this.projectiles[this.prCursor];
      this.prCursor = (this.prCursor + 1) % MAX_PROJECTILES;
      proj.active = true;
      proj.ownerId = actor.id;
      proj.x = muzzleX;
      proj.y = muzzleY;
      proj.prevX = muzzleX;
      proj.prevY = muzzleY;
      proj.vx = Math.cos(a) * def.bulletSpeed;
      proj.vy = Math.sin(a) * def.bulletSpeed;
      proj.damage = def.damage;
      proj.headshotMult = def.headshotMult;
      proj.rangeLeft = def.range;
      proj.color = actor.isPlayer ? '#fde047' : '#fb923c';
      proj.fromScope = actor.scoping;
      proj.isEnemy = !actor.isPlayer;
    }

    if (actor.isPlayer && slot.mag === 0) {
      this.startReload();
    }
  }

  private finishReload(a: Actor) {
    const slot = a.slots[a.activeSlot];
    const def = WEAPONS[slot.id];
    const need = def.magSize - slot.mag;
    if (this.mode === 'training' || !a.isPlayer) {
      slot.mag = def.magSize;
    } else {
      const take = Math.min(need, slot.reserve);
      slot.mag += take;
      slot.reserve -= take;
    }
    a.reloading = false;
    a.reloadTimer = 0;
    if (a.isPlayer) {
      sound.playReload(true);
      this.emitHud();
    }
  }

  private updateProjectiles(dt: number) {
    for (const p of this.projectiles) {
      if (!p.active) continue;
      p.prevX = p.x;
      p.prevY = p.y;
      const stepX = p.vx * dt;
      const stepY = p.vy * dt;
      p.x += stepX;
      p.y += stepY;
      p.rangeLeft -= Math.hypot(stepX, stepY);

      if (p.rangeLeft <= 0) {
        p.active = false;
        continue;
      }

      // Check Gloo Walls first (iconic bullet block!)
      let blocked = false;
      for (const gw of this.glooWalls) {
        const hit = segmentHitsGlooWall(p.prevX, p.prevY, p.x, p.y, gw);
        if (hit.hit) {
          gw.hp -= p.damage;
          gw.hitFlash = 1;
          this.spawnBurst(hit.hx, hit.hy, 10, '#bae6fd', 6, 130);
          if (dist(hit.hx, hit.hy, this.player.x, this.player.y) < 620) {
            sound.playGlooHit();
          }
          p.active = false;
          blocked = true;
          break;
        }
      }
      if (blocked) continue;

      // Building walls
      for (const b of this.world.buildings) {
        if (Math.abs(p.x - b.x) > b.w && Math.abs(p.y - b.y) > b.h) continue;
        for (const wall of getBuildingWalls(b)) {
          if (segmentIntersectsAABB(p.prevX, p.prevY, p.x, p.y, wall.minX, wall.minY, wall.maxX, wall.maxY)) {
            this.spawnBurst(p.x, p.y, 10, '#e2e8f0', 4, 90);
            p.active = false;
            blocked = true;
            break;
          }
        }
        if (blocked) break;
      }
      if (blocked) continue;

      // Wooden crates
      for (const crate of this.world.crates) {
        if (crate.hp <= 0) continue;
        const box = crateAABB(crate);
        if (segmentIntersectsAABB(p.prevX, p.prevY, p.x, p.y, box.minX, box.minY, box.maxX, box.maxY)) {
          if (crate.maxHp < 1000) crate.hp -= p.damage * 0.65;
          this.spawnBurst(p.x, p.y, 8, '#c2854b', 5, 110);
          p.active = false;
          blocked = true;
          break;
        }
      }
      if (blocked) continue;

      // Actors
      const attacker = this.actors.find((a) => a.id === p.ownerId) || null;
      for (const target of this.actors) {
        if (target.id === p.ownerId || !target.alive || target.airborne) continue;
        const dSq = distSq(p.x, p.y, target.x, target.y);
        if (dSq <= (ACTOR_RADIUS + 4) * (ACTOR_RADIUS + 4)) {
          const hsChance = attacker?.isPlayer
            ? p.fromScope
              ? 0.38
              : 0.2
            : 0.08;
          const isHeadshot = Math.random() < hsChance;
          const wep = attacker ? WEAPONS[attacker.slots[attacker.activeSlot].id] : WEAPONS.ak47;
          this.applyHit(attacker, target, wep, attacker ? dist(attacker.x, attacker.y, target.x, target.y) : 120, isHeadshot);
          p.active = false;
          break;
        }
      }
    }
  }

  private applyHit(
    attacker: Actor | null,
    target: Actor,
    weapon: typeof WEAPONS.ak47,
    distance: number,
    isHeadshot: boolean
  ) {
    const res = calculateDamage(weapon, distance, isHeadshot, target.vestLevel, target.helmetLevel);
    const botVsPlayerMult =
      target.isPlayer && attacker && !attacker.isPlayer
        ? this.mode === 'training'
          ? 0.22
          : 0.48
        : 1;
    const appliedDamage = Math.max(2, Math.round(res.finalDamage * botVsPlayerMult));
    target.hp -= appliedDamage;
    target.hitFlash = 1;

    // Training dummies regenerate quickly so players can practice endlessly
    if (target.isDummy && target.hp <= 0) {
      target.hp = target.maxHp;
      this.spawnBurst(target.x, target.y, 12, '#fde047', 12, 150);
      this.spawnText(target.x, target.y, 'RESPAWN', '#fde047', 1.0, false);
      if (attacker?.isPlayer) {
        attacker.kills += 1;
        attacker.damageDealt += res.finalDamage;
        sound.playKill();
      }
      return;
    }

    if (attacker?.isPlayer) {
      attacker.damageDealt += res.finalDamage;
      if (res.isHeadshot) attacker.headshots += 1;
      this.hitMarker = 1;
      this.hitMarkerHeadshot = res.isHeadshot;
      sound.playHitMarker(res.isHeadshot);
      if (res.isHeadshot) {
        this.hitstop = 0.032;
      }
    }

    if (target.isPlayer) {
      this.damageVignette = Math.min(0.6, this.damageVignette + 0.28);
      this.trauma = Math.min(1, this.trauma + 0.22);
    }

    this.spawnBurst(
      target.x,
      target.y,
      12,
      res.isHeadshot ? '#ef4444' : '#fde047',
      res.isHeadshot ? 11 : 6,
      res.isHeadshot ? 150 : 100
    );
    this.spawnText(
      target.x + (Math.random() - 0.5) * 18,
      target.y - 12,
      res.isHeadshot ? `${appliedDamage}!` : `${appliedDamage}`,
      res.isHeadshot ? '#ff3b30' : '#fef08a',
      res.isHeadshot ? 1.25 : 1.0,
      res.isHeadshot
    );

    if (target.hp <= 0) {
      target.hp = 0;
      this.eliminateActor(target, attacker, weapon.shortName, res.isHeadshot);
    }
  }

  private eliminateActor(victim: Actor, killer: Actor | null, weaponName: string, isHeadshot: boolean) {
    if (!victim.alive) return;
    victim.alive = false;
    victim.koTimer = 0.45;
    victim.koAngle = Math.random() * Math.PI * 2;
    this.spawnBurst(victim.x, victim.y, 12, '#f97316', 18, 190);
    this.spawnRing(victim.x, victim.y, 6, '#fef08a', 46);

    if (killer) {
      killer.kills += 1;
      if (killer.isPlayer) {
        sound.playKill();
        this.hitstop = 0.055;
        this.trauma = Math.min(1, this.trauma + 0.35);
      }
    }

    // Kill feed entry
    const entry: KillFeedEntry = {
      id: this.feedId++,
      killer: killer ? killer.name : 'Zone',
      victim: victim.name,
      weapon: weaponName,
      isHeadshot,
      isPlayerInvolved: Boolean(killer?.isPlayer || victim.isPlayer),
      life: 4.5,
    };
    this.killFeed.unshift(entry);
    if (this.killFeed.length > 4) this.killFeed.pop();

    // Drop loot box
    const drops: Array<{ type: LootType; amount: number; level?: number }> = [
      { type: 'medkit', amount: 1 },
      { type: 'gloo', amount: 2 },
      { type: 'ammo', amount: 1 },
    ];
    if (victim.vestLevel > 0) drops.push({ type: 'vest', amount: 1, level: victim.vestLevel });
    for (const d of drops) {
      const a = Math.random() * Math.PI * 2;
      this.world.loot.push({
        id: `drop_${this.lootId++}`,
        x: victim.x + Math.cos(a) * 26,
        y: victim.y + Math.sin(a) * 26,
        type: d.type,
        amount: d.amount,
        level: d.level,
        bobPhase: Math.random() * Math.PI * 2,
      });
    }

    // Respawn sparring bots in Training Mode
    if (this.mode === 'training' && !victim.isPlayer) {
      setTimeout(() => {
        if (this.appState !== 'playing' && this.appState !== 'paused') return;
        victim.alive = true;
        victim.hp = victim.maxHp;
        victim.ghostHp = victim.maxHp;
        const c = this.world.size / 2;
        const ang = Math.random() * Math.PI * 2;
        victim.x = c + Math.cos(ang) * 320;
        victim.y = c + Math.sin(ang) * 240 - 60;
      }, 2400);
    }

    this.emitHud();
  }

  private autoPickupFor(a: Actor) {
    for (const item of this.world.loot) {
      if (item.collected) continue;
      if (distSq(a.x, a.y, item.x, item.y) > 42 * 42) continue;
      if (item.type === 'medkit' || item.type === 'gloo' || item.type === 'ammo') {
        this.applyLoot(a, item, true);
      } else if (item.type === 'vest' && (item.level ?? 1) > a.vestLevel) {
        this.applyLoot(a, item, true);
      } else if (item.type === 'helmet' && (item.level ?? 1) > a.helmetLevel) {
        this.applyLoot(a, item, true);
      }
    }
  }

  private findNearestLoot(x: number, y: number, radius: number): LootItem | null {
    let best: LootItem | null = null;
    let bestD = radius * radius;
    for (const item of this.world.loot) {
      if (item.collected) continue;
      const d = distSq(x, y, item.x, item.y);
      if (d < bestD) {
        bestD = d;
        best = item;
      }
    }
    return best;
  }

  private applyLoot(a: Actor, item: LootItem, playSound: boolean) {
    item.collected = true;
    let label = '';
    if (item.type === 'medkit') {
      a.medkitCount += item.amount;
      label = `+${item.amount} MEDKIT`;
    } else if (item.type === 'gloo') {
      a.glooCount += item.amount;
      label = `+${item.amount} GLOO`;
    } else if (item.type === 'ammo') {
      a.slots[0].reserve += 35;
      a.slots[1].reserve += 14;
      label = '+AMMO';
    } else if (item.type === 'vest') {
      a.vestLevel = Math.max(a.vestLevel, item.level ?? 1);
      label = `VEST L${a.vestLevel}`;
    } else if (item.type === 'helmet') {
      a.helmetLevel = Math.max(a.helmetLevel, item.level ?? 1);
      label = `HELM L${a.helmetLevel}`;
    } else {
      const wepId = item.type as WeaponId;
      const def = WEAPONS[wepId];
      const slotIdx: 0 | 1 = a.activeSlot === 1 ? 1 : 0;
      a.slots[slotIdx] = {
        id: wepId,
        mag: def.magSize,
        reserve: def.ammoPerPickup * 2,
      };
      a.activeSlot = slotIdx;
      label = def.shortName;
    }

    if (playSound && a.isPlayer) {
      sound.playPickup();
      this.spawnText(item.x, item.y - 12, label, '#86efac', 0.9, false);
    }
  }

  private findAutoAimTarget(shooter: Actor, range: number): Actor | null {
    let best: Actor | null = null;
    let bestD = range;
    for (const a of this.actors) {
      if (a.id === shooter.id || !a.alive || a.airborne) continue;
      const d = dist(shooter.x, shooter.y, a.x, a.y);
      if (d < bestD && this.hasLineOfSight(shooter.x, shooter.y, a.x, a.y)) {
        bestD = d;
        best = a;
      }
    }
    return best;
  }

  private spawnBurst(x: number, y: number, z: number, color: string, count: number, speed: number) {
    for (let i = 0; i < count; i++) {
      const pt = this.particles[this.ptCursor];
      this.ptCursor = (this.ptCursor + 1) % MAX_PARTICLES;
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.4 + Math.random() * 0.7);
      pt.active = true;
      pt.x = x;
      pt.y = y;
      pt.z = z;
      pt.vx = Math.cos(a) * s;
      pt.vy = Math.sin(a) * s;
      pt.vz = 40 + Math.random() * 80;
      pt.size = 3 + Math.random() * 3.5;
      pt.life = 0.25 + Math.random() * 0.25;
      pt.maxLife = pt.life;
      pt.color = color;
      pt.gravity = 260;
      pt.ring = false;
    }
  }

  private spawnRing(x: number, y: number, z: number, color: string, size: number) {
    const pt = this.particles[this.ptCursor];
    this.ptCursor = (this.ptCursor + 1) % MAX_PARTICLES;
    pt.active = true;
    pt.x = x;
    pt.y = y;
    pt.z = z;
    pt.vx = 0;
    pt.vy = 0;
    pt.vz = 0;
    pt.size = size;
    pt.life = 0.28;
    pt.maxLife = 0.28;
    pt.color = color;
    pt.gravity = 0;
    pt.ring = true;
  }

  private spawnText(x: number, y: number, text: string, color: string, scale: number, isHeadshot: boolean) {
    const ft = this.floatingTexts[this.ftCursor];
    this.ftCursor = (this.ftCursor + 1) % MAX_FLOATING;
    ft.active = true;
    ft.x = x;
    ft.y = y;
    ft.z = 22;
    ft.vy = isHeadshot ? 58 : 42;
    ft.text = text;
    ft.color = color;
    ft.scale = scale;
    ft.life = isHeadshot ? 0.85 : 0.65;
    ft.maxLife = ft.life;
    ft.isHeadshot = isHeadshot;
  }

  private updateParticles(dt: number) {
    for (const pt of this.particles) {
      if (!pt.active) continue;
      pt.life -= dt;
      if (pt.life <= 0) {
        pt.active = false;
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z = Math.max(0, pt.z + pt.vz * dt);
      pt.vz -= pt.gravity * dt;
    }
  }

  private updateFloatingTexts(dt: number) {
    for (const ft of this.floatingTexts) {
      if (!ft.active) continue;
      ft.life -= dt;
      if (ft.life <= 0) {
        ft.active = false;
        continue;
      }
      ft.z += ft.vy * dt;
      ft.vy *= 0.94;
    }
  }

  private countAlive(): number {
    let n = 0;
    for (const a of this.actors) {
      if (a.alive) n++;
    }
    return n;
  }

  private render() {
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const rState = {
      world: this.world,
      actors: this.actors,
      player: this.player,
      glooWalls: this.glooWalls,
      projectiles: this.projectiles,
      particles: this.particles,
      floatingTexts: this.floatingTexts,
      pings: this.pings,
      zone: this.zone,
      plane: this.plane,
      phase: this.phase,
      camX: this.camX,
      camY: this.camY,
      zoom: this.zoom,
      shakeX: this.shakeX,
      shakeY: this.shakeY,
      time: this.time,
      previewWeapon: this.previewWeapon,
      aimWorldX: this.pointerWorldX,
      aimWorldY: this.pointerWorldY,
      showCrosshair: this.phase === 'ground',
      damageVignette: this.damageVignette,
      healGlow: this.healGlow,
    };

    renderGameScene(this.ctx, this.viewW, this.viewH, rState);

    if (this.minimapCanvas && (this.phase === 'plane' || this.phase === 'parachute' || this.phase === 'ground')) {
      const mCtx = this.minimapCanvas.getContext('2d');
      if (mCtx) {
        renderMinimap(mCtx, this.minimapCanvas.width, rState);
      }
    }
  }

  private emitHud() {
    const p = this.player;
    const nearest = this.phase === 'ground' ? this.findNearestLoot(p.x, p.y, 76) : null;
    const outside =
      this.mode === 'classic' &&
      this.phase === 'ground' &&
      distSq(p.x, p.y, this.zone.currentX, this.zone.currentY) > this.zone.currentR * this.zone.currentR;

    const lootLabel = nearest
      ? nearest.type === 'vest'
        ? `Vest L${nearest.level ?? 1}`
        : nearest.type === 'helmet'
          ? `Helm L${nearest.level ?? 1}`
          : nearest.type === 'medkit'
            ? 'Medkit'
            : nearest.type === 'gloo'
              ? `Gloo x${nearest.amount}`
              : nearest.type === 'ammo'
                ? 'Ammo'
                : WEAPONS[nearest.type as WeaponId].shortName
      : '';

    this.onHudUpdate({
      appState: this.appState,
      mode: this.mode,
      phase: this.phase,
      alive: this.countAlive(),
      totalActors: this.totalActors,
      kills: p.kills,
      damageDealt: Math.round(p.damageDealt),
      headshots: p.headshots,
      survivalTime: this.survivalTime,
      rank: this.appState === 'gameover' ? this.finalRank : this.countAlive(),
      isVictory: this.finalVictory,
      hp: Math.round(p.hp),
      maxHp: p.maxHp,
      ghostHp: Math.round(p.ghostHp),
      ep: Math.round(p.ep),
      maxEp: p.maxEp,
      vestLevel: p.vestLevel,
      helmetLevel: p.helmetLevel,
      glooCount: p.glooCount,
      medkitCount: p.medkitCount,
      crouching: p.crouching,
      scoping: p.scoping,
      reloading: p.reloading,
      reloadProgress: p.reloading ? clamp(1 - p.reloadTimer / Math.max(0.01, p.reloadDuration), 0, 1) : 0,
      healing: p.healing,
      healProgress: p.healing ? clamp(1 - p.healTimer / MEDKIT_CAST_TIME, 0, 1) : 0,
      inZoneDanger: outside,
      zoneShrinking: this.zone.shrinking,
      zoneTimer: Math.max(0, Math.ceil(this.zone.timer)),
      zoneStage: this.zone.stage + 1,
      activeSlot: p.activeSlot,
      slots: [
        { ...p.slots[0] },
        { ...p.slots[1] },
        { ...p.slots[2] },
      ],
      nearbyLoot: nearest ? { id: nearest.id, label: lootLabel, type: nearest.type } : null,
      altitude: Math.round(clamp((p.z / 160) * 100, 0, 100)),
      canEject: this.phase === 'plane',
      killFeed: [...this.killFeed],
      muted: sound.isMuted(),
      hitMarker: this.hitMarker,
      hitMarkerHeadshot: this.hitMarkerHeadshot,
    });
  }
}
