import * as THREE from 'three';
import { CarSkin, ROAD_WIDTH, TrafficKind } from './types';

function makeCanvasTexture(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeatX = 1,
  repeatY = 1,
  anisotropy = 4
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  return tex;
}

export function createRoadTexture(anisotropy: number): THREE.CanvasTexture {
  return makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      // Base worn asphalt
      ctx.fillStyle = '#252930';
      ctx.fillRect(0, 0, w, h);

      // Subtle tire wear bands & grit
      for (let i = 0; i < 650; i++) {
        const x = Math.random() * w;
        const y = Math.random() * h;
        const shade = 28 + Math.floor(Math.random() * 24);
        ctx.fillStyle = `rgb(${shade},${shade + 2},${shade + 6})`;
        ctx.fillRect(x, y, 2, 4);
      }

      // Faint glossy tire tracks along 4 lanes
      ctx.fillStyle = 'rgba(15, 18, 22, 0.35)';
      [0.18, 0.39, 0.61, 0.82].forEach((frac) => {
        ctx.fillRect(w * frac - 26, 0, 14, h);
        ctx.fillRect(w * frac + 12, 0, 14, h);
      });

      // Outer golden-yellow expressway shoulder lines
      ctx.fillStyle = '#facc15';
      ctx.fillRect(18, 0, 10, h);
      ctx.fillRect(w - 28, 0, 10, h);

      // Dashed white lane dividers (3 inner dividers for 4 lanes)
      ctx.fillStyle = '#e2e8f0';
      const innerX = [w * 0.285, w * 0.5, w * 0.715];
      for (const lx of innerX) {
        for (let y = 16; y < h; y += 128) {
          if (lx === w * 0.5) {
            ctx.fillStyle = '#f59e0b';
          } else {
            ctx.fillStyle = '#f1f5f9';
          }
          ctx.fillRect(lx - 4, y, 8, 68);
        }
      }
    },
    1,
    18,
    anisotropy
  );
}

export function createCurbTexture(anisotropy: number): THREE.CanvasTexture {
  return makeCanvasTexture(
    64,
    256,
    (ctx, w, h) => {
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#facc15' : '#18181b';
        ctx.fillRect(0, i * (h / 4), w, h / 4);
      }
    },
    1,
    28,
    anisotropy
  );
}

export function createHornOkTexture(anisotropy: number): THREE.CanvasTexture {
  return makeCanvasTexture(
    256,
    192,
    (ctx, w, h) => {
      // Festive colorful Indian truck rear art panel
      ctx.fillStyle = '#c2410c';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 10;
      ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.fillStyle = '#15803d';
      ctx.fillRect(20, 22, w - 40, 46);
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 30px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('HORN OK', w / 2, 55);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 36px sans-serif';
      ctx.fillText('PLEASE', w / 2, 114);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(w / 2, 152, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(w / 2, 152, 9, 0, Math.PI * 2);
      ctx.fill();
    },
    1,
    1,
    anisotropy
  );
}

export function createHighwaySignTexture(anisotropy: number): THREE.CanvasTexture {
  return makeCanvasTexture(
    512,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#047857';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 8;
      ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 32px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('MUMBAI  ↑  42 KM', w / 2, 56);
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText('NH-48 EXPRESSWAY · GO FAST', w / 2, 98);
    },
    1,
    1,
    anisotropy
  );
}

const sharedWheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.28, 12);
sharedWheelGeo.rotateZ(Math.PI / 2);
const sharedRimGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.3, 8);
sharedRimGeo.rotateZ(Math.PI / 2);
const wheelMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85, metalness: 0.1 });
const rimMat = new THREE.MeshStandardMaterial({ color: 0xd4d4d8, roughness: 0.25, metalness: 0.85 });
const glassMat = new THREE.MeshStandardMaterial({
  color: 0x0f172a,
  roughness: 0.12,
  metalness: 0.9,
});
const headlightMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
const taillightMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

