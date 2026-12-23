import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { speedAudio } from './audio';
import {
  createCurbTexture,
  createHighwayGantry,
  createHighwaySignTexture,
  createHornOkTexture,
  createPlayerCar,
  createRoadsidePalm,
  createRoadTexture,
  createStreetLight,
  createTrafficVehicle,
  PlayerCarRefs,
} from './models';
import {
  checkNearMiss,
  checkVehicleCollision,
  clamp,
  computeLevel,
  computeTargetSpeed,
  damp,
  getDayCycleState,
  getTimeScale,
  scoreWithCombo,
  triggerHaptic,
} from './rules';
import {
  AppState,
  CAR_SKINS,
  HudState,
  LANE_CENTERS,
  PickupKind,
  PLAYER_Z,
  ROAD_WIDTH,
  TimeOfDay,
  TrafficBox,
  TrafficKind,
  VEHICLE_DIMS,
} from './types';

interface TrafficEntity extends TrafficBox {
  mesh: THREE.Group;
}

interface PickupEntity {
  kind: PickupKind;
  x: number;
  z: number;
  mesh: THREE.Group;
  collected: boolean;
}

const HIGH_SCORE_KEY = 'desi_speed_rush_highscore_v1';

// Color keyframes for smooth Day -> Sunset -> Night cycle
const SKY_DAY = new THREE.Color(0x52b6f0);
const SKY_SUNSET = new THREE.Color(0xe8734a);
const SKY_NIGHT = new THREE.Color(0x091326);
const SKY_4D = new THREE.Color(0x1b0e42);

const SUN_DAY = new THREE.Color(0xfff4d6);
const SUN_SUNSET = new THREE.Color(0xff9a44);
const SUN_NIGHT = new THREE.Color(0x6da8ff);

const HEMI_SKY_DAY = new THREE.Color(0x9be2ff);
const HEMI_SKY_SUNSET = new THREE.Color(0xffad7a);
const HEMI_SKY_NIGHT = new THREE.Color(0x284378);

const _tmpColor = new THREE.Color();
const _tmpColor2 = new THREE.Color();

export class SpeedRushEngine {
  private container: HTMLElement;
  private onHud: (hud: HudState) => void;

  private isSoftwareGl = false;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private dirLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private fog!: THREE.FogExp2;

  private roadTex!: THREE.CanvasTexture;
  private curbTex!: THREE.CanvasTexture;
  private hornTex!: THREE.CanvasTexture;
  private signTex!: THREE.CanvasTexture;
  private roadMat!: THREE.MeshStandardMaterial;

  private playerCar!: PlayerCarRefs;
  private speedLinesGroup = new THREE.Group();
  private speedLineMeshes: THREE.Mesh[] = [];
  private lampBulbMats: THREE.MeshBasicMaterial[] = [];
  private roadsideProps: THREE.Group[] = [];
  private gantries: THREE.Group[] = [];
  private traffic: TrafficEntity[] = [];
  private pickups: PickupEntity[] = [];

  private rafId = 0;
  private lastTs = 0;
  private elapsed = 0;
  private hudAccum = 0;
  private disposed = false;

  // Game State
  public appState: AppState = 'title';
  private skinId = CAR_SKINS[0].id;
  private score = 0;
  private highScore = 0;
  private distanceM = 0;
  private speed = 36;
  private level = 1;
  private coins = 0;
  private health = 100;
  private fuel = 100;
  private combo = 0;
  private comboTimer = 0;
  private maxCombo = 0;
  private nearMisses = 0;
  private dimensionCharge = 100;
  private dimensionActive = false;
  private boostActive = false;
  private shieldTimer = 0;
  private timeOfDay: TimeOfDay = 'DAY';

  // Player kinematics
  private laneIdx = 1; // 0..3
  private playerX = LANE_CENTERS[1];
  private playerY = 0;
  private playerVy = 0;
  private steerHold = 0; // -1 left, +1 right
  private cameraRoll = 0;
  private cameraFov = 58;
  private trauma = 0;
  private invulnTimer = 0;
  private spawnTimer = 0.6;
  private pickupTimer = 0.4;

  private toastText: string | null = null;
  private toastKey = 0;
  private toastTimer = 0;

  // Inputs
  private keys = new Set<string>();
  private touchSteer = 0;
  private touchBoost = false;
  private swipeStartX: number | null = null;
  private swipeStartY: number | null = null;

  constructor(container: HTMLElement, onHud: (hud: HudState) => void) {
    this.container = container;
    this.onHud = onHud;
    try {
      const saved = Number(localStorage.getItem(HIGH_SCORE_KEY) || '0');
      if (Number.isFinite(saved) && saved > 0) this.highScore = saved;
    } catch {
      // ignore storage failure
    }

    this.initRenderer();
    this.initScene();
    this.bindEvents();
    this.syncBodyState();
    this.emitHud();

    this.lastTs = performance.now();
    this.updateLobby(0.016);
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextTick();
  }

