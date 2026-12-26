import * as THREE from 'three';
import { DeliveryBrand } from './types';

export interface ScooterRig {
  root: THREE.Group;
  bikeGroup: THREE.Group;
  riderGroup: THREE.Group;
  frontWheel: THREE.Mesh;
  rearWheel: THREE.Mesh;
  handleGroup: THREE.Group;
  parcelOnBack: THREE.Group;
  exhaustFlame: THREE.Mesh;
  beaconLight: THREE.Mesh;
}

/** Composite 12-part stylized delivery scooter + rider (grounded bottom-center pivot at Y=0) */
export function buildScooterRig(brand: DeliveryBrand, isNight: boolean): ScooterRig {
  const root = new THREE.Group();
  const bikeGroup = new THREE.Group();
  root.add(bikeGroup);

  const primaryMat = new THREE.MeshStandardMaterial({
    color: brand.hexPrimary,
    roughness: 0.32,
    metalness: 0.18,
  });
  const secondaryMat = new THREE.MeshStandardMaterial({
    color: brand.hexSecondary,
    roughness: 0.55,
    metalness: 0.08,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.25,
    metalness: 0.85,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.9,
    metalness: 0.0,
  });
  const seatMat = new THREE.MeshStandardMaterial({
    color: 0x27272a,
    roughness: 0.82,
  });

  // Ground contact shadow plane (soft grounding)
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 64;
  shadowCanvas.height = 64;
  const sCtx = shadowCanvas.getContext('2d')!;
  const grad = sCtx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(0,0,0,0.48)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 64, 64);
  const shadowTex = new THREE.CanvasTexture(shadowCanvas);
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.1, 3.3),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.03;
  root.add(shadowPlane);

  // Wheels (facing +Z forward inside local rig)
  const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.22, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.25, 10);
  hubGeo.rotateZ(Math.PI / 2);

  const rearWheel = new THREE.Mesh(wheelGeo, tireMat);
  rearWheel.position.set(0, 0.36, -0.74);
  rearWheel.add(new THREE.Mesh(hubGeo, metalMat));
  rearWheel.castShadow = true;

  const frontWheel = new THREE.Mesh(wheelGeo, tireMat);
  frontWheel.position.set(0, 0.36, 0.78);
  frontWheel.add(new THREE.Mesh(hubGeo, metalMat));
  frontWheel.castShadow = true;

  bikeGroup.add(rearWheel, frontWheel);

  // Rear body cowling & floorboard
  const rearBody = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.56, 1.18), primaryMat);
  rearBody.position.set(0, 0.72, -0.45);
  rearBody.castShadow = true;

  const floorboard = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.14, 0.78), secondaryMat);
  floorboard.position.set(0, 0.44, 0.18);

  // Seat
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.18, 0.92), seatMat);
  seat.position.set(0, 1.04, -0.34);

  // Front shield apron
  const apron = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.92, 0.34), primaryMat);
  apron.position.set(0, 0.88, 0.62);
  apron.rotation.x = -0.22;
  apron.castShadow = true;

  // Tail light & Rear Rack
  const tailLight = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.14, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.2 }),
  );
  tailLight.position.set(0, 0.84, -1.06);

  // Exhaust pipe + Chai Turbo flame cone
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.68, 8), metalMat);
  exhaust.rotation.x = Math.PI / 2;
  exhaust.position.set(0.38, 0.45, -0.82);

  const exhaustFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.18, 0.85, 8),
    new THREE.MeshBasicMaterial({ color: 0xfde047 }),
  );
  exhaustFlame.rotation.x = -Math.PI / 2;
  exhaustFlame.position.set(0.38, 0.45, -1.55);
  exhaustFlame.visible = false;

  // Steering Handlebar Group
  const handleGroup = new THREE.Group();
  handleGroup.position.set(0, 1.28, 0.56);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.52, 8), metalMat);
  stem.position.y = -0.18;
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.92, 8), seatMat);
  bar.rotation.z = Math.PI / 2;
  bar.position.y = 0.06;
  const headlightPod = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.22), primaryMat);
  headlightPod.position.set(0, 0.06, 0.12);
  const lens = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.15, 0.05),
    new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      emissive: 0xfde047,
      emissiveIntensity: isNight ? 2.5 : 0.4,
    }),
  );
  lens.position.set(0, 0.06, 0.24);
  handleGroup.add(stem, bar, headlightPod, lens);

  // Subtle headlight beam on night track
  if (isNight) {
    const beam = new THREE.Mesh(
      new THREE.ConeGeometry(2.1, 7.5, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.1,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    beam.rotation.x = -Math.PI / 2;
    beam.position.set(0, 0.02, 3.85);
    handleGroup.add(beam);
  }

  bikeGroup.add(rearBody, floorboard, seat, apron, tailLight, exhaust, exhaustFlame, handleGroup);

  // Rider Group (separate group so rider can fly & tumble off independently on crashes!)
  const riderGroup = new THREE.Group();
  riderGroup.position.set(0, 0, 0);
  root.add(riderGroup);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc28a63, roughness: 0.78 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });

  // Torso (brand colored delivery jacket)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.72, 0.36), primaryMat);
  torso.position.set(0, 1.48, -0.14);
  torso.rotation.x = 0.22;
  torso.castShadow = true;

  // Delivery Insulated Backpack Box
  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.76, 0.62), primaryMat);
  bag.position.set(0, 1.56, -0.66);
  bag.castShadow = true;
  const bagStripe = new THREE.Mesh(new THREE.BoxGeometry(0.79, 0.16, 0.64), secondaryMat);
  bagStripe.position.set(0, 1.56, -0.66);

  // Helmet + dark visor
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 12), primaryMat);
  head.position.set(0, 2.04, -0.02);
  head.castShadow = true;
  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.15, 0.18),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.12, metalness: 0.8 }),
  );
  visor.position.set(0, 2.05, 0.2);

  // Arms reaching forward to handlebars
  const armGeo = new THREE.BoxGeometry(0.16, 0.16, 0.66);
  const leftArm = new THREE.Mesh(armGeo, secondaryMat);
  leftArm.position.set(-0.34, 1.52, 0.2);
  leftArm.rotation.x = 0.36;
  const rightArm = new THREE.Mesh(armGeo, secondaryMat);
  rightArm.position.set(0.34, 1.52, 0.2);
  rightArm.rotation.x = 0.36;

  // Hands
  const handGeo = new THREE.SphereGeometry(0.08, 8, 8);
  const lHand = new THREE.Mesh(handGeo, skinMat);
  lHand.position.set(-0.36, 1.38, 0.5);
  const rHand = new THREE.Mesh(handGeo, skinMat);
  rHand.position.set(0.36, 1.38, 0.5);

  // Legs
  const legGeo = new THREE.BoxGeometry(0.2, 0.58, 0.24);
  const lLeg = new THREE.Mesh(legGeo, pantsMat);
  lLeg.position.set(-0.26, 0.78, 0.08);
  lLeg.rotation.x = -0.35;
  const rLeg = new THREE.Mesh(legGeo, pantsMat);
  rLeg.position.set(0.26, 0.78, 0.08);
  rLeg.rotation.x = -0.35;

  // Golden VIP Parcel strapped on top when carrying it!
  const parcelOnBack = new THREE.Group();
  const parcelBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.66, 0.54, 0.66),
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.45,
      roughness: 0.38,
    }),
  );
  const ribbon1 = new THREE.Mesh(
    new THREE.BoxGeometry(0.69, 0.56, 0.14),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 }),
  );
  const ribbon2 = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.56, 0.69),
    new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 }),
  );
  parcelOnBack.add(parcelBox, ribbon1, ribbon2);
  parcelOnBack.position.set(0, 2.32, -0.66);
  parcelOnBack.visible = false;

  // Glowing beacon floating above parcel carrier
  const beaconLight = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.38, 0),
    new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xfacc15,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    }),
  );
  beaconLight.position.set(0, 3.25, -0.2);
  beaconLight.visible = false;

  riderGroup.add(torso, bag, bagStripe, head, visor, leftArm, rightArm, lHand, rHand, lLeg, rLeg, parcelOnBack, beaconLight);

  return {
    root,
    bikeGroup,
    riderGroup,
    frontWheel,
    rearWheel,
    handleGroup,
    parcelOnBack,
    exhaustFlame,
    beaconLight,
  };
}