function addWheel(group: THREE.Group, x: number, y: number, z: number, scale = 1): THREE.Mesh {
  const w = new THREE.Mesh(sharedWheelGeo, wheelMat);
  w.scale.set(scale, scale, scale);
  w.position.set(x, y, z);
  const rim = new THREE.Mesh(sharedRimGeo, rimMat);
  w.add(rim);
  group.add(w);
  return w;
}

export interface PlayerCarRefs {
  group: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
  wheels: THREE.Mesh[];
  flameLeft: THREE.Mesh;
  flameRight: THREE.Mesh;
  shieldMesh: THREE.Mesh;
  headlightLeft: THREE.Mesh;
  headlightRight: THREE.Mesh;
  contactShadow: THREE.Mesh;
}

export function createPlayerCar(skin: CarSkin): PlayerCarRefs {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: skin.body,
    roughness: 0.22,
    metalness: 0.65,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: skin.accent,
    roughness: 0.3,
    metalness: 0.5,
  });
  const darkTrim = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.65, metalness: 0.3 });

  // Soft radial contact shadow grounded under car (no sharp rectangle edges)
  const sc = document.createElement('canvas');
  sc.width = 128;
  sc.height = 128;
  const sctx = sc.getContext('2d')!;
  const sg = sctx.createRadialGradient(64, 64, 14, 64, 64, 60);
  sg.addColorStop(0, 'rgba(5, 7, 12, 0.72)');
  sg.addColorStop(0.55, 'rgba(5, 7, 12, 0.36)');
  sg.addColorStop(1, 'rgba(5, 7, 12, 0)');
  sctx.fillStyle = sg;
  sctx.fillRect(0, 0, 128, 128);
  const shadowTex = new THREE.CanvasTexture(sc);
  const shadowGeo = new THREE.PlaneGeometry(3.2, 5.8);
  shadowGeo.rotateX(-Math.PI / 2);
  const contactShadow = new THREE.Mesh(
    shadowGeo,
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
  );
  contactShadow.position.y = 0.03;
  group.add(contactShadow);

  // Lower sculpted chassis + wider rear fenders
  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.5, 4.25), bodyMat);
  hull.position.set(0, 0.58, 0);
  hull.castShadow = true;
  group.add(hull);

  const fenderGeo = new THREE.BoxGeometry(0.24, 0.42, 1.35);
  const fL = new THREE.Mesh(fenderGeo, bodyMat);
  fL.position.set(-0.98, 0.62, 1.25);
  const fR = new THREE.Mesh(fenderGeo, bodyMat);
  fR.position.set(0.98, 0.62, 1.25);
  group.add(fL, fR);

  // Front sloped hood & splitter
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.24, 1.4), bodyMat);
  hood.position.set(0, 0.82, -1.25);
  hood.rotation.x = 0.16;
  group.add(hood);

  const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.12, 0.48), darkTrim);
  splitter.position.set(0, 0.3, -2.02);
  group.add(splitter);

  // Rear diffuser & twin exhaust pipes
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.22, 0.28), darkTrim);
  diffuser.position.set(0, 0.36, 2.08);
  group.add(diffuser);
  const pipeGeo = new THREE.CylinderGeometry(0.11, 0.12, 0.24, 10);
  pipeGeo.rotateX(Math.PI / 2);
  const pipeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.2 });
  const pL = new THREE.Mesh(pipeGeo, pipeMat);
  pL.position.set(-0.42, 0.38, 2.2);
  const pR = new THREE.Mesh(pipeGeo, pipeMat);
  pR.position.set(0.42, 0.38, 2.2);
  group.add(pL, pR);

  // Center racing stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 4.22), accentMat);
  stripe.position.set(0, 0.85, 0);
  group.add(stripe);

  // Aerodynamic glass cabin canopy
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.5, 1.95), glassMat);
  cabin.position.set(0, 1.06, 0.18);
  cabin.castShadow = true;
  group.add(cabin);

  // Roof cap
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.08, 1.42), bodyMat);
  roof.position.set(0, 1.32, 0.26);
  group.add(roof);

  // Rear GT spoiler wing with endplates
  const strutGeo = new THREE.BoxGeometry(0.08, 0.42, 0.24);
  const sL = new THREE.Mesh(strutGeo, darkTrim);
  sL.position.set(-0.62, 1.02, 1.82);
  const sR = new THREE.Mesh(strutGeo, darkTrim);
  sR.position.set(0.62, 1.02, 1.82);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.09, 0.46), accentMat);
  wing.position.set(0, 1.24, 1.86);
  wing.rotation.x = 0.12;
  const endGeo = new THREE.BoxGeometry(0.06, 0.28, 0.52);
  const eL = new THREE.Mesh(endGeo, darkTrim);
  eL.position.set(-1.05, 1.24, 1.86);
  const eR = new THREE.Mesh(endGeo, darkTrim);
  eR.position.set(1.05, 1.24, 1.86);
  group.add(sL, sR, wing, eL, eR);

  // Dual sculpted glowing taillights + rear lightbar
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.11, 0.08), taillightMat);
  tailBar.position.set(0, 0.68, 2.13);
  const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.1), taillightMat);
  tailL.position.set(-0.68, 0.68, 2.13);
  const tailR = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.1), taillightMat);
  tailR.position.set(0.68, 0.68, 2.13);
  group.add(tailBar, tailL, tailR);

  // Headlights
  const hlGeo = new THREE.BoxGeometry(0.42, 0.14, 0.08);
  const headlightLeft = new THREE.Mesh(hlGeo, headlightMat);
  headlightLeft.position.set(-0.64, 0.62, -2.13);
  const headlightRight = new THREE.Mesh(hlGeo, headlightMat);
  headlightRight.position.set(0.64, 0.62, -2.13);
  group.add(headlightLeft, headlightRight);

  // Nitro exhaust flame cones
  const flameGeo = new THREE.ConeGeometry(0.18, 1.4, 8);
  flameGeo.rotateX(Math.PI / 2);
  const flameMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 });
  const flameLeft = new THREE.Mesh(flameGeo, flameMat);
  flameLeft.position.set(-0.42, 0.42, 2.6);
  flameLeft.visible = false;
  const flameRight = new THREE.Mesh(flameGeo, flameMat);
  flameRight.position.set(0.42, 0.42, 2.6);
  flameRight.visible = false;
  group.add(flameLeft, flameRight);

  // Energy Shield bubble (invisible until shield pickup active)
  const shieldMesh = new THREE.Mesh(
    new THREE.SphereGeometry(2.6, 18, 14),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.24,
      wireframe: true,
    })
  );
  shieldMesh.position.set(0, 0.9, 0);
  shieldMesh.visible = false;
  group.add(shieldMesh);

  // 4 rotating wheels
  const wheels = [
    addWheel(group, -0.96, 0.36, -1.25),
    addWheel(group, 0.96, 0.36, -1.25),
    addWheel(group, -0.98, 0.38, 1.25, 1.06),
    addWheel(group, 0.98, 0.38, 1.25, 1.06),
  ];

  return {
    group,
    bodyMat,
    accentMat,
    wheels,
    flameLeft,
    flameRight,
    shieldMesh,
    headlightLeft,
    headlightRight,
    contactShadow,
  };
}