  private detectSoftwareGl(): boolean {
    try {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  }

  private initRenderer() {
    this.isSoftwareGl = this.detectSoftwareGl();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const rect = this.container.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect.width || window.innerWidth));
    const h = Math.max(320, Math.floor(rect.height || window.innerHeight));
    this.renderer.setSize(w, h);
    this.renderer.domElement.dataset.testid = 'speed-rush-canvas';
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);
  }

  private initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = SKY_DAY.clone();
    this.fog = new THREE.FogExp2(SKY_DAY.getHex(), 0.0085);
    this.scene.fog = this.fog;

    // Mandatory studio environment map for crisp metallic car reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const w = Math.max(320, this.container.clientWidth || window.innerWidth);
    const h = Math.max(320, this.container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(58, w / h, 0.2, 240);
    this.camera.position.set(5.5, 3.8, 8.8);
    this.camera.lookAt(0, 1.0, -3);

    // 3-point warm/cool outdoor rig
    this.hemiLight = new THREE.HemisphereLight(HEMI_SKY_DAY.getHex(), 0x5c4734, 0.9);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(SUN_DAY.getHex(), 1.9);
    this.dirLight.position.set(22, 34, 18);
    this.dirLight.castShadow = !this.isSoftwareGl;
    this.dirLight.shadow.mapSize.set(1024, 1024);
    this.dirLight.shadow.camera.left = -22;
    this.dirLight.shadow.camera.right = 22;
    this.dirLight.shadow.camera.top = 26;
    this.dirLight.shadow.camera.bottom = -26;
    this.dirLight.shadow.camera.near = 2;
    this.dirLight.shadow.camera.far = 90;
    this.dirLight.shadow.bias = -0.0005;
    this.dirLight.shadow.normalBias = 0.02;
    this.scene.add(this.dirLight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.roadTex = createRoadTexture(maxAniso);
    this.curbTex = createCurbTexture(maxAniso);
    this.hornTex = createHornOkTexture(maxAniso);
    this.signTex = createHighwaySignTexture(maxAniso);

    // Vast coastal/rural Indian plain terrain beyond highway edges
    const terrainGeo = new THREE.PlaneGeometry(240, 260);
    terrainGeo.rotateX(-Math.PI / 2);
    const terrainMat = new THREE.MeshStandardMaterial({ color: 0x3b7a44, roughness: 0.92, metalness: 0.02 });
    const terrain = new THREE.Mesh(terrainGeo, terrainMat);
    terrain.position.set(0, -0.14, -75);
    terrain.receiveShadow = true;
    this.scene.add(terrain);

    // 4-lane Expressway Asphalt
    const roadGeo = new THREE.PlaneGeometry(ROAD_WIDTH, 240);
    roadGeo.rotateX(-Math.PI / 2);
    this.roadMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.roadTex,
      roughness: 0.72,
      metalness: 0.14,
    });
    const road = new THREE.Mesh(roadGeo, this.roadMat);
    road.position.set(0, 0, -75);
    road.receiveShadow = true;
    this.scene.add(road);

    // Iconic Yellow/Black Indian Highway Concrete Curbs
    const curbGeo = new THREE.BoxGeometry(0.85, 0.55, 240);
    const curbMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: this.curbTex,
      roughness: 0.78,
    });
    const curbL = new THREE.Mesh(curbGeo, curbMat);
    curbL.position.set(-ROAD_WIDTH / 2 - 0.42, 0.25, -75);
    const curbR = new THREE.Mesh(curbGeo, curbMat);
    curbR.position.set(ROAD_WIDTH / 2 + 0.42, 0.25, -75);
    this.scene.add(curbL, curbR);

    // Distant horizon mountain ridges for natural outdoor silhouette
    const ridgeMat = new THREE.MeshStandardMaterial({ color: 0x2d5466, roughness: 0.95 });
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(new THREE.ConeGeometry(18 + (i % 3) * 8, 22 + (i % 4) * 9, 6), ridgeMat);
      m.position.set(-68 + i * 20, 8, -165 - (i % 2) * 18);
      this.scene.add(m);
    }

    // Repeating roadside palms + glowing expressway streetlights
    for (let i = 0; i < 14; i++) {
      const z = 14 - i * 14;
      const side = i % 2 === 0 ? -1 : 1;

      const palm = createRoadsidePalm();
      palm.position.set(side * (ROAD_WIDTH / 2 + 4.4 + (i % 3) * 1.4), 0, z);
      palm.rotation.y = i * 1.3;
      this.scene.add(palm);
      this.roadsideProps.push(palm);

      const palmOpp = createRoadsidePalm();
      palmOpp.position.set(-side * (ROAD_WIDTH / 2 + 6.2), 0, z - 6);
      palmOpp.scale.setScalar(0.85 + (i % 3) * 0.14);
      this.scene.add(palmOpp);
      this.roadsideProps.push(palmOpp);

      const lamp = createStreetLight();
      lamp.group.position.set(side * (ROAD_WIDTH / 2 + 1.45), 0, z);
      if (side === 1) lamp.group.rotation.y = Math.PI;
      this.scene.add(lamp.group);
      this.roadsideProps.push(lamp.group);
      this.lampBulbMats.push(lamp.bulbMat);
    }

    // Overhead Expressway Gantry Signboards
    for (let i = 0; i < 3; i++) {
      const gantry = createHighwayGantry(this.signTex);
      gantry.position.set(0, 0, -28 - i * 68);
      this.scene.add(gantry);
      this.gantries.push(gantry);
    }

    // Player Desi GT Supercar
    const initialSkin = CAR_SKINS.find((s) => s.id === this.skinId) || CAR_SKINS[0];
    this.playerCar = createPlayerCar(initialSkin);
    this.playerCar.group.position.set(0, 0, PLAYER_Z);
    this.scene.add(this.playerCar.group);

    // 5D Speed lines pool for Nitro Boost & 4D Bullet-Time
    const lineGeo = new THREE.BoxGeometry(0.06, 0.06, 5.5);
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.72 });
    for (let i = 0; i < 20; i++) {
      const m = new THREE.Mesh(lineGeo, lineMat);
      m.position.set((Math.random() - 0.5) * 20, 1 + Math.random() * 6, -Math.random() * 60);
      this.speedLinesGroup.add(m);
      this.speedLineMeshes.push(m);
    }
    this.speedLinesGroup.visible = false;
    this.scene.add(this.speedLinesGroup);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    const el = this.renderer.domElement;
    el.addEventListener('touchstart', this.handleTouchStart, { passive: false });
    el.addEventListener('touchmove', this.handleTouchMove, { passive: false });
    el.addEventListener('touchend', this.handleTouchEnd, { passive: true });
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    clearTimeout(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    const el = this.renderer.domElement;
    el.removeEventListener('touchstart', this.handleTouchStart);
    el.removeEventListener('touchmove', this.handleTouchMove);
    el.removeEventListener('touchend', this.handleTouchEnd);
    this.renderer.dispose();
    if (el.parentElement === this.container) {
      this.container.removeChild(el);
    }
  }

  private handleResize = () => {
    const w = Math.max(320, this.container.clientWidth || window.innerWidth);
    const h = Math.max(320, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleBlur = () => {
    this.keys.clear();
    this.touchSteer = 0;
    this.touchBoost = false;
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (this.appState === 'title') {
      if (e.code === 'Enter' || e.code === 'Space') this.startGame();
      return;
    }
    if (this.appState === 'gameover') {
      if (e.code === 'Enter' || e.code === 'Space') this.startGame();
      return;
    }
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (!e.repeat) this.togglePause();
      return;
    }
    if (e.code === 'KeyM' && !e.repeat) {
      this.toggleMute();
      return;
    }
    if (this.appState !== 'playing') return;

    speedAudio.unlock();
    this.keys.add(e.code);
    if (e.repeat) return;

    if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.shiftLane(-1);
    if (e.code === 'ArrowRight' || e.code === 'KeyD') this.shiftLane(1);
    if (e.code === 'Space') this.jump();
    if (e.code === 'KeyH') this.honkHorn();
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyE' || e.code === 'KeyQ') {
      this.toggleDimensionShift();
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handleTouchStart = (e: TouchEvent) => {
    if (this.appState !== 'playing') return;
    speedAudio.unlock();
    if (e.touches.length > 0) {
      this.swipeStartX = e.touches[0].clientX;
      this.swipeStartY = e.touches[0].clientY;
    }
  };

  private handleTouchMove = (e: TouchEvent) => {
    if (this.appState !== 'playing' || this.swipeStartX === null || this.swipeStartY === null) return;
    e.preventDefault();
    const dx = e.touches[0].clientX - this.swipeStartX;
    const dy = e.touches[0].clientY - this.swipeStartY;
    if (Math.abs(dx) > 40) {
      this.shiftLane(dx > 0 ? 1 : -1);
      this.swipeStartX = e.touches[0].clientX;
    } else if (dy < -55) {
      this.jump();
      this.swipeStartY = e.touches[0].clientY;
    }
  };

  private handleTouchEnd = () => {
    this.swipeStartX = null;
    this.swipeStartY = null;
  };

  // --- Public UI Controls ---

  public selectSkin(skinId: string) {
    const skin = CAR_SKINS.find((s) => s.id === skinId);
    if (!skin) return;
    this.skinId = skinId;
    this.playerCar.bodyMat.color.setHex(skin.body);
    this.playerCar.accentMat.color.setHex(skin.accent);
    triggerHaptic(18);
    this.emitHud();
  }

  public startGame(fromGesture = true) {
    if (fromGesture) speedAudio.unlock();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    this.keys.clear();
    this.touchSteer = 0;
    this.touchBoost = false;

    // Clear old traffic & pickups
    for (const t of this.traffic) this.scene.remove(t.mesh);
    this.traffic = [];
    for (const p of this.pickups) this.scene.remove(p.mesh);
    this.pickups = [];

    this.score = 0;
    this.distanceM = 0;
    this.speed = 36;
    this.level = 1;
    this.coins = 0;
    this.health = 100;
    this.fuel = 100;
    this.combo = 0;
    this.comboTimer = 0;
    this.maxCombo = 0;
    this.nearMisses = 0;
    this.dimensionCharge = 100;
    this.dimensionActive = false;
    this.boostActive = false;
    this.shieldTimer = 0;
    this.invulnTimer = 0;
    this.laneIdx = 1;
    this.playerX = LANE_CENTERS[1];
    this.playerY = 0;
    this.playerVy = 0;
    this.cameraRoll = 0;
    this.trauma = 0;
    this.spawnTimer = 0.55;
    this.pickupTimer = 0.35;
    this.toastText = null;
    this.toastTimer = 0;

    this.playerCar.group.position.set(this.playerX, 0, PLAYER_Z);
    this.playerCar.group.rotation.set(0, 0, 0);
    this.playerCar.shieldMesh.visible = false;

    // Seed two starter vehicles ahead so highway feels alive instantly
    this.spawnTrafficVehicle(LANE_CENTERS[0], -42, 'auto');
    this.spawnTrafficVehicle(LANE_CENTERS[3], -66, 'truck');
    this.spawnPickupRow(LANE_CENTERS[1], -28, 'coin');

    this.appState = 'playing';
    this.syncBodyState();
    triggerHaptic([20, 30, 20]);
    this.emitHud();
  }

  public returnToLobby() {
    this.keys.clear();
    this.touchBoost = false;
    this.dimensionActive = false;
    this.boostActive = false;
    for (const t of this.traffic) this.scene.remove(t.mesh);
    this.traffic = [];
    for (const p of this.pickups) this.scene.remove(p.mesh);
    this.pickups = [];
    this.playerCar.group.position.set(0, 0, 0);
    this.playerCar.group.rotation.set(0, 0, 0);
    this.appState = 'title';
    this.syncBodyState();
    this.emitHud();
  }

  public togglePause() {
    if (this.appState === 'playing') {
      this.appState = 'paused';
      this.keys.clear();
      this.touchBoost = false;
    } else if (this.appState === 'paused') {
      this.appState = 'playing';
      this.lastTs = performance.now();
    }
    this.syncBodyState();
    this.emitHud();
  }

  public toggleMute() {
    speedAudio.unlock();
    speedAudio.toggleMute();
    this.emitHud();
  }

  public shiftLane(dir: -1 | 1) {
    if (this.appState !== 'playing') return;
    const next = clamp(this.laneIdx + dir, 0, LANE_CENTERS.length - 1);
    if (next !== this.laneIdx) {
      this.laneIdx = next;
      this.steerHold = dir;
      triggerHaptic(14);
    }
  }

  public setTouchSteer(val: -1 | 0 | 1) {
    this.touchSteer = val;
    if (val !== 0) this.shiftLane(val);
  }

  public setBoost(active: boolean) {
    if (active) speedAudio.unlock();
    const was = this.touchBoost;
    this.touchBoost = active;
    if (active && !was && this.fuel > 8 && this.appState === 'playing') {
      speedAudio.playBoost();
      triggerHaptic(22);
    }
  }

  public jump() {
    if (this.appState !== 'playing') return;
    if (this.playerY <= 0.04) {
      this.playerVy = 12.2;
      speedAudio.playJump();
      triggerHaptic(20);
      this.showToast('JUMP!');
    }
  }

  public honkHorn() {
    if (this.appState !== 'playing') return;
    speedAudio.unlock();
    speedAudio.playHorn();
    triggerHaptic([16, 40, 16]);
    // Nearby autos slightly nudge aside in panic!
    for (const t of this.traffic) {
      if (t.z < -2 && t.z > -32 && Math.abs(t.x - this.playerX) < 3.6 && t.kind === 'auto') {
        const push = t.x >= this.playerX ? 1.4 : -1.4;
        t.x = clamp(t.x + push, LANE_CENTERS[0], LANE_CENTERS[3]);
        t.mesh.position.x = t.x;
      }
    }
  }

  public toggleDimensionShift() {
    if (this.appState !== 'playing') return;
    if (this.dimensionActive) {
      this.dimensionActive = false;
      speedAudio.playDimensionShift(false);
    } else if (this.dimensionCharge >= 22) {
      this.dimensionActive = true;
      speedAudio.playDimensionShift(true);
      triggerHaptic([28, 30, 40]);
      this.showToast('4D BULLET-TIME!');
    }
    this.emitHud();
  }

  private showToast(msg: string) {
    this.toastText = msg;
    this.toastKey += 1;
    this.toastTimer = 1.15;
    this.emitHud();
  }

  private syncBodyState() {
    document.body.dataset.state = this.appState;
  }

  // --- Loop with Software-WebGL Pacing Guard ---

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.rafId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.rafId = window.setTimeout(cb, 80);
      }
    };
    this.rafId = window.setTimeout(poll, 5);
  }

  private scheduleNextTick() {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  private tick = () => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTs) / 1000;
    this.lastTs = now;
    const dt = Math.min(Math.max(rawDt, 0), 0.05);
    this.elapsed += dt;

    if (this.appState === 'title') {
      this.updateLobby(dt);
    } else if (this.appState === 'playing') {
      this.updatePlaying(dt);
    } else {
      speedAudio.updateEngine(0, false, false, dt);
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextTick();
  };

  private updateLobby(dt: number) {
    // Live rotating 3D showroom camera orbiting Desi GT Supercar on expressway
    const portraitFactor = this.camera.aspect < 1 ? clamp(1 - this.camera.aspect, 0, 0.65) : 0;
    const orbit = this.elapsed * 0.28;
    const camR = 7.4 + portraitFactor * 4.5;
    this.camera.position.set(
      Math.sin(orbit) * camR,
      2.75 + portraitFactor * 0.8 + Math.sin(this.elapsed * 0.8) * 0.18,
      Math.cos(orbit) * camR
    );
    this.camera.lookAt(0, 0.95, -0.5);
    const targetLobbyFov = 54 + portraitFactor * 34;
    this.camera.fov = damp(this.camera.fov, targetLobbyFov, 4, dt);
    this.camera.updateProjectionMatrix();

    // Gentle scrolling highway aura & spinning alloy wheels
    this.roadTex.offset.y -= dt * 0.6;
    this.curbTex.offset.y -= dt * 0.6;
    for (const w of this.playerCar.wheels) w.rotation.x -= dt * 4.2;
    this.speedLinesGroup.visible = false;
    speedAudio.updateEngine(0, false, false, dt);
  }

  private updatePlaying(dt: number) {
    // 4D Bullet-Time charge management
    if (this.dimensionActive) {
      this.dimensionCharge -= dt * 26;
      if (this.dimensionCharge <= 0) {
        this.dimensionCharge = 0;
        this.dimensionActive = false;
        speedAudio.playDimensionShift(false);
      }
    } else {
      this.dimensionCharge = Math.min(100, this.dimensionCharge + dt * 5.2);
    }

    const timeScale = getTimeScale(this.dimensionActive);
    const simDt = dt * timeScale;

    // Boost logic
    this.boostActive = (this.touchBoost || this.keys.has('ArrowUp') || this.keys.has('KeyW')) && this.fuel > 2;
    if (this.boostActive) {
      this.fuel = Math.max(0, this.fuel - dt * 16);
    } else {
      this.fuel = Math.min(100, this.fuel + dt * 3.8);
    }

    this.level = computeLevel(this.score);
    const targetSpeed = computeTargetSpeed(this.level, this.boostActive);
    this.speed = damp(this.speed, targetSpeed, 3.8, dt);

    // Move score, distance, textures & environment props
    const stepZ = this.speed * simDt;
    this.distanceM += stepZ * 1.1;
    this.score += stepZ * (this.boostActive ? 1.5 : 1.0) * (this.dimensionActive ? 1.5 : 1.0);

    this.roadTex.offset.y -= stepZ * 0.075;
    this.curbTex.offset.y -= stepZ * 0.115;

    for (const prop of this.roadsideProps) {
      prop.position.z += stepZ;
      if (prop.position.z > 24) prop.position.z -= 196;
    }
    for (const g of this.gantries) {
      g.position.z += stepZ;
      if (g.position.z > 22) g.position.z -= 204;
    }

    // Player lateral steering & body roll
    const targetX = LANE_CENTERS[this.laneIdx];
    const prevX = this.playerX;
    this.playerX = damp(this.playerX, targetX, 13, dt);
    const latVel = (this.playerX - prevX) / Math.max(0.001, dt);

    // Vertical jump physics
    if (this.playerY > 0 || this.playerVy > 0) {
      this.playerY += this.playerVy * dt;
      this.playerVy -= 30 * dt;
      if (this.playerY <= 0) {
        this.playerY = 0;
        this.playerVy = 0;
      }
    }

    this.playerCar.group.position.set(this.playerX, this.playerY, PLAYER_Z);
    this.playerCar.group.rotation.z = damp(this.playerCar.group.rotation.z, -latVel * 0.015, 10, dt);
    this.playerCar.group.rotation.y = damp(this.playerCar.group.rotation.y, -latVel * 0.02, 10, dt);
    this.playerCar.contactShadow.position.y = 0.03 - this.playerY;
    this.playerCar.contactShadow.scale.setScalar(Math.max(0.4, 1 - this.playerY * 0.18));

    // Wheel spin + Nitro exhaust flames + Shield bubble
    for (const w of this.playerCar.wheels) w.rotation.x -= stepZ * 0.9;
    this.playerCar.flameLeft.visible = this.boostActive || this.dimensionActive;
    this.playerCar.flameRight.visible = this.boostActive || this.dimensionActive;
    if (this.playerCar.flameLeft.visible) {
      const fScale = 0.8 + Math.sin(this.elapsed * 45) * 0.3;
      this.playerCar.flameLeft.scale.set(1, 1, fScale);
      this.playerCar.flameRight.scale.set(1, 1, fScale);
    }
    if (this.shieldTimer > 0) {
      this.shieldTimer -= dt;
      this.playerCar.shieldMesh.visible = true;
      this.playerCar.shieldMesh.rotation.y += dt * 2.2;
    } else {
      this.playerCar.shieldMesh.visible = false;
    }

    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastText = null;
    }

    // Dynamic Camera: FOV widens on Boost/4D Shift + portrait pullback + tilt on steering + impact shake
    const portraitFactor = this.camera.aspect < 1 ? clamp(1 - this.camera.aspect, 0, 0.65) : 0;
    const baseFov = (this.dimensionActive ? 78 : this.boostActive ? 69 : 58) + portraitFactor * 36;
    this.cameraFov = damp(this.cameraFov, baseFov, 6, dt);
    this.camera.fov = this.cameraFov;
    this.camera.updateProjectionMatrix();

    this.trauma = Math.max(0, this.trauma - dt * 2.6);
    const shake = this.trauma * this.trauma * 0.55;
    const shakeX = (Math.random() * 2 - 1) * shake;
    const shakeY = (Math.random() * 2 - 1) * shake;

    this.cameraRoll = damp(this.cameraRoll, -latVel * 0.006, 7, dt);
    const baseZ = (this.boostActive ? 7.6 : this.dimensionActive ? 8.8 : 7.9) + portraitFactor * 5.2;
    this.camera.position.set(
      damp(this.camera.position.x, this.playerX * 0.58, 6, dt) + shakeX,
      3.55 + portraitFactor * 1.45 + this.playerY * 0.32 + shakeY,
      baseZ
    );
    this.camera.lookAt(this.playerX * 0.42, 1.1, -14);
    this.camera.rotation.z += this.cameraRoll;

    // 5D Speed lines when boosting or in 4D Bullet-Time
    this.speedLinesGroup.visible = this.boostActive || this.dimensionActive;
    if (this.speedLinesGroup.visible) {
      for (const m of this.speedLineMeshes) {
        m.position.z += stepZ * 2.4;
        if (m.position.z > 10) m.position.z = -58 - Math.random() * 20;
      }
    }

    // Smooth Day -> Sunset -> Night Cycle + 4D Tint
    this.updateAtmosphere(dt);

    // Spawn Traffic waves (always leaving >= 1 lane wide open!)
    this.spawnTimer -= simDt;
    if (this.spawnTimer <= 0) {
      const interval = Math.max(0.62, 1.48 - (this.level - 1) * 0.11);
      this.spawnTimer = interval + Math.random() * 0.25;
      this.spawnTrafficWave();
    }

    // Spawn Coins / Fuel / Shield pickups
    this.pickupTimer -= simDt;
    if (this.pickupTimer <= 0) {
      this.pickupTimer = 1.6 + Math.random() * 0.9;
      const lane = LANE_CENTERS[Math.floor(Math.random() * LANE_CENTERS.length)];
      const r = Math.random();
      const kind: PickupKind = r < 0.7 ? 'coin' : r < 0.9 ? 'fuel' : 'shield';
      this.spawnPickupRow(lane, -110, kind);
    }

    // Update Traffic & Collisions / Near-Misses
    for (let i = this.traffic.length - 1; i >= 0; i--) {
      const t = this.traffic[i];
      const relSpeed = this.speed - this.speed * VEHICLE_DIMS[t.kind].speedMult * 0.46;
      t.z += relSpeed * simDt;
      t.mesh.position.z = t.z;

      if (checkNearMiss(this.playerX, PLAYER_Z, 1.9, t)) {
        t.nearMissed = true;
        this.nearMisses += 1;
        this.combo = Math.min(8, this.combo + 1);
        this.maxCombo = Math.max(this.maxCombo, this.combo);
        this.comboTimer = 3.2;
        const pts = scoreWithCombo(VEHICLE_DIMS[t.kind].points, this.combo, this.dimensionActive);
        this.score += pts;
        this.dimensionCharge = Math.min(100, this.dimensionCharge + 18);
        const pan = clamp((t.x - this.playerX) / 6, -1, 1);
        speedAudio.playNearMiss(pan);
        triggerHaptic(18);
        this.showToast(`NEAR MISS x${this.combo}! +${pts}`);
      }

      if (
        !t.hit &&
        this.invulnTimer <= 0 &&
        checkVehicleCollision(this.playerX, this.playerY, PLAYER_Z, 1.9, 1.25, 4.2, t)
      ) {
        t.hit = true;
        if (this.shieldTimer > 0) {
          this.shieldTimer = 0;
          this.invulnTimer = 0.85;
          this.trauma = 0.45;
          this.showToast('SHIELD BLOCKED!');
          speedAudio.playCrash();
          triggerHaptic([35, 30, 35]);
        } else {
          this.health = Math.max(0, this.health - 34);
          this.combo = 0;
          this.invulnTimer = 1.1;
          this.trauma = 0.85;
          speedAudio.playCrash();
          triggerHaptic([60, 40, 80]);
          this.showToast('CRASH! -34 HP');
          if (this.health <= 0) {
            this.endGame();
            return;
          }
        }
      }

      if (t.z > 22) {
        this.scene.remove(t.mesh);
        this.traffic.splice(i, 1);
      }
    }

    // Update Pickups
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      p.z += stepZ;
      p.mesh.position.z = p.z;
      p.mesh.rotation.y += dt * 3.6;

      if (!p.collected && Math.abs(p.z - PLAYER_Z) < 2.2 && Math.abs(p.x - this.playerX) < 1.9 && this.playerY < 2.2) {
        p.collected = true;
        p.mesh.visible = false;
        const pan = clamp((p.x - this.playerX) / 6, -1, 1);
        if (p.kind === 'coin') {
          this.coins += 1;
          this.score += scoreWithCombo(25, Math.max(1, this.combo), this.dimensionActive);
          this.dimensionCharge = Math.min(100, this.dimensionCharge + 5);
          speedAudio.playCoin(pan);
          triggerHaptic(10);
        } else if (p.kind === 'fuel') {
          this.fuel = Math.min(100, this.fuel + 45);
          speedAudio.playPickup();
          triggerHaptic(18);
          this.showToast('NITRO FUEL +45');
        } else {
          this.shieldTimer = 9;
          speedAudio.playPickup();
          triggerHaptic([20, 20, 20]);
          this.showToast('ENERGY SHIELD!');
        }
      }

      if (p.z > 16 || p.collected) {
        this.scene.remove(p.mesh);
        this.pickups.splice(i, 1);
      }
    }

    // Audio engine & rhythmic beat update
    speedAudio.updateEngine(clamp((this.speed - 30) / 50, 0, 1), true, this.dimensionActive, dt);

    // Throttled HUD updates
    this.hudAccum += dt;
    if (this.hudAccum >= 0.08) {
      this.hudAccum = 0;
      this.emitHud();
    }
  }

  private updateAtmosphere(dt: number) {
    const { phase, label } = getDayCycleState(this.score);
    this.timeOfDay = label;

    // Blend sky, sun, hemi fill smoothly
    if (phase < 0.36) {
      const k = phase / 0.36;
      _tmpColor.copy(SKY_DAY).lerp(SKY_SUNSET, k * 0.25);
      _tmpColor2.copy(SUN_DAY).lerp(SUN_SUNSET, k * 0.25);
      this.dirLight.intensity = 1.9;
      this.hemiLight.color.copy(HEMI_SKY_DAY);
      this.roadMat.roughness = 0.72;
    } else if (phase < 0.68) {
      const k = (phase - 0.36) / 0.32;
      _tmpColor.copy(SKY_SUNSET).lerp(SKY_NIGHT, k);
      _tmpColor2.copy(SUN_SUNSET).lerp(SUN_NIGHT, k);
      this.dirLight.intensity = 1.45 - k * 0.65;
      this.hemiLight.color.copy(HEMI_SKY_SUNSET).lerp(HEMI_SKY_NIGHT, k);
      this.roadMat.roughness = 0.56 - k * 0.24; // wet reflective glow at dusk/night!
    } else {
      const k = (phase - 0.68) / 0.32;
      _tmpColor.copy(SKY_NIGHT).lerp(SKY_DAY, k * 0.55);
      _tmpColor2.copy(SUN_NIGHT).lerp(SUN_DAY, k * 0.55);
      this.dirLight.intensity = 0.8 + k * 0.6;
      this.hemiLight.color.copy(HEMI_SKY_NIGHT).lerp(HEMI_SKY_DAY, k * 0.5);
      this.roadMat.roughness = 0.32 + k * 0.3;
    }

    if (this.dimensionActive) {
      _tmpColor.lerp(SKY_4D, 0.72);
    }

    (this.scene.background as THREE.Color).lerp(_tmpColor, 1 - Math.exp(-3 * dt));
    this.fog.color.copy(this.scene.background as THREE.Color);
    this.dirLight.color.lerp(_tmpColor2, 1 - Math.exp(-3 * dt));

    // Streetlight bulbs glow brightly at night & 4D mode
    const lampHex = this.timeOfDay === 'NIGHT' || this.dimensionActive ? 0x38bdf8 : 0xfef08a;
    for (const mat of this.lampBulbMats) mat.color.setHex(lampHex);
  }

  private spawnTrafficWave() {
    const laneIndices = [0, 1, 2, 3].sort(() => Math.random() - 0.5);
    const waveCount = this.level >= 3 && Math.random() < 0.55 ? 2 : 1;
    const kinds: TrafficKind[] = ['auto', 'taxi', 'sedan', 'truck', 'bus'];

    for (let i = 0; i < waveCount; i++) {
      const laneX = LANE_CENTERS[laneIndices[i]];
      const kind = kinds[Math.floor(Math.random() * kinds.length)];
      this.spawnTrafficVehicle(laneX, -118 - i * 16, kind);
    }
  }

  private spawnTrafficVehicle(x: number, z: number, kind: TrafficKind) {
    const dim = VEHICLE_DIMS[kind];
    const mesh = createTrafficVehicle(kind, this.hornTex);
    mesh.position.set(x, 0, z);
    this.scene.add(mesh);
    this.traffic.push({
      mesh,
      kind,
      x,
      z,
      w: dim.w,
      h: dim.h,
      l: dim.l,
      nearMissed: false,
      hit: false,
    });
  }

  private spawnPickupRow(x: number, z: number, kind: PickupKind) {
    const count = kind === 'coin' ? 3 : 1;
    for (let i = 0; i < count; i++) {
      const g = new THREE.Group();
      if (kind === 'coin') {
        const coin = new THREE.Mesh(
          new THREE.CylinderGeometry(0.55, 0.55, 0.16, 12),
          new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.9, roughness: 0.18 })
        );
        coin.rotation.x = Math.PI / 2;
        g.add(coin);
      } else if (kind === 'fuel') {
        const can = new THREE.Mesh(
          new THREE.BoxGeometry(0.75, 0.95, 0.45),
          new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35 })
        );
        const cap = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, 0.2, 0.24),
          new THREE.MeshBasicMaterial({ color: 0xfde047 })
        );
        cap.position.y = 0.55;
        g.add(can, cap);
      } else {
        const orb = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.62),
          new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.6, roughness: 0.15 })
        );
        g.add(orb);
      }
      const pz = z - i * 4.2;
      g.position.set(x, 0.95, pz);
      this.scene.add(g);
      this.pickups.push({ kind, x, z: pz, mesh: g, collected: false });
    }
  }

  private endGame() {
    this.appState = 'gameover';
    this.dimensionActive = false;
    this.boostActive = false;
    const roundedScore = Math.round(this.score);
    if (roundedScore > this.highScore) {
      this.highScore = roundedScore;
      try {
        localStorage.setItem(HIGH_SCORE_KEY, String(this.highScore));
      } catch {
        // ignore storage failure
      }
    }
    this.syncBodyState();
    this.emitHud();
  }

  private emitHud() {
    this.onHud({
      appState: this.appState,
      score: Math.round(this.score),
      highScore: Math.round(this.highScore),
      distanceKm: Number((this.distanceM / 1000).toFixed(2)),
      speedKmh: Math.round(this.speed * 3.6),
      level: this.level,
      coins: this.coins,
      health: Math.round(this.health),
      fuel: Math.round(this.fuel),
      combo: this.combo,
      maxCombo: this.maxCombo,
      nearMisses: this.nearMisses,
      dimensionCharge: Math.round(this.dimensionCharge),
      dimensionActive: this.dimensionActive,
      boostActive: this.boostActive,
      shieldActive: this.shieldTimer > 0,
      timeOfDay: this.timeOfDay,
      muted: speedAudio.isMuted(),
      toastText: this.toastText,
      toastKey: this.toastKey,
      skinId: this.skinId,
    });
  }
}
