import * as THREE from 'three';
import { MinimapPoint, TimeOfDay } from './types';

export const ROAD_WIDTH = 17.5;
export const HALF_ROAD = ROAD_WIDTH / 2;

export interface TrackSample {
  s: number;
  x: number;
  y: number;
  z: number;
  tx: number;
  ty: number;
  tz: number;
  rx: number;
  rz: number;
  heading: number;
  curvature: number; // signed rad/unit (+ right, - left)
}

export interface BoostPad {
  s: number;
  offset: number;
  width: number;
  length: number;
}

export interface PuddleHazard {
  s: number;
  offset: number;
  radius: number;
}

export interface SpeedBreaker {
  s: number;
}

export interface BuiltTrack {
  group: THREE.Group;
  samples: TrackSample[];
  totalLength: number;
  minimapPoints: MinimapPoint[];
  minimapBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  boostPads: BoostPad[];
  puddles: PuddleHazard[];
  speedBreakers: SpeedBreaker[];
  metroTrain: THREE.Group;
  metroProgressRef: { t: number };
  streetLampBulbs: THREE.MeshStandardMaterial[];
  skyColor: number;
  dispose: () => void;
}

function createAsphaltTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Base worn charcoal asphalt
  ctx.fillStyle = '#313338';
  ctx.fillRect(0, 0, w, h);

  // Subtle gritty speckle
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const v = 38 + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Dusty brown Indian street shoulders
  const leftDust = ctx.createLinearGradient(0, 0, 56, 0);
  leftDust.addColorStop(0, 'rgba(138, 108, 78, 0.55)');
  leftDust.addColorStop(1, 'rgba(138, 108, 78, 0)');
  ctx.fillStyle = leftDust;
  ctx.fillRect(0, 0, 56, h);

  const rightDust = ctx.createLinearGradient(w - 56, 0, w, 0);
  rightDust.addColorStop(0, 'rgba(138, 108, 78, 0)');
  rightDust.addColorStop(1, 'rgba(138, 108, 78, 0.55)');
  ctx.fillStyle = rightDust;
  ctx.fillRect(w - 56, 0, 56, h);

  // Darker worn tire tracks
  ctx.fillStyle = 'rgba(20, 22, 25, 0.28)';
  ctx.fillRect(92, 0, 48, h);
  ctx.fillRect(195, 0, 48, h);
  ctx.fillRect(272, 0, 48, h);
  ctx.fillRect(374, 0, 48, h);

  // Outer white edge lines
  ctx.fillStyle = 'rgba(242, 240, 232, 0.88)';
  ctx.fillRect(20, 0, 8, h);
  ctx.fillRect(w - 28, 0, 8, h);

  // Double dashed golden center line
  ctx.fillStyle = '#facc15';
  for (let y = 16; y < h; y += 128) {
    ctx.fillRect(w / 2 - 10, y, 7, 72);
    ctx.fillRect(w / 2 + 3, y, 7, 72);
  }

  // Subtle white lane dashes
  ctx.fillStyle = 'rgba(242, 240, 232, 0.6)';
  for (let y = 40; y < h; y += 170) {
    ctx.fillRect(w * 0.27, y, 5, 58);
    ctx.fillRect(w * 0.73, y, 5, 58);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createCurbTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#dc2626' : '#f5f0e6';
    ctx.fillRect(0, i * 64, 64, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createShopSignTexture(title: string, subtitle: string, bg: string, fg: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.fillStyle = fg;
  ctx.font = 'bold 46px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 50);
  ctx.font = '600 24px sans-serif';
  ctx.fillText(subtitle, 256, 94);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBannerTexture(text: string, subtext: string, bg: string, accent: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 192);

  // Checkered trim strips
  const sq = 24;
  for (let x = 0; x < 1024; x += sq) {
    ctx.fillStyle = (x / sq) % 2 === 0 ? '#111111' : '#ffffff';
    ctx.fillRect(x, 0, sq, sq);
    ctx.fillStyle = (x / sq) % 2 === 0 ? '#ffffff' : '#111111';
    ctx.fillRect(x, 192 - sq, sq, sq);
  }

  ctx.fillStyle = accent;
  ctx.font = '900 76px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 512, 82);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(subtext, 512, 138);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGroundTexture(isNight: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = isNight ? '#242921' : '#8d8768';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    if (isNight) {
      ctx.fillStyle = Math.random() > 0.5 ? '#2b3227' : '#1d221c';
    } else {
      ctx.fillStyle = Math.random() > 0.5 ? '#7c8456' : '#9c916f';
    }
    ctx.fillRect(x, y, 4, 4);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(90, 90);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createChevronPadTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#92400e';
  ctx.fillRect(0, 0, 128, 256);

  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 18;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let y = 52; y < 260; y += 68) {
    ctx.beginPath();
    ctx.moveTo(22, y + 22);
    ctx.lineTo(64, y - 18);
    ctx.lineTo(106, y + 22);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const SHOP_SIGNS = [
  { title: 'SHARMA CHAI', sub: 'Kadak Cutting · Turbo Chai', bg: '#f59e0b', fg: '#18181b' },
  { title: 'BIRYANI POINT', sub: 'Full Plate · No Traffic', bg: '#b91c1c', fg: '#fef3c7' },
  { title: 'RAJU PUNCTURE', sub: '24 Hr Air · Tube Repair', bg: '#1d4ed8', fg: '#ffffff' },
  { title: 'BHAI MOBILE', sub: 'Screen Guard · Recharge', bg: '#0f766e', fg: '#f0fdfa' },
  { title: 'ROYAL BAKERY', sub: 'Egg Puff · Dil Khush', bg: '#7e22ce', fg: '#fef08a' },
  { title: 'APOLLO MEDICAL', sub: 'Bandage · Moov Spray', bg: '#15803d', fg: '#ffffff' },
  { title: 'SILICON GYM', sub: 'No Excuses · Only Push', bg: '#1f2937', fg: '#facc15' },
  { title: 'AUTO SPARES', sub: 'Horn · Indicator · Oil', bg: '#c2410c', fg: '#fff7ed' },
];

export function buildWindingTrack(
  timeOfDay: TimeOfDay,
  maxAnisotropy: number,
): BuiltTrack {
  const isNight = timeOfDay === 'night';
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const streetLampBulbs: THREE.MeshStandardMaterial[] = [];

  // Long winding "tedha-medha" Bengaluru-inspired route (~1,820m total)
  const controlPoints = [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, -90),
    new THREE.Vector3(18, 0.5, -185),
    new THREE.Vector3(78, 1.5, -265),
    new THREE.Vector3(158, 2.2, -315),
    new THREE.Vector3(215, 2.0, -395),
    new THREE.Vector3(190, 0.5, -490),   // Sharp left hairpin (Silk Board Turn!)
    new THREE.Vector3(110, 0, -545),
    new THREE.Vector3(35, 0.8, -605),
    new THREE.Vector3(22, 3.8, -700),    // Flyover rise
    new THREE.Vector3(65, 5.2, -795),
    new THREE.Vector3(145, 3.5, -860),
    new THREE.Vector3(215, 0.8, -920),
    new THREE.Vector3(250, 0, -1010),
    new THREE.Vector3(205, 0, -1100),    // Tight right-left S-chicane
    new THREE.Vector3(110, 0, -1135),
    new THREE.Vector3(30, 0, -1195),
    new THREE.Vector3(-12, 0.6, -1285),
    new THREE.Vector3(18, 1.0, -1385),
    new THREE.Vector3(96, 0.4, -1455),
    new THREE.Vector3(135, 0, -1550),
    new THREE.Vector3(95, 0, -1655),
    new THREE.Vector3(35, 0, -1745),
    new THREE.Vector3(35, 0, -1835),     // Final drop-off straight
  ];

  const curve = new THREE.CatmullRomCurve3(controlPoints, false, 'catmullrom', 0.45);
  const rawLength = curve.getLength();
  const numSamples = 520;
  const samples: TrackSample[] = [];
  const up = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i <= numSamples; i++) {
    const t = i / numSamples;
    const p = curve.getPointAt(t);
    const tan = curve.getTangentAt(t).normalize();
    const right = new THREE.Vector3().crossVectors(tan, up).normalize();
    const heading = Math.atan2(tan.x, tan.z); // 0 = +Z, PI = -Z
    samples.push({
      s: t * rawLength,
      x: p.x,
      y: p.y,
      z: p.z,
      tx: tan.x,
      ty: tan.y,
      tz: tan.z,
      rx: right.x,
      rz: right.z,
      heading,
      curvature: 0,
    });
  }

  // Smoothly calculate signed curvature (positive = curving right, negative = curving left)
  const stepDs = rawLength / numSamples;
  for (let i = 0; i <= numSamples; i++) {
    const i0 = Math.max(0, i - 5);
    const i1 = Math.min(numSamples, i + 5);
    let dh = samples[i1].heading - samples[i0].heading;
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;
    // Invert because turning right decreases heading angle in atan2(x,z)
    samples[i].curvature = -dh / Math.max(0.001, (i1 - i0) * stepDs);
  }

  // Minimap points & bounds
  const minimapPoints: MinimapPoint[] = [];
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i <= numSamples; i += 4) {
    const s = samples[i];
    minimapPoints.push({ x: s.x, z: s.z });
    if (s.x < minX) minX = s.x;
    if (s.x > maxX) maxX = s.x;
    if (s.z < minZ) minZ = s.z;
    if (s.z > maxZ) maxZ = s.z;
  }

  // Infinite-looking ground plane sitting slightly below Y=0
  const groundTex = createGroundTexture(isNight);
  const groundGeo = new THREE.PlaneGeometry(2400, 3200);
  const groundMat = new THREE.MeshStandardMaterial({
    map: groundTex,
    roughness: 0.96,
    metalness: 0.0,
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(110, -0.18, -900);
  ground.receiveShadow = true;
  group.add(ground);
  disposables.push(groundTex, groundGeo, groundMat);

  // Build Road Ribbon Geometry
  const roadPos: number[] = [];
  const roadUvs: number[] = [];
  const roadIdx: number[] = [];

  const curbPos: number[] = [];
  const curbUvs: number[] = [];
  const curbIdx: number[] = [];

  const skirtPos: number[] = [];
  const skirtIdx: number[] = [];

  const curbWidth = 0.85;
  const curbH = 0.24;

  for (let i = 0; i <= numSamples; i++) {
    const s = samples[i];
    const lx = s.x - s.rx * HALF_ROAD;
    const lz = s.z - s.rz * HALF_ROAD;
    const rx = s.x + s.rx * HALF_ROAD;
    const rz = s.z + s.rz * HALF_ROAD;
    const ry = s.y + 0.04;

    roadPos.push(lx, ry, lz, rx, ry, rz);
    const vCoord = s.s / 24;
    roadUvs.push(0, vCoord, 1, vCoord);

    // Side earth embankments under flyover / elevated sections
    const olx = s.x - s.rx * (HALF_ROAD + curbWidth + 0.4);
    const olz = s.z - s.rz * (HALF_ROAD + curbWidth + 0.4);
    const orx = s.x + s.rx * (HALF_ROAD + curbWidth + 0.4);
    const orz = s.z + s.rz * (HALF_ROAD + curbWidth + 0.4);
    skirtPos.push(olx, s.y - 0.3, olz, olx, -0.2, olz, orx, s.y - 0.3, orz, orx, -0.2, orz);

    // Left curb (top + inner side)
    const clx = s.x - s.rx * (HALF_ROAD + curbWidth);
    const clz = s.z - s.rz * (HALF_ROAD + curbWidth);
    const crx = s.x + s.rx * (HALF_ROAD + curbWidth);
    const crz = s.z + s.rz * (HALF_ROAD + curbWidth);
    curbPos.push(
      clx, ry + curbH, clz,
      lx, ry + curbH, lz,
      rx, ry + curbH, rz,
      crx, ry + curbH, crz,
    );
    const cv = s.s / 10;
    curbUvs.push(0, cv, 1, cv, 0, cv, 1, cv);

    if (i < numSamples) {
      const a = i * 2;
      roadIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);

      const c = i * 4;
      // Left curb top (+Y normal)
      curbIdx.push(c, c + 1, c + 4, c + 1, c + 5, c + 4);
      // Right curb top (+Y normal)
      curbIdx.push(c + 2, c + 3, c + 6, c + 3, c + 7, c + 6);

      const k = i * 4;
      // Outward-facing embankments
      skirtIdx.push(k, k + 4, k + 1, k + 4, k + 5, k + 1);
      skirtIdx.push(k + 2, k + 3, k + 6, k + 3, k + 7, k + 6);
    }
  }

  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPos, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUvs, 2));
  roadGeo.setIndex(roadIdx);
  roadGeo.computeVertexNormals();

  const asphaltTex = createAsphaltTexture(maxAnisotropy);
  const roadMat = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    roughness: 0.88,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);
  disposables.push(roadGeo, asphaltTex, roadMat);

  const curbGeo = new THREE.BufferGeometry();
  curbGeo.setAttribute('position', new THREE.Float32BufferAttribute(curbPos, 3));
  curbGeo.setAttribute('uv', new THREE.Float32BufferAttribute(curbUvs, 2));
  curbGeo.setIndex(curbIdx);
  curbGeo.computeVertexNormals();
  const curbTex = createCurbTexture(maxAnisotropy);
  const curbMat = new THREE.MeshStandardMaterial({
    map: curbTex,
    roughness: 0.78,
    metalness: 0.0,
  });
  const curbMesh = new THREE.Mesh(curbGeo, curbMat);
  curbMesh.receiveShadow = true;
  curbMesh.castShadow = true;
  group.add(curbMesh);
  disposables.push(curbGeo, curbTex, curbMat);

  const skirtGeo = new THREE.BufferGeometry();
  skirtGeo.setAttribute('position', new THREE.Float32BufferAttribute(skirtPos, 3));
  skirtGeo.setIndex(skirtIdx);
  skirtGeo.computeVertexNormals();
  const skirtMat = new THREE.MeshStandardMaterial({
    color: 0x6b7280,
    roughness: 0.92,
  });
  group.add(new THREE.Mesh(skirtGeo, skirtMat));
  disposables.push(skirtGeo, skirtMat);

  // Start & Finish Arches
  const startBannerTex = createBannerTexture('DELIVERY KALESH', 'ONE PARCEL · FULL CHAOS', '#facc15', '#18181b');
  const finishBannerTex = createBannerTexture('DROP-OFF POINT', '5-STAR DELIVERY FINISH', '#16a34a', '#fef08a');
  const addArch = (sPos: number, tex: THREE.CanvasTexture, postColor: number) => {
    const sm = sampleTrack(samples, rawLength, sPos);
    const arch = new THREE.Group();
    arch.position.set(sm.x, sm.y, sm.z);
    arch.rotation.y = sm.heading + Math.PI;

    const postGeo = new THREE.BoxGeometry(0.9, 9.2, 0.9);
    const postMat = new THREE.MeshStandardMaterial({ color: postColor, roughness: 0.4, metalness: 0.3 });
    const leftPost = new THREE.Mesh(postGeo, postMat);
    leftPost.position.set(-HALF_ROAD - 1.0, 4.6, 0);
    leftPost.castShadow = true;
    const rightPost = new THREE.Mesh(postGeo, postMat);
    rightPost.position.set(HALF_ROAD + 1.0, 4.6, 0);
    rightPost.castShadow = true;

    const bannerGeo = new THREE.BoxGeometry(ROAD_WIDTH + 3.2, 2.7, 0.7);
    const bannerMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 });
    const banner = new THREE.Mesh(bannerGeo, bannerMat);
    banner.position.set(0, 8.2, 0);
    banner.castShadow = true;

    arch.add(leftPost, rightPost, banner);
    group.add(arch);
    disposables.push(postGeo, postMat, bannerGeo, bannerMat, tex);
  };
  addArch(14, startBannerTex, 0xfacc15);
  addArch(rawLength - 35, finishBannerTex, 0x16a34a);

  // Boost pads (Chai Turbo strips)
  const boostPads: BoostPad[] = [
    { s: 120, offset: -3.2, width: 3.4, length: 12 },
    { s: 295, offset: 3.4, width: 3.4, length: 12 },
    { s: 515, offset: 0, width: 3.6, length: 12 },
    { s: 735, offset: -3.6, width: 3.4, length: 12 },
    { s: 970, offset: 2.8, width: 3.4, length: 12 },
    { s: 1185, offset: -2.4, width: 3.6, length: 12 },
    { s: 1410, offset: 3.2, width: 3.4, length: 12 },
    { s: 1620, offset: 0, width: 4.0, length: 14 },
  ];
  const padTex = createChevronPadTexture();
  const padGeo = new THREE.PlaneGeometry(1, 1);
  const padMat = new THREE.MeshStandardMaterial({
    map: padTex,
    emissive: 0xf59e0b,
    emissiveIntensity: isNight ? 1.15 : 0.45,
    roughness: 0.4,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  for (const pad of boostPads) {
    const sm = sampleTrack(samples, rawLength, pad.s);
    const m = new THREE.Mesh(padGeo, padMat);
    m.scale.set(pad.width, pad.length, 1);
    m.rotation.order = 'YXZ';
    m.rotation.y = sm.heading + Math.PI;
    m.rotation.x = -Math.PI / 2;
    m.position.set(sm.x + sm.rx * pad.offset, sm.y + 0.08, sm.z + sm.rz * pad.offset);
    group.add(m);
  }
  disposables.push(padTex, padGeo, padMat);

  // Oil / Mud Puddles (cause slip / normal fall if hit recklessly!)
  const puddles: PuddleHazard[] = [
    { s: 215, offset: 4.2, radius: 2.6 },
    { s: 440, offset: -2.8, radius: 2.8 },
    { s: 650, offset: 3.8, radius: 2.5 },
    { s: 880, offset: -4.0, radius: 2.8 },
    { s: 1095, offset: 1.5, radius: 2.7 },
    { s: 1320, offset: -3.5, radius: 2.9 },
    { s: 1540, offset: 3.0, radius: 2.6 },
  ];
  const puddleGeo = new THREE.CircleGeometry(1, 18);
  const puddleMat = new THREE.MeshStandardMaterial({
    color: 0x3b2f24,
    roughness: 0.14,
    metalness: 0.45,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  for (const p of puddles) {
    const sm = sampleTrack(samples, rawLength, p.s);
    const m = new THREE.Mesh(puddleGeo, puddleMat);
    m.scale.set(p.radius, p.radius * 1.35, 1);
    m.rotation.x = -Math.PI / 2;
    m.position.set(sm.x + sm.rx * p.offset, sm.y + 0.07, sm.z + sm.rz * p.offset);
    group.add(m);
  }
  disposables.push(puddleGeo, puddleMat);

  // Yellow-black speed breakers
  const speedBreakers: SpeedBreaker[] = [
    { s: 165 }, { s: 380 }, { s: 605 }, { s: 1045 }, { s: 1475 }, { s: 1710 },
  ];
  const bumpGeo = new THREE.CylinderGeometry(0.45, 0.45, ROAD_WIDTH - 0.6, 10);
  bumpGeo.rotateZ(Math.PI / 2);
  bumpGeo.scale(1, 0.42, 1.8);
  const bumpMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.72 });
  for (const sb of speedBreakers) {
    const sm = sampleTrack(samples, rawLength, sb.s);
    const m = new THREE.Mesh(bumpGeo, bumpMat);
    m.position.set(sm.x, sm.y + 0.04, sm.z);
    m.rotation.y = sm.heading + Math.PI;
    group.add(m);
  }
  disposables.push(bumpGeo, bumpMat);

  // Overhead Bengaluru Metro Viaduct along a dramatic stretch
  const metroMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.8 });
  const pillarGeo = new THREE.CylinderGeometry(1.15, 1.35, 12.5, 10);
  const capGeo = new THREE.BoxGeometry(10.5, 1.4, 2.6);
  const railGeo = new THREE.BoxGeometry(0.6, 1.25, 18);
  const deckPts: THREE.Vector3[] = [];

  for (let sPos = 240; sPos <= 1520; sPos += 42) {
    const sm = sampleTrack(samples, rawLength, sPos);
    const side = sPos < 900 ? -1 : 1;
    const vx = sm.x + sm.rx * (side * (HALF_ROAD + 7.2));
    const vz = sm.z + sm.rz * (side * (HALF_ROAD + 7.2));
    const vy = Math.max(0, sm.y);
    deckPts.push(new THREE.Vector3(vx, vy + 12.6, vz));

    const pillar = new THREE.Mesh(pillarGeo, metroMat);
    pillar.position.set(vx, vy + 6.2, vz);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    group.add(pillar);

    const cap = new THREE.Mesh(capGeo, metroMat);
    cap.position.set(vx, vy + 12.0, vz);
    cap.rotation.y = sm.heading;
    group.add(cap);
  }
  const viaductCurve = new THREE.CatmullRomCurve3(deckPts);
  const viaductGeo = new THREE.TubeGeometry(viaductCurve, 80, 2.9, 6, false);
  viaductGeo.scale(1, 0.34, 1);
  // Adjust deck directly at computed height
  const viaductMesh = new THREE.Mesh(viaductGeo, metroMat);
  // Re-apply unscaled tube properly:
  viaductMesh.geometry.dispose();
  const realDeckPos: number[] = [];
  const realDeckIdx: number[] = [];
  const deckSamples = 120;
  for (let i = 0; i <= deckSamples; i++) {
    const t = i / deckSamples;
    const p = viaductCurve.getPointAt(t);
    const tan = viaductCurve.getTangentAt(t).normalize();
    const r = new THREE.Vector3().crossVectors(tan, up).normalize();
    realDeckPos.push(p.x - r.x * 4.4, p.y, p.z - r.z * 4.4, p.x + r.x * 4.4, p.y, p.z + r.z * 4.4);
    if (i < deckSamples) {
      const a = i * 2;
      realDeckIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const realDeckGeo = new THREE.BufferGeometry();
  realDeckGeo.setAttribute('position', new THREE.Float32BufferAttribute(realDeckPos, 3));
  realDeckGeo.setIndex(realDeckIdx);
  realDeckGeo.computeVertexNormals();
  const deckMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.78, side: THREE.DoubleSide });
  group.add(new THREE.Mesh(realDeckGeo, deckMat));
  disposables.push(metroMat, pillarGeo, capGeo, railGeo, viaductGeo, realDeckGeo, deckMat);

  // Animated Namma-style Purple/White Metro Train gliding on viaduct
  const metroTrain = new THREE.Group();
  const carGeo = new THREE.BoxGeometry(3.8, 3.3, 14);
  const carMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.32, metalness: 0.2 });
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0x7e22ce, roughness: 0.35 });
  const winMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfacc15,
    emissiveIntensity: isNight ? 1.2 : 0.15,
    roughness: 0.2,
  });
  for (let c = 0; c < 3; c++) {
    const car = new THREE.Group();
    const body = new THREE.Mesh(carGeo, carMat);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.92, 0.72, 13.8), stripeMat);
    stripe.position.y = -0.35;
    const wins = new THREE.Mesh(new THREE.BoxGeometry(3.9, 1.0, 12.2), winMat);
    wins.position.y = 0.55;
    car.add(body, stripe, wins);
    car.position.z = (c - 1) * 15.2;
    metroTrain.add(car);
  }
  metroTrain.userData.viaductCurve = viaductCurve;
  group.add(metroTrain);

  // Colorful Indian Shopfronts, Apartments & Signboards flanking the winding road
  const wallPalette = [0xfde68a, 0xfecaca, 0xbfdbfe, 0xfed7aa, 0xd9f99d, 0xf5d0fe, 0xfef3c7, 0xe2e8f0];
  const awningPalette = [0xdc2626, 0x16a34a, 0xea580c, 0x2563eb, 0x9333ea];
  const signTextures = SHOP_SIGNS.map((sg) => createShopSignTexture(sg.title, sg.sub, sg.bg, sg.fg));
  disposables.push(...signTextures);

  for (let sPos = 35; sPos < rawLength - 55; sPos += 38) {
    const sm = sampleTrack(samples, rawLength, sPos);
    for (const side of [-1, 1]) {
      // Skip where metro viaduct sits close
      if (sPos >= 220 && sPos <= 1540 && ((sPos < 900 && side === -1) || (sPos >= 900 && side === 1))) {
        continue;
      }
      // Also leave breathing space on tight curve insides so buildings never clip road
      if ((sm.curvature > 0.008 && side === 1) || (sm.curvature < -0.008 && side === -1)) {
        continue;
      }

      const w = 10 + Math.random() * 8;
      const h = 7 + Math.random() * 14;
      const d = 10 + Math.random() * 5;
      const distOut = HALF_ROAD + 4.5 + d / 2 + Math.random() * 3.5;

      const bGroup = new THREE.Group();
      bGroup.position.set(sm.x + sm.rx * (side * distOut), sm.y - 0.1, sm.z + sm.rz * (side * distOut));
      bGroup.rotation.y = sm.heading + (side === 1 ? -Math.PI / 2 : Math.PI / 2);

      const wallColor = wallPalette[Math.floor((sPos + (side > 0 ? 3 : 0)) % wallPalette.length)];
      const bodyGeo = new THREE.BoxGeometry(w, h, d);
      const bodyMat = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.85 });
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      body.position.y = h / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      bGroup.add(body);

      // Rooftop parapet trim
      const roof = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.5, 0.7, d + 0.5),
        new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9 }),
      );
      roof.position.y = h + 0.35;
      bGroup.add(roof);

      // Colorful shop awning facing the road
      const awningMat = new THREE.MeshStandardMaterial({
        color: awningPalette[Math.floor(sPos / 38 + (side > 0 ? 2 : 0)) % awningPalette.length],
        roughness: 0.65,
      });
      const awning = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, 0.25, 2.2), awningMat);
      awning.position.set(0, 3.6, d / 2 + 0.9);
      awning.rotation.x = 0.22;
      bGroup.add(awning);

      // Bright Indian Shop Signboard
      const sTex = signTextures[Math.floor(sPos / 38 + (side > 0 ? 4 : 0)) % signTextures.length];
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.84, 1.55, 0.22),
        new THREE.MeshStandardMaterial({
          map: sTex,
          emissive: isNight ? 0xffffff : 0x000000,
          emissiveMap: isNight ? sTex : null,
          emissiveIntensity: isNight ? 0.5 : 0,
          roughness: 0.45,
        }),
      );
      sign.position.set(0, 4.7, d / 2 + 0.14);
      bGroup.add(sign);

      // Glowing night windows
      const winColor = isNight ? 0xfef08a : 0x334155;
      const winGeo = new THREE.BoxGeometry(1.4, 1.2, 0.12);
      const winMat2 = new THREE.MeshStandardMaterial({
        color: winColor,
        emissive: isNight ? 0xf59e0b : 0x000000,
        emissiveIntensity: isNight ? 0.8 : 0,
        roughness: 0.3,
      });
      const rows = Math.floor((h - 6) / 3.2);
      for (let r = 0; r < rows; r++) {
        for (let c = -1; c <= 1; c++) {
          if (Math.random() < 0.2) continue;
          const wm = new THREE.Mesh(winGeo, winMat2);
          wm.position.set(c * (w * 0.27), 7.2 + r * 3.1, d / 2 + 0.08);
          bGroup.add(wm);
        }
      }

      group.add(bGroup);
    }
  }

  // Neem / Banyan Street Trees (Instanced trunks + leafy crowns!)
  const treePositions: THREE.Vector3[] = [];
  for (let sPos = 22; sPos < rawLength - 30; sPos += 28) {
    const sm = sampleTrack(samples, rawLength, sPos);
    const side = (Math.floor(sPos / 28) % 2 === 0 ? 1 : -1);
    const tx = sm.x + sm.rx * (side * (HALF_ROAD + 2.8));
    const tz = sm.z + sm.rz * (side * (HALF_ROAD + 2.8));
    treePositions.push(new THREE.Vector3(tx, sm.y, tz));
  }
  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 3.8, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.94 });
  const leafGeo = new THREE.IcosahedronGeometry(2.35, 1);
  const leafMat = new THREE.MeshStandardMaterial({ color: isNight ? 0x1e4620 : 0x3f7d20, roughness: 0.85 });

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
  const leafInst = new THREE.InstancedMesh(leafGeo, leafMat, treePositions.length);
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();

  treePositions.forEach((p, idx) => {
    const sc = 0.85 + Math.random() * 0.45;
    dummy.position.set(p.x, p.y + 1.9 * sc, p.z);
    dummy.scale.set(sc, sc, sc);
    dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(p.x, p.y + 4.4 * sc, p.z);
    dummy.scale.set(sc * 1.12, sc * 0.88, sc * 1.12);
    dummy.updateMatrix();
    leafInst.setMatrixAt(idx, dummy.matrix);

    cTmp.setHex(isNight ? 0x1b4332 : idx % 3 === 0 ? 0x4d7c0f : idx % 3 === 1 ? 0x15803d : 0x65a30d);
    leafInst.setColorAt(idx, cTmp);
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  leafInst.instanceMatrix.needsUpdate = true;
  if (leafInst.instanceColor) leafInst.instanceColor.needsUpdate = true;
  trunkInst.castShadow = true;
  leafInst.castShadow = true;
  trunkInst.computeBoundingSphere();
  leafInst.computeBoundingSphere();
  group.add(trunkInst, leafInst);
  disposables.push(trunkGeo, trunkMat, leafGeo, leafMat);

  // Streetlamps lining the winding road + amber curve chevron signs on sharp turns!
  const poleGeo = new THREE.CylinderGeometry(0.11, 0.16, 7.6, 6);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.65 });
  const armGeo = new THREE.BoxGeometry(2.2, 0.16, 0.16);
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: isNight ? 2.4 : 0.1,
    roughness: 0.25,
  });
  streetLampBulbs.push(bulbMat);
  const bulbGeo = new THREE.SphereGeometry(0.32, 8, 8);

  for (let sPos = 20; sPos < rawLength - 20; sPos += 56) {
    const sm = sampleTrack(samples, rawLength, sPos);
    const side = Math.floor(sPos / 56) % 2 === 0 ? -1 : 1;
    const lamp = new THREE.Group();
    lamp.position.set(sm.x + sm.rx * (side * (HALF_ROAD + 1.35)), sm.y, sm.z + sm.rz * (side * (HALF_ROAD + 1.35)));
    lamp.rotation.y = sm.heading + (side === 1 ? Math.PI : 0);

    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.y = 3.8;
    const arm = new THREE.Mesh(armGeo, poleMat);
    arm.position.set(1.0, 7.5, 0);
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(2.0, 7.35, 0);
    lamp.add(pole, arm, bulb);
    group.add(lamp);
  }
  disposables.push(poleGeo, poleMat, armGeo, bulbGeo, bulbMat);

  // Sharp-curve yellow/black warning signs on outer edge so players read turns cleanly
  const warnSignGeo = new THREE.BoxGeometry(1.7, 1.5, 0.15);
  const warnCanvas = document.createElement('canvas');
  warnCanvas.width = 128;
  warnCanvas.height = 128;
  const wCtx = warnCanvas.getContext('2d')!;
  wCtx.fillStyle = '#facc15';
  wCtx.fillRect(0, 0, 128, 128);
  wCtx.strokeStyle = '#18181b';
  wCtx.lineWidth = 18;
  wCtx.beginPath();
  wCtx.moveTo(32, 20);
  wCtx.lineTo(94, 64);
  wCtx.lineTo(32, 108);
  wCtx.stroke();
  const warnTex = new THREE.CanvasTexture(warnCanvas);
  warnTex.colorSpace = THREE.SRGBColorSpace;
  const warnMat = new THREE.MeshStandardMaterial({
    map: warnTex,
    emissive: 0xfacc15,
    emissiveIntensity: isNight ? 0.55 : 0.08,
    roughness: 0.45,
  });
  const warnPostGeo = new THREE.CylinderGeometry(0.08, 0.08, 2.1, 6);

  for (let i = 10; i < samples.length - 10; i += 8) {
    const sm = samples[i];
    if (Math.abs(sm.curvature) > 0.0052) {
      const outerSide = sm.curvature > 0 ? -1 : 1;
      const sg = new THREE.Group();
      sg.position.set(
        sm.x + sm.rx * (outerSide * (HALF_ROAD + 1.5)),
        sm.y,
        sm.z + sm.rz * (outerSide * (HALF_ROAD + 1.5)),
      );
      sg.rotation.y = sm.heading + Math.PI;
      const post = new THREE.Mesh(warnPostGeo, poleMat);
      post.position.y = 1.05;
      const plate = new THREE.Mesh(warnSignGeo, warnMat);
      plate.position.y = 2.0;
      if (sm.curvature < 0) plate.rotation.z = Math.PI;
      sg.add(post, plate);
      group.add(sg);
    }
  }
  disposables.push(warnSignGeo, warnTex, warnMat, warnPostGeo);

  // Far horizon low-poly Bengaluru skyline towers
  const towerGeo = new THREE.BoxGeometry(1, 1, 1);
  const towerMat = new THREE.MeshStandardMaterial({
    color: isNight ? 0x1e293b : 0x7c8a99,
    roughness: 0.9,
  });
  const towerInst = new THREE.InstancedMesh(towerGeo, towerMat, 36);
  for (let i = 0; i < 36; i++) {
    const angle = (i / 36) * Math.PI * 2;
    const dist = 480 + Math.random() * 260;
    const w = 24 + Math.random() * 34;
    const h = 40 + Math.random() * 95;
    const d = 24 + Math.random() * 30;
    dummy.position.set(110 + Math.cos(angle) * dist, h / 2 - 1, -900 + Math.sin(angle) * dist * 1.6);
    dummy.scale.set(w, h, d);
    dummy.rotation.set(0, Math.random() * 0.6, 0);
    dummy.updateMatrix();
    towerInst.setMatrixAt(i, dummy.matrix);
  }
  towerInst.instanceMatrix.needsUpdate = true;
  towerInst.computeBoundingSphere();
  group.add(towerInst);
  disposables.push(towerGeo, towerMat);

  return {
    group,
    samples,
    totalLength: rawLength,
    minimapPoints,
    minimapBounds: { minX, maxX, minZ, maxZ },
    boostPads,
    puddles,
    speedBreakers,
    metroTrain,
    metroProgressRef: { t: 0 },
    streetLampBulbs,
    skyColor: isNight ? 0x13172b : 0x87bce8,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

/** O(1) track spline sampler with linear interpolation */
export function sampleTrack(
  samples: TrackSample[],
  totalLength: number,
  sInput: number,
  out?: TrackSample,
): TrackSample {
  const clamped = Math.max(0, Math.min(totalLength - 0.001, sInput));
  const maxIdx = samples.length - 1;
  const f = (clamped / totalLength) * maxIdx;
  const i0 = Math.floor(f);
  const i1 = Math.min(maxIdx, i0 + 1);
  const a = f - i0;
  const p0 = samples[i0];
  const p1 = samples[i1];

  let dh = p1.heading - p0.heading;
  while (dh > Math.PI) dh -= Math.PI * 2;
  while (dh < -Math.PI) dh += Math.PI * 2;

  const target: TrackSample = out ?? {
    s: 0, x: 0, y: 0, z: 0, tx: 0, ty: 0, tz: -1, rx: 1, rz: 0, heading: 0, curvature: 0,
  };
  target.s = clamped;
  target.x = p0.x + (p1.x - p0.x) * a;
  target.y = p0.y + (p1.y - p0.y) * a;
  target.z = p0.z + (p1.z - p0.z) * a;
  target.tx = p0.tx + (p1.tx - p0.tx) * a;
  target.ty = p0.ty + (p1.ty - p0.ty) * a;
  target.tz = p0.tz + (p1.tz - p0.tz) * a;
  target.rx = p0.rx + (p1.rx - p0.rx) * a;
  target.rz = p0.rz + (p1.rz - p0.rz) * a;
  target.heading = p0.heading + dh * a;
  target.curvature = p0.curvature + (p1.curvature - p0.curvature) * a;
  return target;
}