export function createTrafficVehicle(kind: TrafficKind, hornTex: THREE.CanvasTexture): THREE.Group {
  const g = new THREE.Group();
  const bodyColors = [0x2563eb, 0x059669, 0xe11d48, 0x7c3aed, 0xd97706, 0x475569];
  const randColor = bodyColors[Math.floor(Math.random() * bodyColors.length)];

  if (kind === 'auto') {
    // Iconic Indian Auto-Rickshaw (green/yellow!)
    const lowerMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.5, metalness: 0.2 });
    const topMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.65, metalness: 0.05 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.72, 2.5), lowerMat);
    body.position.set(0, 0.58, 0);
    body.castShadow = true;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.76, 2.2), topMat);
    roof.position.set(0, 1.32, 0.14);
    const wind = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.45, 0.1), glassMat);
    wind.position.set(0, 1.28, -0.98);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.16, 0.08), taillightMat);
    tail.position.set(0, 0.56, 1.28);
    g.add(body, roof, wind, tail);
    addWheel(g, 0, 0.28, -1.02, 0.78);
    addWheel(g, -0.74, 0.28, 0.86, 0.78);
    addWheel(g, 0.74, 0.28, 0.86, 0.78);
  } else if (kind === 'taxi') {
    // Iconic Yellow-Top Mumbai Taxi
    const blackMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.3, metalness: 0.5 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.2 });
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.64, 4.1), blackMat);
    hull.position.set(0, 0.64, 0);
    hull.castShadow = true;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.56, 2.25), yellowMat);
    cabin.position.set(0, 1.2, 0.12);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.38, 1.98), glassMat);
    glass.position.set(0, 1.15, 0.12);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.18, 0.25), headlightMat);
    sign.position.set(0, 1.56, 0.1);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.16, 0.08), taillightMat);
    tail.position.set(0, 0.68, 2.08);
    g.add(hull, cabin, glass, sign, tail);
    addWheel(g, -0.92, 0.34, -1.25, 0.94);
    addWheel(g, 0.92, 0.34, -1.25, 0.94);
    addWheel(g, -0.92, 0.34, 1.25, 0.94);
    addWheel(g, 0.92, 0.34, 1.25, 0.94);
  } else if (kind === 'truck') {
    // Painted Indian Highway Truck with HORN OK PLEASE rear!
    const cabMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.42, metalness: 0.25 });
    const cargoMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.72, metalness: 0.1 });
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.35, 2.0, 2.1), cabMat);
    cab.position.set(0, 1.38, -2.5);
    cab.castShadow = true;
    const crown = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.45, 0.65), new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 }));
    crown.position.set(0, 2.55, -2.95);
    const cargo = new THREE.Mesh(new THREE.BoxGeometry(2.44, 2.65, 5.2), cargoMat);
    cargo.position.set(0, 1.78, 1.05);
    cargo.castShadow = true;
    const rearArt = new THREE.Mesh(
      new THREE.PlaneGeometry(2.32, 2.1),
      new THREE.MeshBasicMaterial({ map: hornTex })
    );
    rearArt.position.set(0, 1.85, 3.67);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.2, 0.08), taillightMat);
    tail.position.set(0, 0.78, 3.67);
    g.add(cab, crown, cargo, rearArt, tail);
    addWheel(g, -1.16, 0.46, -2.3, 1.25);
    addWheel(g, 1.16, 0.46, -2.3, 1.25);
    addWheel(g, -1.16, 0.46, 0.9, 1.25);
    addWheel(g, 1.16, 0.46, 0.9, 1.25);
    addWheel(g, -1.16, 0.46, 2.6, 1.25);
    addWheel(g, 1.16, 0.46, 2.6, 1.25);
  } else if (kind === 'bus') {
    const busMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4, metalness: 0.25 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.45 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.55, 8.4), busMat);
    body.position.set(0, 1.7, 0);
    body.castShadow = true;
    const band = new THREE.Mesh(new THREE.BoxGeometry(2.54, 0.28, 8.44), stripeMat);
    band.position.set(0, 1.2, 0);
    const windows = new THREE.Mesh(new THREE.BoxGeometry(2.53, 0.85, 7.6), glassMat);
    windows.position.set(0, 2.15, 0);
    const ac = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.28, 2.8), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 }));
    ac.position.set(0, 3.1, -0.5);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.22, 0.08), taillightMat);
    tail.position.set(0, 0.85, 4.23);
    g.add(body, band, windows, ac, tail);
    addWheel(g, -1.2, 0.46, -2.8, 1.25);
    addWheel(g, 1.2, 0.46, -2.8, 1.25);
    addWheel(g, -1.2, 0.46, 2.4, 1.25);
    addWheel(g, 1.2, 0.46, 2.4, 1.25);
  } else {
    // Modern Highway Sedan
    const sMat = new THREE.MeshStandardMaterial({ color: randColor, roughness: 0.26, metalness: 0.58 });
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.58, 4.3), sMat);
    hull.position.set(0, 0.62, 0);
    hull.castShadow = true;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.54, 2.15), glassMat);
    cabin.position.set(0, 1.15, 0.14);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.08, 1.6), sMat);
    roof.position.set(0, 1.44, 0.16);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.14, 0.08), taillightMat);
    tail.position.set(0, 0.68, 2.17);
    g.add(hull, cabin, roof, tail);
    addWheel(g, -0.94, 0.34, -1.32, 0.94);
    addWheel(g, 0.94, 0.34, -1.32, 0.94);
    addWheel(g, -0.94, 0.34, 1.32, 0.94);
    addWheel(g, 0.94, 0.34, 1.32, 0.94);
  }

  return g;
}