/** Iconic yellow-and-green Indian Auto-Rickshaw */
export function buildAutoRickshaw(): THREE.Group {
  const g = new THREE.Group();
  const greenMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.42, metalness: 0.2 });
  const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4, metalness: 0.15 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x93c5fd, roughness: 0.12, metalness: 0.5 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.9 });

  // Lower green chassis
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.85, 3.0), greenMat);
  base.position.set(0, 0.72, 0);
  base.castShadow = true;

  // Upper yellow cabin
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.95, 2.3), yellowMat);
  cabin.position.set(0, 1.52, -0.18);
  cabin.castShadow = true;

  // Curved black canvas roof
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.24, 2.6), roofMat);
  roof.position.set(0, 2.08, -0.12);

  // Windshield
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.65, 0.08), glassMat);
  windshield.position.set(0, 1.55, 1.0);
  windshield.rotation.x = -0.18;

  // 3 wheels
  const wGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12);
  wGeo.rotateZ(Math.PI / 2);
  const fw = new THREE.Mesh(wGeo, wheelMat);
  fw.position.set(0, 0.32, 1.25);
  const blw = new THREE.Mesh(wGeo, wheelMat);
  blw.position.set(-0.92, 0.32, -0.95);
  const brw = new THREE.Mesh(wGeo, wheelMat);
  brw.position.set(0.92, 0.32, -0.95);

  // Rear red bumper / lights
  const tl = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.18, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.7 }),
  );
  const tlL = tl.clone();
  tlL.position.set(-0.65, 0.78, -1.52);
  const tlR = tl.clone();
  tlR.position.set(0.65, 0.78, -1.52);

  g.add(base, cabin, roof, windshield, fw, blw, brw, tlL, tlR);
  return g;
}