export function createRoadsidePalm(): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7a5030, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x267f3c, roughness: 0.72 });
  const leafTipMat = new THREE.MeshStandardMaterial({ color: 0x3ba34b, roughness: 0.68 });
  const nutMat = new THREE.MeshStandardMaterial({ color: 0x4b3119, roughness: 0.85 });

  // Segmented slightly curved trunk
  const seg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 3.2, 7), trunkMat);
  seg1.position.y = 1.6;
  seg1.castShadow = true;
  const seg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 3.3, 7), trunkMat);
  seg2.position.set(0.2, 4.7, 0);
  seg2.rotation.z = -0.09;
  seg2.castShadow = true;
  g.add(seg1, seg2);

  const crown = new THREE.Group();
  crown.position.set(0.35, 6.25, 0);
  for (let i = 0; i < 3; i++) {
    const nut = new THREE.Mesh(new THREE.SphereGeometry(0.22, 6, 6), nutMat);
    const a = (i / 3) * Math.PI * 2;
    nut.position.set(Math.cos(a) * 0.24, -0.18, Math.sin(a) * 0.24);
    crown.add(nut);
  }

  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const pivot = new THREE.Group();
    pivot.rotation.y = a;
    const baseLeaf = new THREE.Mesh(new THREE.ConeGeometry(0.65, 2.2, 4), leafMat);
    baseLeaf.rotation.x = Math.PI * 0.42;
    baseLeaf.scale.set(1, 1, 0.18);
    baseLeaf.position.set(0, 0.35, 1.0);
    const tipLeaf = new THREE.Mesh(new THREE.ConeGeometry(0.5, 2.1, 4), leafTipMat);
    tipLeaf.rotation.x = Math.PI * 0.68;
    tipLeaf.scale.set(1, 1, 0.16);
    tipLeaf.position.set(0, -0.05, 2.5);
    pivot.add(baseLeaf, tipLeaf);
    crown.add(pivot);
  }
  g.add(crown);
  return g;
}

export function createStreetLight(): { group: THREE.Group; bulbMat: THREE.MeshBasicMaterial } {
  const g = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.75 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 7.2, 6), poleMat);
  pole.position.y = 3.6;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.1, 0.1), poleMat);
  arm.position.set(1.0, 7.1, 0);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.14, 0.28), bulbMat);
  bulb.position.set(1.9, 7.0, 0);
  g.add(pole, arm, bulb);
  return { group: g, bulbMat };
}

export function createHighwayGantry(signTex: THREE.CanvasTexture): THREE.Group {
  const g = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.35, metalness: 0.75 });
  const halfSpan = ROAD_WIDTH / 2 + 1.2;
  const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 8.6, 8), steelMat);
  pL.position.set(-halfSpan, 4.3, 0);
  const pR = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 8.6, 8), steelMat);
  pR.position.set(halfSpan, 4.3, 0);
  const beam = new THREE.Mesh(new THREE.BoxGeometry(halfSpan * 2 + 0.6, 0.55, 0.55), steelMat);
  beam.position.set(0, 8.1, 0);
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(10.8, 2.7, 0.24),
    [
      steelMat,
      steelMat,
      steelMat,
      steelMat,
      new THREE.MeshBasicMaterial({ map: signTex }),
      steelMat,
    ]
  );
  sign.position.set(0, 7.9, 0.2);
  g.add(pL, pR, beam, sign);
  return g;
}