/** Blue & Cream Indian City Bus (BMTC-inspired) */
export function buildCityBus(): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.45, metalness: 0.15 });
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.5 });
  const winMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.18, metalness: 0.7 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.92 });

  const lower = new THREE.Mesh(new THREE.BoxGeometry(3.1, 1.55, 8.6), bodyMat);
  lower.position.y = 1.25;
  lower.castShadow = true;

  const upper = new THREE.Mesh(new THREE.BoxGeometry(3.04, 1.4, 8.5), creamMat);
  upper.position.y = 2.68;
  upper.castShadow = true;

  const winBand = new THREE.Mesh(new THREE.BoxGeometry(3.14, 0.92, 7.6), winMat);
  winBand.position.y = 2.55;

  const roof = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.25, 8.3), bodyMat);
  roof.position.y = 3.45;

  const wGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.34, 14);
  wGeo.rotateZ(Math.PI / 2);
  [[-1.5, 2.7], [1.5, 2.7], [-1.5, -2.5], [1.5, -2.5]].forEach(([x, z]) => {
    const w = new THREE.Mesh(wGeo, tireMat);
    w.position.set(x, 0.55, z);
    g.add(w);
  });

  // Rear brake lights
  const tlMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.9 });
  const tl1 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.28, 0.1), tlMat);
  tl1.position.set(-1.05, 1.05, -4.32);
  const tl2 = tl1.clone();
  tl2.position.x = 1.05;

  g.add(lower, upper, winBand, roof, tl1, tl2);
  return g;
}

/** Iconic stray Indian street cow */
export function buildStreetCow(): THREE.Group {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf5f5f4, roughness: 0.88 });
  const spotMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });
  const hornMat = new THREE.MeshStandardMaterial({ color: 0x44403c, roughness: 0.5 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.98, 2.15), whiteMat);
  body.position.set(0, 1.25, 0);
  body.castShadow = true;

  const spot = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.58, 0.72), spotMat);
  spot.position.set(0, 1.4, -0.2);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.58, 0.74), whiteMat);
  head.position.set(0, 1.55, 1.28);
  head.castShadow = true;

  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.25), spotMat);
  snout.position.set(0, 1.4, 1.66);

  const hGeo = new THREE.ConeGeometry(0.08, 0.42, 6);
  const hl = new THREE.Mesh(hGeo, hornMat);
  hl.position.set(-0.28, 1.98, 1.2);
  hl.rotation.z = 0.4;
  const hr = new THREE.Mesh(hGeo, hornMat);
  hr.position.set(0.28, 1.98, 1.2);
  hr.rotation.z = -0.4;

  const legGeo = new THREE.BoxGeometry(0.24, 0.85, 0.24);
  [[-0.38, 0.75], [0.38, 0.75], [-0.38, -0.75], [0.38, -0.75]].forEach(([x, z]) => {
    const leg = new THREE.Mesh(legGeo, whiteMat);
    leg.position.set(x, 0.42, z);
    g.add(leg);
  });

  g.add(body, spot, head, snout, hl, hr);
  return g;
}

/** Striped orange-and-white roadwork barricade */
export function buildBarricade(): THREE.Group {
  const g = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 });
  const orangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });

  const board = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.82, 0.22), orangeMat);
  board.position.y = 1.05;
  board.castShadow = true;

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.64, 0.26, 0.24), whiteMat);
  stripe.position.y = 1.05;

  const lLeg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.35, 0.7), metalMat);
  lLeg.position.set(-1.4, 0.67, 0);
  const rLeg = lLeg.clone();
  rLeg.position.x = 1.4;

  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.78, 8), orangeMat);
  cone.position.set(2.25, 0.39, 0.15);

  g.add(board, stripe, lLeg, rLeg, cone);
  return g;
}

/** Floating golden VIP parcel at race start or dropped mid-race */
export function buildWorldParcel(): THREE.Group {
  const g = new THREE.Group();
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.95, 1.15),
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.65,
      roughness: 0.28,
      metalness: 0.2,
    }),
  );
  const r1 = new THREE.Mesh(
    new THREE.BoxGeometry(1.2, 0.98, 0.22),
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35 }),
  );
  const r2 = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.98, 1.2),
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35 }),
  );
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.15, 0.08, 8, 24),
    new THREE.MeshBasicMaterial({ color: 0xfde047 }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -0.3;

  g.add(box, r1, r2, ring);
  return g;
}
