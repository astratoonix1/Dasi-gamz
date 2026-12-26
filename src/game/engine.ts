import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { kaleshAudio } from './audio';
import { pickDialogue, pickFinishDialogue } from './dialogues';
import {
  buildAutoRickshaw,
  buildBarricade,
  buildCityBus,
  buildScooterRig,
  buildStreetCow,
  buildWorldParcel,
  ScooterRig,
} from './models';
import { buildWindingTrack, BuiltTrack, HALF_ROAD, ROAD_WIDTH, sampleTrack, TrackSample } from './track';
import { AudioCategory, dialogueCategoryToAudioCategory, getCategorySpec } from './audioSlots';
import { ControlSettings, cloneDefaults } from './controls';
import {
  ActiveDialogue,
  BrandId,
  CrashKind,
  DELIVERY_BRANDS,
  DeliveryBrand,
  DialogueCategory,
  GamePhase,
  HudSnapshot,
  RacerResult,
  TimeOfDay,
} from './types';

interface RacerState {
  id: string;
  brand: DeliveryBrand;
  isPlayer: boolean;
  rig: ScooterRig;
  s: number;
  lateral: number; // -HALF_ROAD .. +HALF_ROAD
  lateralVel: number;
  speed: number;
  steer: number;
  lean: number;
  leanDanger: number; // 0..1 sharp turn wipeout meter
  hopY: number;
  hopVelY: number;
  nitro: number; // 0..100
  boosting: boolean;
  boostTimer: number;
  hornCooldown: number;
  crashKind: CrashKind;
  crashTimer: number;
  invulnTimer: number;
  // Separate ragdoll-like airborne launch physics for rider when crashing
  riderOffset: THREE.Vector3;
  riderVel: THREE.Vector3;
  riderSpin: THREE.Vector3;
  bikeTilt: number;
  bikeYawSpin: number;
  hasParcel: boolean;
  finished: boolean;
  finishTime: number;
  crashes: number;
  steals: number;
  aiTargetLane: number;
  aiLaneTimer: number;
  aiSkill: number;
  sample: TrackSample;
}

type TrafficKind = 'auto' | 'bus' | 'cow' | 'barricade';

interface TrafficEntity {
  kind: TrafficKind;
  mesh: THREE.Group;
  s: number;
  lateral: number;
  speed: number;
  laneDir: number;
  halfW: number;
  halfL: number;
  movePhase: number;
  sample: TrackSample;
}

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  spin: THREE.Vector3;
  life: number;
  maxLife: number;
  gravity: number;
}

interface WorldParcelState {
  active: boolean;
  s: number;
  lateral: number;
  y: number;
  vy: number;
  mesh: THREE.Group;
  sample: TrackSample;
}

const _camPosTarget = new THREE.Vector3();
const _camLookTarget = new THREE.Vector3();
const _camPosCurr = new THREE.Vector3();
const _camLookCurr = new THREE.Vector3();

const BEST_TIME_KEY = 'delivery_kalesh_best_time_v1';

function detectSoftwareGl(): boolean {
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

export class DeliveryKaleshEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private onTrackReady: (track: {
    minimapPoints: Array<{ x: number; z: number }>;
    minimapBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
    totalLength: number;
  }) => void;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fillLight: THREE.DirectionalLight;

  private track: BuiltTrack | null = null;
  private racers: RacerState[] = [];
  private traffic: TrafficEntity[] = [];
  private particles: Particle[] = [];
  private particlePoolGroup = new THREE.Group();
  private worldParcel: WorldParcelState | null = null;

  private phase: GamePhase = 'TITLE';
  private selectedBrandId: BrandId = 'blinkshit';
  private timeOfDay: TimeOfDay = 'day';
  private countdownTimer = 0;
  private lastCountdownInt = 4;
  private elapsedSec = 0;
  private hitstopTimer = 0;
  private shakeIntensity = 0;
  private impactFlashKey = 0;
  private titleOrbitAngle = 0;

  private dialogueSeq = 0;
  private activeDialogue: ActiveDialogue | null = null;
  private activeDialogueTimer = 0;
  private lastStealCooldown = 0;

  private bestTimeSec: number | null = null;

  // Customizable Controls & Inputs
  private controls: ControlSettings = cloneDefaults();
  private inputBlocked = false;
  private keys = new Set<string>();
  private touchState = { left: false, right: false, throttle: false, brake: false, boost: false };
  private hornJustPressed = false;
  private boostJustPressed = false;

  // Loop
  private frameId = 0;
  private lastFrameMs = 0;
  private hudEmitAcc = 0;
  private disposed = false;

  constructor(
    container: HTMLElement,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    onTrackReady: (track: {
      minimapPoints: Array<{ x: number; z: number }>;
      minimapBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
      totalLength: number;
    }) => void,
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onTrackReady = onTrackReady;

    try {
      const saved = localStorage.getItem(BEST_TIME_KEY);
      if (saved) this.bestTimeSec = parseFloat(saved);
    } catch {
      // noop
    }

    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.2, 1200);

    // Three-point warm/cool outdoor rig
    this.hemiLight = new THREE.HemisphereLight(0xb9dcf8, 0x6b5c43, 0.85);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff1d6, 2.1);
    this.keyLight.position.set(45, 78, 35);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.width = 1024;
    this.keyLight.shadow.mapSize.height = 1024;
    this.keyLight.shadow.camera.near = 10;
    this.keyLight.shadow.camera.far = 220;
    this.keyLight.shadow.camera.left = -60;
    this.keyLight.shadow.camera.right = 60;
    this.keyLight.shadow.camera.top = 60;
    this.keyLight.shadow.camera.bottom = -60;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.03;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    this.fillLight = new THREE.DirectionalLight(0x93c5fd, 0.55);
    this.fillLight.position.set(-40, 28, -50);
    this.scene.add(this.fillLight);

    this.scene.add(this.particlePoolGroup);

    this.rebuildWorld();
    this.bindEvents();

    if (!this.isSoftwareGl) {
      try {
        this.renderer.compile(this.scene, this.camera);
      } catch {
        // noop
      }
    }

    this.lastFrameMs = performance.now();
    this.emitHud();
    this.tick();
  }

  public setBrand(brandId: BrandId) {
    this.selectedBrandId = brandId;
    if (this.phase === 'TITLE') {
      this.spawnEntities();
    }
  }

  public setControlSettings(settings: ControlSettings) {
    this.controls = settings;
    kaleshAudio.setVoiceMode(settings.voiceMode);
    this.emitHud();
  }

  public setInputBlocked(blocked: boolean) {
    this.inputBlocked = blocked;
    if (blocked) {
      this.keys.clear();
      this.touchState = { left: false, right: false, throttle: false, brake: false, boost: false };
    }
  }

  private isActionHeld(action: keyof ControlSettings['keybinds']): boolean {
    const binds = this.controls.keybinds[action] ?? [];
    for (const code of binds) {
      if (this.keys.has(code)) return true;
    }
    return false;
  }

  private isActionCode(action: keyof ControlSettings['keybinds'], code: string): boolean {
    return (this.controls.keybinds[action] ?? []).includes(code);
  }

  public setTimeOfDay(tod: TimeOfDay) {
    if (this.timeOfDay === tod) return;
    this.timeOfDay = tod;
    this.rebuildWorld();
  }

  public startRace() {
    kaleshAudio.unlock();
    kaleshAudio.startMusic();
    kaleshAudio.setMusicIntensity(true);

    this.spawnEntities();
    this.phase = 'COUNTDOWN';
    this.countdownTimer = 2.6;
    this.lastCountdownInt = 4;
    this.elapsedSec = 0;
    this.hitstopTimer = 0;
    this.shakeIntensity = 0;
    this.activeDialogue = null;
    this.activeDialogueTimer = 0;
    this.lastStealCooldown = 0;

    this.triggerDialogue('start', 'RACE CONTROL', '#facc15', 'START');
    this.emitHud();
  }

  public togglePause() {
    if (this.phase === 'PLAYING') {
      this.phase = 'PAUSED';
      kaleshAudio.updateEngine(0, false, false, 0);
      kaleshAudio.setMusicIntensity(false);
      this.emitHud();
    } else if (this.phase === 'PAUSED') {
      this.phase = 'PLAYING';
      kaleshAudio.setMusicIntensity(true);
      this.lastFrameMs = performance.now();
      this.emitHud();
    }
  }

  public goToTitle() {
    this.phase = 'TITLE';
    kaleshAudio.updateEngine(0, false, false, 0);
    kaleshAudio.setMusicIntensity(false);
    this.spawnEntities();
    this.activeDialogue = null;
    this.emitHud();
  }

  public setTouchInput(control: 'left' | 'right' | 'throttle' | 'brake' | 'boost', pressed: boolean) {
    this.touchState[control] = pressed;
    if (control === 'boost' && pressed) this.boostJustPressed = true;
  }

  public triggerHornButton() {
    this.hornJustPressed = true;
  }

  private applyLighting() {
    const isNight = this.timeOfDay === 'night';
    const sky = isNight ? 0x13172b : 0x87bce8;
    this.scene.background = new THREE.Color(sky);
    this.scene.fog = new THREE.FogExp2(sky, isNight ? 0.0042 : 0.0026);

    if (isNight) {
      this.hemiLight.color.setHex(0x6366f1);
      this.hemiLight.groundColor.setHex(0x1e293b);
      this.hemiLight.intensity = 0.65;
      this.keyLight.color.setHex(0xc7d2fe);
      this.keyLight.intensity = 0.85;
      this.fillLight.color.setHex(0xf59e0b);
      this.fillLight.intensity = 0.45;
      this.renderer.toneMappingExposure = 1.18;
    } else {
      this.hemiLight.color.setHex(0xcfe8ff);
      this.hemiLight.groundColor.setHex(0x8a7554);
      this.hemiLight.intensity = 0.9;
      this.keyLight.color.setHex(0xfff1d6);
      this.keyLight.intensity = 2.05;
      this.fillLight.color.setHex(0x93c5fd);
      this.fillLight.intensity = 0.55;
      this.renderer.toneMappingExposure = 1.08;
    }
  }

  private rebuildWorld() {
    if (this.track) {
      this.scene.remove(this.track.group);
      this.track.dispose();
    }
    this.applyLighting();
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.track = buildWindingTrack(this.timeOfDay, maxAniso);
    this.scene.add(this.track.group);

    this.onTrackReady({
      minimapPoints: this.track.minimapPoints,
      minimapBounds: this.track.minimapBounds,
      totalLength: this.track.totalLength,
    });

    this.spawnEntities();
  }

  private clearDynamicEntities() {
    this.racers.forEach((r) => this.scene.remove(r.rig.root));
    this.racers = [];
    this.traffic.forEach((t) => this.scene.remove(t.mesh));
    this.traffic = [];
    if (this.worldParcel) {
      this.scene.remove(this.worldParcel.mesh);
      this.worldParcel = null;
    }
    this.particles.forEach((p) => this.particlePoolGroup.remove(p.mesh));
    this.particles = [];
  }

  private spawnEntities() {
    if (!this.track) return;
    this.clearDynamicEntities();

    const isNight = this.timeOfDay === 'night';
    const playerBrand = DELIVERY_BRANDS.find((b) => b.id === this.selectedBrandId) ?? DELIVERY_BRANDS[0];
    const rivalBrands = DELIVERY_BRANDS.filter((b) => b.id !== playerBrand.id);
    const lineup: DeliveryBrand[] = [playerBrand, ...rivalBrands];

    const startOffsets = [0, -4.6, 4.6, -2.5, 2.5];
    const startS = [24, 29, 28, 34, 33];

    lineup.forEach((brand, idx) => {
      const isPlayer = idx === 0;
      const rig = buildScooterRig(brand, isNight);
      this.scene.add(rig.root);

      const s = startS[idx];
      const sample = sampleTrack(this.track!.samples, this.track!.totalLength, s);

      const racer: RacerState = {
        id: isPlayer ? 'player' : `bot_${brand.id}`,
        brand,
        isPlayer,
        rig,
        s,
        lateral: startOffsets[idx],
        lateralVel: 0,
        speed: 0,
        steer: 0,
        lean: 0,
        leanDanger: 0,
        hopY: 0,
        hopVelY: 0,
        nitro: 55,
        boosting: false,
        boostTimer: 0,
        hornCooldown: 0,
        crashKind: 'none',
        crashTimer: 0,
        invulnTimer: 0,
        riderOffset: new THREE.Vector3(),
        riderVel: new THREE.Vector3(),
        riderSpin: new THREE.Vector3(),
        bikeTilt: 0,
        bikeYawSpin: 0,
        hasParcel: false,
        finished: false,
        finishTime: 0,
        crashes: 0,
        steals: 0,
        aiTargetLane: startOffsets[idx],
        aiLaneTimer: 1 + Math.random() * 2,
        aiSkill: 0.86 + idx * 0.04 + Math.random() * 0.06,
        sample,
      };
      this.syncRacerVisual(racer);
      this.racers.push(racer);
    });

    // Spawn golden VIP Parcel straight ahead!
    const parcelMesh = buildWorldParcel();
    this.scene.add(parcelMesh);
    const parcelS = 72;
    this.worldParcel = {
      active: true,
      s: parcelS,
      lateral: 0,
      y: 1.35,
      vy: 0,
      mesh: parcelMesh,
      sample: sampleTrack(this.track.samples, this.track.totalLength, parcelS),
    };
    parcelMesh.position.set(this.worldParcel.sample.x, this.worldParcel.sample.y + 1.35, this.worldParcel.sample.z);

    // Spawn chaotic Indian street traffic along the winding track
    const trafficDefs: Array<{ kind: TrafficKind; s: number; lat: number; speed: number }> = [
      // Autos
      { kind: 'auto', s: 145, lat: -3.5, speed: 17 },
      { kind: 'auto', s: 255, lat: 4.0, speed: 19 },
      { kind: 'auto', s: 365, lat: -2.0, speed: 16 },
      { kind: 'auto', s: 495, lat: 4.2, speed: 18 },
      { kind: 'auto', s: 630, lat: -4.2, speed: 20 },
      { kind: 'auto', s: 775, lat: 3.5, speed: 17 },
      { kind: 'auto', s: 915, lat: -3.0, speed: 18 },
      { kind: 'auto', s: 1080, lat: 3.8, speed: 16 },
      { kind: 'auto', s: 1245, lat: -4.0, speed: 19 },
      { kind: 'auto', s: 1385, lat: 2.8, speed: 18 },
      { kind: 'auto', s: 1555, lat: -3.2, speed: 17 },
      { kind: 'auto', s: 1685, lat: 3.6, speed: 16 },
      // City Buses (big dramatic obstacles)
      { kind: 'bus', s: 320, lat: -4.4, speed: 15 },
      { kind: 'bus', s: 690, lat: 4.5, speed: 16 },
      { kind: 'bus', s: 1020, lat: -4.3, speed: 14 },
      { kind: 'bus', s: 1345, lat: 4.4, speed: 15 },
      { kind: 'bus', s: 1615, lat: -4.2, speed: 14 },
      // Stray Cows wandering slowly
      { kind: 'cow', s: 200, lat: -2.2, speed: 2.2 },
      { kind: 'cow', s: 565, lat: 2.4, speed: 2.0 },
      { kind: 'cow', s: 865, lat: -1.6, speed: 2.1 },
      { kind: 'cow', s: 1165, lat: 2.6, speed: 1.9 },
      { kind: 'cow', s: 1465, lat: -2.5, speed: 2.0 },
      // Roadwork Barricades
      { kind: 'barricade', s: 415, lat: 4.6, speed: 0 },
      { kind: 'barricade', s: 745, lat: -4.6, speed: 0 },
      { kind: 'barricade', s: 960, lat: 4.4, speed: 0 },
      { kind: 'barricade', s: 1290, lat: -4.5, speed: 0 },
      { kind: 'barricade', s: 1515, lat: 4.5, speed: 0 },
    ];

    for (const td of trafficDefs) {
      let mesh: THREE.Group;
      let halfW = 1.1;
      let halfL = 1.6;
      if (td.kind === 'auto') {
        mesh = buildAutoRickshaw();
        halfW = 1.05;
        halfL = 1.6;
      } else if (td.kind === 'bus') {
        mesh = buildCityBus();
        halfW = 1.65;
        halfL = 4.3;
      } else if (td.kind === 'cow') {
        mesh = buildStreetCow();
        halfW = 0.85;
        halfL = 1.25;
      } else {
        mesh = buildBarricade();
        halfW = 2.0;
        halfL = 0.7;
      }
      this.scene.add(mesh);
      const sm = sampleTrack(this.track.samples, this.track.totalLength, td.s);
      const entity: TrafficEntity = {
        kind: td.kind,
        mesh,
        s: td.s,
        lateral: td.lat,
        speed: td.speed,
        laneDir: td.lat > 0 ? -1 : 1,
        halfW,
        halfL,
        movePhase: Math.random() * Math.PI * 2,
        sample: sm,
      };
      this.syncTrafficVisual(entity);
      this.traffic.push(entity);
    }

    // Snap camera immediately behind player
    const p = this.racers[0];
    if (p) {
      _camPosCurr.set(p.sample.x - p.sample.tx * 9, p.sample.y + 5.2, p.sample.z - p.sample.tz * 9);
      _camLookCurr.set(p.sample.x + p.sample.tx * 12, p.sample.y + 1.6, p.sample.z + p.sample.tz * 12);
      this.camera.position.copy(_camPosCurr);
      this.camera.lookAt(_camLookCurr);
    }
  }

  private triggerDialogue(
    category: DialogueCategory,
    speakerName: string,
    color: string,
    eventTag: string,
    customEntry?: ReturnType<typeof pickDialogue>,
    exactAudioCategory?: AudioCategory,
  ) {
    const entry = customEntry ?? pickDialogue(category);
    const audioCat = exactAudioCategory ?? dialogueCategoryToAudioCategory(category);
    this.dialogueSeq++;
    this.activeDialogue = {
      key: this.dialogueSeq,
      entry,
      speakerName,
      color,
      eventTag,
    };
    this.activeDialogueTimer = 2.75;
    kaleshAudio.playEventAudio(audioCat, entry);
    this.emitHud();
  }

  private spawnBurst(x: number, y: number, z: number, colorHex: number, count: number, launchForce: number) {
    const geo = new THREE.BoxGeometry(0.24, 0.14, 0.34);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: i % 3 === 0 ? 0xfacc15 : i % 3 === 1 ? 0xef4444 : colorHex,
        emissive: i % 2 === 0 ? 0xf59e0b : 0x000000,
        emissiveIntensity: 0.6,
        roughness: 0.5,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y + 0.5, z);
      this.particlePoolGroup.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * launchForce,
          (0.5 + Math.random() * 1.1) * launchForce,
          (Math.random() - 0.5) * launchForce,
        ),
        spin: new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
        ),
        life: 0,
        maxLife: 0.8 + Math.random() * 0.55,
        gravity: 24,
      });
    }
  }

  private crashRacer(
    r: RacerState,
    kind: CrashKind,
    lateralPush = 0,
    hitAudioCategory?: AudioCategory,
  ) {
    if (r.crashKind !== 'none' || r.invulnTimer > 0 || r.finished) return;

    r.crashKind = kind;
    r.crashes++;
    r.leanDanger = 0;
    r.boosting = false;
    r.boostTimer = 0;

    if (kind === 'crash_launch') {
      // "Thok jaega to ud ke gir jaega" — big sky-high tumbling launch!
      r.crashTimer = 1.95;
      r.riderVel.set(lateralPush * 0.6 + (Math.random() - 0.5) * 8, 17.5 + Math.random() * 4.5, -r.speed * 0.25);
      r.riderSpin.set(11 + Math.random() * 4, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 12);
      r.speed = Math.max(4, r.speed * 0.14);
      r.bikeTilt = (Math.random() > 0.5 ? 1 : -1) * 1.35;
      r.bikeYawSpin = (Math.random() > 0.5 ? 1 : -1) * 6.5;

      this.spawnBurst(r.rig.root.position.x, r.rig.root.position.y + 0.8, r.rig.root.position.z, r.brand.hexPrimary, 16, 14);

      if (r.isPlayer) {
        this.hitstopTimer = 0.065;
        this.shakeIntensity = 0.95;
        this.impactFlashKey++;
        kaleshAudio.playCrash('crash_launch');
        const audioCat = hitAudioCategory ?? 'auto_hit';
        const spec = getCategorySpec(audioCat);
        this.triggerDialogue('crash_launch', this.controls.playerName, spec.badgeColor, spec.eventTag, undefined, audioCat);
      }
    } else if (kind === 'turn_fall') {
      // "Mud ke girega" — skid wipeout off the side of a sharp curve!
      r.crashTimer = 1.55;
      const side = Math.sign(lateralPush || r.lean || 1);
      r.riderVel.set(side * 9.5, 6.8, -r.speed * 0.12);
      r.riderSpin.set(5, side * 9, side * 8);
      r.speed = Math.max(7, r.speed * 0.28);
      r.bikeTilt = side * 1.25;
      r.bikeYawSpin = side * 5.2;

      this.spawnBurst(r.rig.root.position.x, r.rig.root.position.y + 0.25, r.rig.root.position.z, 0xfacc15, 10, 9);

      if (r.isPlayer) {
        this.hitstopTimer = 0.04;
        this.shakeIntensity = 0.6;
        this.impactFlashKey++;
        kaleshAudio.playCrash('turn_fall');
        this.triggerDialogue('turn_fall', this.controls.playerName, r.brand.primary, 'MUD KE GIRA');
      }
    } else {
      // Normal slip / fall
      r.crashTimer = 1.35;
      const side = Math.random() > 0.5 ? 1 : -1;
      r.riderVel.set(side * 4.5, 6.2, -2);
      r.riderSpin.set(6, side * 5, side * 6);
      r.speed = Math.max(8, r.speed * 0.36);
      r.bikeTilt = side * 1.15;
      r.bikeYawSpin = side * 2.5;

      this.spawnBurst(r.rig.root.position.x, r.rig.root.position.y + 0.3, r.rig.root.position.z, 0xfde047, 7, 7);

      if (r.isPlayer) {
        this.hitstopTimer = 0.03;
        this.shakeIntensity = 0.42;
        kaleshAudio.playCrash('fall');
        this.triggerDialogue('fall', this.controls.playerName, r.brand.primary, 'GIR GAYA');
      }
    }

    // Drop the parcel onto the road ahead so others can scramble for it!
    if (r.hasParcel && this.worldParcel) {
      r.hasParcel = false;
      this.worldParcel.active = true;
      this.worldParcel.s = Math.min(this.track!.totalLength - 45, r.s + 14);
      this.worldParcel.lateral = THREE.MathUtils.clamp(r.lateral + (Math.random() - 0.5) * 3.5, -HALF_ROAD + 2.2, HALF_ROAD - 2.2);
      this.worldParcel.y = 3.2;
      this.worldParcel.vy = 6.5;
      this.worldParcel.mesh.visible = true;
      sampleTrack(this.track!.samples, this.track!.totalLength, this.worldParcel.s, this.worldParcel.sample);
    }
  }

  private updateSimulation(dt: number) {
    if (!this.track) return;

    // Animated Metro Train overhead
    this.track.metroProgressRef.t = (this.track.metroProgressRef.t + dt * 0.048) % 1;
    const vCurve = this.track.metroTrain.userData.viaductCurve as THREE.CatmullRomCurve3 | undefined;
    if (vCurve) {
      const mp = vCurve.getPointAt(this.track.metroProgressRef.t);
      const mt = vCurve.getTangentAt(this.track.metroProgressRef.t);
      this.track.metroTrain.position.set(mp.x, mp.y + 1.85, mp.z);
      this.track.metroTrain.rotation.y = Math.atan2(mt.x, mt.z);
    }

    // Dialogue fade timer
    if (this.activeDialogueTimer > 0) {
      this.activeDialogueTimer -= dt;
      if (this.activeDialogueTimer <= 0) {
        this.activeDialogue = null;
      }
    }
    if (this.lastStealCooldown > 0) this.lastStealCooldown -= dt;

    // Update burst particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particlePoolGroup.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += p.spin.x * dt;
      p.mesh.rotation.y += p.spin.y * dt;
      p.mesh.rotation.z += p.spin.z * dt;
      const sc = Math.max(0.01, 1 - p.life / p.maxLife);
      p.mesh.scale.setScalar(sc);
    }

    if (this.phase === 'TITLE') {
      this.titleOrbitAngle += dt * 0.28;
      // Gently bob idle riders
      this.racers.forEach((r, idx) => {
        r.rig.beaconLight.visible = false;
        r.rig.riderGroup.position.y = Math.sin(this.titleOrbitAngle * 6 + idx) * 0.03;
      });
      if (this.worldParcel) {
        this.worldParcel.mesh.rotation.y += dt * 2.2;
        this.worldParcel.mesh.position.y = this.worldParcel.sample.y + 1.35 + Math.sin(this.titleOrbitAngle * 8) * 0.22;
      }
      kaleshAudio.updateEngine(0, false, false, 0);
      return;
    }

    if (this.phase === 'COUNTDOWN') {
      this.countdownTimer -= dt;
      const cInt = Math.ceil(this.countdownTimer);
      if (cInt !== this.lastCountdownInt && cInt >= 0) {
        this.lastCountdownInt = cInt;
        kaleshAudio.playCountdownBeep(cInt === 0);
      }
      if (this.countdownTimer <= 0) {
        this.phase = 'PLAYING';
        kaleshAudio.playCountdownBeep(true);
      }
      return;
    }

    if (this.phase !== 'PLAYING') {
      kaleshAudio.updateEngine(0, false, false, 0);
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      return;
    }

    this.elapsedSec += dt;

    // Update Traffic
    for (const t of this.traffic) {
      t.movePhase += dt;
      if (t.kind === 'auto') {
        t.s += t.speed * dt;
        // Cheeky auto weaving
        t.lateral += Math.sin(t.movePhase * 1.1) * dt * 1.65;
        t.lateral = THREE.MathUtils.clamp(t.lateral, -HALF_ROAD + 2.1, HALF_ROAD - 2.1);
      } else if (t.kind === 'bus') {
        t.s += t.speed * dt;
      } else if (t.kind === 'cow') {
        t.lateral += t.laneDir * t.speed * dt;
        if (Math.abs(t.lateral) > HALF_ROAD - 2.2) {
          t.laneDir *= -1;
          t.lateral = THREE.MathUtils.clamp(t.lateral, -HALF_ROAD + 2.2, HALF_ROAD - 2.2);
        }
      }
      // Loop traffic gently forward so track stays lively
      if (t.s > this.track.totalLength - 40) t.s = 95;
      sampleTrack(this.track.samples, this.track.totalLength, t.s, t.sample);
      this.syncTrafficVisual(t);
    }

    // Update floating / bouncing world parcel
    if (this.worldParcel && this.worldParcel.active) {
      const wp = this.worldParcel;
      wp.mesh.rotation.y += dt * 2.8;
      if (wp.y > 1.25 || wp.vy > 0) {
        wp.vy -= 18 * dt;
        wp.y += wp.vy * dt;
        if (wp.y < 1.25) {
          wp.y = 1.25;
          wp.vy = -wp.vy * 0.35;
          if (Math.abs(wp.vy) < 1) wp.vy = 0;
        }
      }
      sampleTrack(this.track.samples, this.track.totalLength, wp.s, wp.sample);
      wp.mesh.position.set(
        wp.sample.x + wp.sample.rx * wp.lateral,
        wp.sample.y + wp.y + Math.sin(this.elapsedSec * 5) * 0.14,
        wp.sample.z + wp.sample.rz * wp.lateral,
      );
    }

    // Update Racers
    const player = this.racers[0];
    for (const r of this.racers) {
      if (r.invulnTimer > 0) r.invulnTimer -= dt;
      if (r.hornCooldown > 0) r.hornCooldown -= dt;

      if (r.crashKind !== 'none') {
        r.crashTimer -= dt;
        r.s = Math.min(this.track.totalLength - 20, r.s + r.speed * dt * 0.4);
        r.speed = Math.max(0, r.speed - 22 * dt);

        // Animate flying/tumbling rider!
        r.riderVel.y -= 28 * dt;
        r.riderOffset.addScaledVector(r.riderVel, dt);
        if (r.riderOffset.y < 0) {
          r.riderOffset.y = 0;
          r.riderVel.y = -r.riderVel.y * 0.38;
          r.riderVel.x *= 0.65;
          r.riderVel.z *= 0.65;
          r.riderSpin.multiplyScalar(0.6);
        }
        r.rig.riderGroup.position.copy(r.riderOffset);
        r.rig.riderGroup.rotation.x += r.riderSpin.x * dt;
        r.rig.riderGroup.rotation.y += r.riderSpin.y * dt;
        r.rig.riderGroup.rotation.z += r.riderSpin.z * dt;
        r.rig.bikeGroup.rotation.z = THREE.MathUtils.lerp(r.rig.bikeGroup.rotation.z, r.bikeTilt, dt * 9);
        r.rig.bikeGroup.rotation.y += r.bikeYawSpin * dt;
        r.bikeYawSpin *= 0.94;
        r.rig.exhaustFlame.visible = false;

        if (r.crashTimer <= 0) {
          // Recover smoothly
          r.crashKind = 'none';
          r.invulnTimer = 1.65;
          r.riderOffset.set(0, 0, 0);
          r.riderVel.set(0, 0, 0);
          r.riderSpin.set(0, 0, 0);
          r.rig.riderGroup.position.set(0, 0, 0);
          r.rig.riderGroup.rotation.set(0, 0, 0);
          r.rig.bikeGroup.rotation.set(0, 0, 0);
          r.lateralVel = 0;
          r.lean = 0;
          r.speed = 18;
        }

        sampleTrack(this.track.samples, this.track.totalLength, r.s, r.sample);
        this.syncRacerVisual(r);
        continue;
      }

      // Active driving controls
      let steerInput = 0;
      let throttleInput = 0;
      let brakeInput = false;
      let wantBoost = false;
      let wantHorn = false;

      if (r.isPlayer) {
        let rawSteer = 0;
        if (this.isActionHeld('left') || this.touchState.left) rawSteer -= 1;
        if (this.isActionHeld('right') || this.touchState.right) rawSteer += 1;
        steerInput = this.controls.invertSteer ? -rawSteer : rawSteer;

        if (this.isActionHeld('throttle') || this.touchState.throttle) throttleInput = 1;
        if (this.isActionHeld('brake') || this.touchState.brake) brakeInput = true;
        if (this.isActionHeld('boost') || this.touchState.boost) wantBoost = true;

        if (this.hornJustPressed) {
          wantHorn = true;
          this.hornJustPressed = false;
        }
        if (this.boostJustPressed) {
          wantBoost = true;
          this.boostJustPressed = false;
        }

        // Configurable Auto-Gas (super smooth on mobile & casual players)
        if (throttleInput === 0 && !brakeInput) {
          throttleInput = this.controls.autoGas ? 0.94 : 0;
        }
      } else {
        // AI Rider navigation
        r.aiLaneTimer -= dt;
        if (r.aiLaneTimer <= 0) {
          r.aiLaneTimer = 1.2 + Math.random() * 2.2;
          // Target parcel or parcel holder to steal!
          if (this.worldParcel?.active && Math.abs(this.worldParcel.s - r.s) < 95) {
            r.aiTargetLane = this.worldParcel.lateral;
          } else if (player && player.hasParcel && Math.abs(player.s - r.s) < 55) {
            r.aiTargetLane = player.lateral;
          } else {
            r.aiTargetLane = (Math.random() - 0.5) * (ROAD_WIDTH - 4.8);
          }
        }
        // Simple obstacle avoidance lookahead
        for (const t of this.traffic) {
          const ds = t.s - r.s;
          if (ds > 2 && ds < 28 && Math.abs(t.lateral - r.lateral) < t.halfW + 1.8) {
            r.aiTargetLane = t.lateral > 0 ? -HALF_ROAD + 3.2 : HALF_ROAD - 3.2;
            break;
          }
        }
        const laneDiff = r.aiTargetLane - r.lateral;
        steerInput = THREE.MathUtils.clamp(laneDiff * 0.42, -1, 1);
        throttleInput = r.finished ? 0.25 : 0.92 * r.aiSkill;
        // Slow slightly on extreme hairpins unless risky
        if (Math.abs(r.sample.curvature) > 0.0085 && r.speed > 40) {
          throttleInput = 0.55;
        }
        // Occasional AI chai boost
        if (!r.finished && r.nitro > 70 && Math.abs(r.sample.curvature) < 0.004 && Math.random() < 0.006) {
          wantBoost = true;
        }
      }

      // Chai Nitro Boost activation
      if (wantBoost && r.nitro >= 16 && r.boostTimer <= 0) {
        r.boostTimer = 1.35;
        r.nitro = Math.max(0, r.nitro - 28);
        if (r.isPlayer) {
          kaleshAudio.playBoost();
          if (Math.random() < 0.42) {
            this.triggerDialogue('horn_boost', r.brand.name, r.brand.primary, 'TURBO CHAI');
          }
        }
      }
      if (r.boostTimer > 0) {
        r.boostTimer -= dt;
        r.boosting = true;
      } else {
        r.boosting = false;
        r.nitro = Math.min(100, r.nitro + dt * 9.5);
      }

      // Desi Horn + Kalesh Side-Shove!
      if (wantHorn && r.hornCooldown <= 0) {
        r.hornCooldown = 1.25;
        kaleshAudio.playHorn();
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.22);
        this.spawnBurst(r.rig.root.position.x, r.rig.root.position.y + 1.2, r.rig.root.position.z, 0xfde047, 6, 8);
        let shovedAnyone = false;
        for (const other of this.racers) {
          if (other === r) continue;
          const ds = Math.abs(other.s - r.s);
          const dl = other.lateral - r.lateral;
          if (ds < 6.5 && Math.abs(dl) < 4.5) {
            shovedAnyone = true;
            this.crashRacer(other, 'crash_launch', Math.sign(dl || 1) * 14);
            if (other.hasParcel || (this.worldParcel?.active && Math.abs(this.worldParcel.s - r.s) < 8)) {
              other.hasParcel = false;
              r.hasParcel = true;
              r.steals++;
              if (this.worldParcel) {
                this.worldParcel.active = false;
                this.worldParcel.mesh.visible = false;
              }
              kaleshAudio.playParcelPickup();
              this.triggerDialogue('steal', r.brand.name, r.brand.primary, 'CHHEEN LIYA!');
            }
          }
        }
        if (!shovedAnyone && Math.random() < 0.45) {
          this.triggerDialogue('horn_boost', r.brand.name, r.brand.primary, 'PEEP PEEP');
        }
      }

      // Forward speed dynamics
      const maxSpd = r.brand.topSpeed * (r.boosting ? 1.38 : 1.0) * (r.hasParcel ? 0.985 : 1.0);
      if (brakeInput) {
        r.speed = Math.max(0, r.speed - 44 * dt);
      } else {
        const target = maxSpd * throttleInput;
        if (r.speed < target) {
          r.speed = Math.min(target, r.speed + r.brand.accel * (r.boosting ? 1.8 : 1.0) * dt);
        } else {
          r.speed = Math.max(target, r.speed - 16 * dt);
        }
      }

      // Upgraded snappy, ultra-controllable steering + sensitivity + optional turn assist
      const sens = r.isPlayer ? this.controls.sensitivity : 1.0;
      const steerResp = r.isPlayer ? 15.5 : 11;
      r.steer = THREE.MathUtils.lerp(r.steer, steerInput, dt * steerResp);
      const speedNorm = THREE.MathUtils.clamp(r.speed / 48, 0, 1.3);
      const turnAssistMul = r.isPlayer && this.controls.turnAssist ? 0.35 : 1.0;
      const curvePull = r.sample.curvature * r.speed * r.speed * 1.15 * turnAssistMul;
      const desiredLatVel = r.steer * (17.5 + speedNorm * 7.2) * r.brand.grip * sens;
      const latResp = r.isPlayer ? 12.5 : 8.5;
      r.lateralVel = THREE.MathUtils.lerp(r.lateralVel, desiredLatVel - curvePull * 0.24, dt * latResp);
      r.lateral += r.lateralVel * dt;

      // Visual bike lean angle (right turn leans bike to world right)
      const targetLean = THREE.MathUtils.clamp(r.steer * 0.42 * speedNorm + curvePull * 0.014, -0.78, 0.78);
      r.lean = THREE.MathUtils.lerp(r.lean, targetLean, dt * 11);

      // Sharp-turn wipeout mechanic ("mud ke girega")! Softened when Turn Assist is ON
      const skidThreshold = r.isPlayer && this.controls.turnAssist ? 0.0115 : 0.0068;
      const sharpTurnOverload =
        Math.abs(r.sample.curvature) * (r.speed / 44) * (r.speed / 44) > skidThreshold && !brakeInput;
      const hardOversteer =
        !(r.isPlayer && this.controls.turnAssist) &&
        Math.abs(r.steer) > 0.78 &&
        r.speed > 46 &&
        Math.abs(r.sample.curvature) > 0.0046;

      if ((sharpTurnOverload || hardOversteer) && r.hopY < 0.1) {
        const buildRate = (sharpTurnOverload ? 0.72 : 0.48) / r.brand.grip;
        r.leanDanger = Math.min(1, r.leanDanger + dt * buildRate * (r.isPlayer ? 0.85 : 0.32));
        if (r.leanDanger > 0.45 && Math.random() < 0.35) {
          this.spawnBurst(r.rig.root.position.x, r.rig.root.position.y + 0.15, r.rig.root.position.z, 0xfacc15, 1, 4.5);
        }
        if (r.leanDanger >= 1) {
          this.crashRacer(r, 'turn_fall', Math.sign(-r.sample.curvature || r.lean));
          continue;
        }
      } else {
        r.leanDanger = Math.max(0, r.leanDanger - dt * 1.45);
      }

      // Curb clamping / wall scrape
      if (Math.abs(r.lateral) > HALF_ROAD - 0.95) {
        const side = Math.sign(r.lateral);
        const slamSpeed = Math.abs(r.lateralVel);
        r.lateral = side * (HALF_ROAD - 0.95);
        r.lateralVel = -side * 2.5;
        r.speed *= 0.94;
        if (slamSpeed > 13.5 && r.speed > 34) {
          this.crashRacer(r, 'fall', -side * 5);
          continue;
        }
      }

      // Advance along spline
      r.s += r.speed * dt;

      // Boost Pads
      for (const pad of this.track.boostPads) {
        if (Math.abs(r.s - pad.s) < pad.length * 0.5 && Math.abs(r.lateral - pad.offset) < pad.width * 0.65) {
          if (r.boostTimer < 0.5) {
            r.boostTimer = 1.25;
            r.nitro = Math.min(100, r.nitro + 25);
            if (r.isPlayer) kaleshAudio.playBoost();
          }
        }
      }

      // Speed Breakers (fun bounce!)
      for (const sb of this.track.speedBreakers) {
        if (Math.abs(r.s - sb.s) < 1.2 && r.hopY <= 0.05 && r.speed > 12) {
          r.hopVelY = Math.min(9.5, r.speed * 0.16);
          if (r.isPlayer) this.shakeIntensity = Math.max(this.shakeIntensity, 0.18);
        }
      }

      // Mud/Oil Puddles -> slip & normal fall!
      for (const puddle of this.track.puddles) {
        const ds = r.s - puddle.s;
        const dl = r.lateral - puddle.offset;
        if (ds * ds + dl * dl < puddle.radius * puddle.radius * 0.85 && r.hopY < 0.25 && r.speed > 28) {
          this.crashRacer(r, 'fall', (Math.random() - 0.5) * 6);
          break;
        }
      }

      // Hop physics
      if (r.hopY > 0 || r.hopVelY > 0) {
        r.hopVelY -= 26 * dt;
        r.hopY += r.hopVelY * dt;
        if (r.hopY <= 0) {
          r.hopY = 0;
          r.hopVelY = 0;
        }
      }

      // World Parcel Pickup
      if (this.worldParcel?.active) {
        const ds = Math.abs(r.s - this.worldParcel.s);
        const dl = Math.abs(r.lateral - this.worldParcel.lateral);
        if (ds < 3.6 && dl < 3.0) {
          this.worldParcel.active = false;
          this.worldParcel.mesh.visible = false;
          r.hasParcel = true;
          r.steals++;
          kaleshAudio.playParcelPickup();
          this.spawnBurst(r.rig.root.position.x, r.rig.root.position.y + 1.8, r.rig.root.position.z, 0xfacc15, 10, 8);
          if (r.isPlayer || this.lastStealCooldown <= 0) {
            this.lastStealCooldown = 2.0;
            this.triggerDialogue('steal', r.brand.name, r.brand.primary, r.isPlayer ? 'PARCEL MILA!' : 'PARCEL GAYA');
          }
        }
      }

      // Traffic Collisions -> Exact event audio category (auto/bus/cow/barricade)!
      for (const t of this.traffic) {
        const ds = Math.abs(r.s - t.s);
        const dl = Math.abs(r.lateral - t.lateral);
        if (ds < t.halfL + 1.0 && dl < t.halfW + 0.65 && r.hopY < 1.8) {
          const pushDir = Math.sign(r.lateral - t.lateral || (Math.random() > 0.5 ? 1 : -1));
          const audioCat: AudioCategory =
            t.kind === 'auto'
              ? 'auto_hit'
              : t.kind === 'bus'
                ? 'bus_hit'
                : t.kind === 'cow'
                  ? 'cow_hit'
                  : 'barricade_hit';
          this.crashRacer(r, 'crash_launch', pushDir * 12, audioCat);
          break;
        }
      }

      // Check Finish Line!
      if (!r.finished && r.s >= this.track.totalLength - 35) {
        r.finished = true;
        r.finishTime = this.elapsedSec;
        if (r.isPlayer) {
          const ranked = this.getRankedRacers();
          const place = ranked.findIndex((x) => x.isPlayer) + 1;
          const isWin = place === 1;
          this.phase = 'FINISHED';
          kaleshAudio.playFinish(isWin);
          kaleshAudio.setMusicIntensity(false);
          if (this.bestTimeSec === null || r.finishTime < this.bestTimeSec) {
            this.bestTimeSec = r.finishTime;
            try {
              localStorage.setItem(BEST_TIME_KEY, r.finishTime.toFixed(2));
            } catch {
              // noop
            }
          }
          const finLine = pickFinishDialogue(isWin);
          this.triggerDialogue('finish', r.brand.name, r.brand.primary, isWin ? 'VICTORY!' : `FINISH #${place}`, finLine);
          this.emitHud();
        }
      }

      sampleTrack(this.track.samples, this.track.totalLength, r.s, r.sample);
      this.syncRacerVisual(r);
    }

    // Racer-vs-Racer Kalesh bumping & parcel stealing!
    for (let i = 0; i < this.racers.length; i++) {
      for (let j = i + 1; j < this.racers.length; j++) {
        const a = this.racers[i];
        const b = this.racers[j];
        if (a.crashKind !== 'none' || b.crashKind !== 'none') continue;
        const ds = Math.abs(a.s - b.s);
        const dl = b.lateral - a.lateral;
        if (ds < 2.25 && Math.abs(dl) < 1.55) {
          const push = Math.sign(dl || 1);
          a.lateral -= push * 0.45;
          b.lateral += push * 0.45;
          a.lateralVel -= push * 5.5;
          b.lateralVel += push * 5.5;

          // Heavier rammer or booster steals parcel & knocks other flying!
          if (a.boosting && !b.boosting) {
            if (b.hasParcel) {
              b.hasParcel = false;
              a.hasParcel = true;
              a.steals++;
              kaleshAudio.playParcelPickup();
              this.triggerDialogue('steal', a.brand.name, a.brand.primary, 'STEAL!');
            }
            this.crashRacer(b, 'crash_launch', push * 13, 'barricade_hit');
          } else if (b.boosting && !a.boosting) {
            if (a.hasParcel) {
              a.hasParcel = false;
              b.hasParcel = true;
              b.steals++;
              kaleshAudio.playParcelPickup();
              this.triggerDialogue('steal', b.brand.name, b.brand.primary, 'STEAL!');
            }
            this.crashRacer(a, 'crash_launch', -push * 13, 'barricade_hit');
          } else if (this.lastStealCooldown <= 0 && (a.hasParcel || b.hasParcel)) {
            this.lastStealCooldown = 2.4;
            if (a.hasParcel) {
              a.hasParcel = false;
              b.hasParcel = true;
              b.steals++;
              this.triggerDialogue('steal', b.brand.name, b.brand.primary, 'PARCEL STEAL');
            } else {
              b.hasParcel = false;
              a.hasParcel = true;
              a.steals++;
              this.triggerDialogue('steal', a.brand.name, a.brand.primary, 'PARCEL STEAL');
            }
            kaleshAudio.playParcelPickup();
          }
        }
      }
    }

    // Engine & tire screech audio synced to player
    if (player) {
      kaleshAudio.updateEngine(
        THREE.MathUtils.clamp(player.speed / player.brand.topSpeed, 0, 1.3),
        this.phase === 'PLAYING' && player.crashKind === 'none',
        player.boosting,
        player.leanDanger,
      );
    }
  }

  private syncRacerVisual(r: RacerState) {
    const sm = r.sample;
    r.rig.root.position.set(
      sm.x + sm.rx * r.lateral,
      sm.y + 0.04 + r.hopY,
      sm.z + sm.rz * r.lateral,
    );
    // Align forward (+Z of rig) with tangent heading
    r.rig.root.rotation.y = sm.heading - r.steer * 0.14;

    if (r.crashKind === 'none') {
      r.rig.bikeGroup.rotation.z = r.lean;
      r.rig.riderGroup.rotation.z = r.lean * 0.72;
      r.rig.handleGroup.rotation.y = -r.steer * 0.36;
    }

    // Spin wheels proportionally to speed
    const wheelSpin = r.speed * 0.05;
    r.rig.frontWheel.rotation.x += wheelSpin;
    r.rig.rearWheel.rotation.x += wheelSpin;

    // Parcel & Beacon visibility
    r.rig.parcelOnBack.visible = r.hasParcel;
    r.rig.beaconLight.visible = r.hasParcel;
    if (r.hasParcel) {
      r.rig.beaconLight.rotation.y += 0.08;
      r.rig.beaconLight.position.y = 3.25 + Math.sin(this.elapsedSec * 7) * 0.25;
    }

    // Turbo exhaust flame
    r.rig.exhaustFlame.visible = r.boosting && r.crashKind === 'none';
    if (r.rig.exhaustFlame.visible) {
      r.rig.exhaustFlame.scale.setScalar(0.85 + Math.random() * 0.45);
    }

    // Blink briefly on post-crash invulnerability
    if (r.invulnTimer > 0) {
      r.rig.root.visible = Math.floor(r.invulnTimer * 14) % 2 === 0;
    } else {
      r.rig.root.visible = true;
    }
  }

  private syncTrafficVisual(t: TrafficEntity) {
    const sm = t.sample;
    t.mesh.position.set(sm.x + sm.rx * t.lateral, sm.y + 0.04, sm.z + sm.rz * t.lateral);
    if (t.kind === 'cow') {
      t.mesh.rotation.y = sm.heading + (t.laneDir > 0 ? -Math.PI / 2 : Math.PI / 2);
    } else {
      t.mesh.rotation.y = sm.heading;
    }
  }

  private updateCamera(dt: number) {
    const p = this.racers[0];
    if (!p) return;

    if (this.phase === 'TITLE') {
      const dist = 11.5;
      const center = p.sample;
      _camPosTarget.set(
        center.x + Math.sin(this.titleOrbitAngle) * dist,
        center.y + 4.4 + Math.sin(this.titleOrbitAngle * 1.5) * 0.6,
        center.z + Math.cos(this.titleOrbitAngle) * dist - 2,
      );
      _camLookTarget.set(center.x, center.y + 1.5, center.z - 5);
      _camPosCurr.lerp(_camPosTarget, 1 - Math.exp(-3.2 * dt));
      _camLookCurr.lerp(_camLookTarget, 1 - Math.exp(-4.0 * dt));
      this.camera.position.copy(_camPosCurr);
      this.camera.lookAt(_camLookCurr);
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, 54, dt * 3);
      this.camera.updateProjectionMatrix();
      return;
    }

    const sm = p.sample;
    const speedRatio = THREE.MathUtils.clamp(p.speed / 55, 0, 1.3);
    const followDist = 8.4 + speedRatio * 2.1 + (p.crashKind === 'crash_launch' ? 2.8 : 0);
    const followHeight = 4.6 + (p.crashKind === 'crash_launch' ? 2.2 : 0);

    _camPosTarget.set(
      p.rig.root.position.x - sm.tx * followDist - sm.rx * p.steer * 0.9,
      p.rig.root.position.y + followHeight,
      p.rig.root.position.z - sm.tz * followDist - sm.rz * p.steer * 0.9,
    );
    _camLookTarget.set(
      p.rig.root.position.x + sm.tx * 13 + p.riderOffset.x * 0.35,
      p.rig.root.position.y + 1.8 + p.riderOffset.y * 0.35,
      p.rig.root.position.z + sm.tz * 13 + p.riderOffset.z * 0.35,
    );

    const damp = 1 - Math.exp(-7.5 * dt);
    _camPosCurr.lerp(_camPosTarget, damp);
    _camLookCurr.lerp(_camLookTarget, 1 - Math.exp(-10.5 * dt));

    this.camera.position.copy(_camPosCurr);
    if (this.shakeIntensity > 0.01) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity * 0.7;
      this.shakeIntensity *= Math.exp(-8.5 * dt);
    } else {
      this.shakeIntensity = 0;
    }
    this.camera.lookAt(_camLookCurr);

    const targetFov = 60 + speedRatio * 12 + (p.boosting ? 7 : 0);
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, dt * 6);
    this.camera.updateProjectionMatrix();

    // Keep shadow camera tightly tracking player
    this.keyLight.position.set(p.rig.root.position.x + 40, p.rig.root.position.y + 72, p.rig.root.position.z + 30);
    this.keyLight.target.position.copy(p.rig.root.position);
  }

  private getRankedRacers(): RacerState[] {
    return [...this.racers].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.s - a.s;
    });
  }

  private emitHud() {
    if (!this.track) return;
    const player = this.racers[0];
    if (!player) return;

    const ranked = this.getRankedRacers();
    const place = Math.max(1, ranked.findIndex((r) => r.isPlayer) + 1);
    const totalRun = Math.max(1, this.track.totalLength - 35);
    const progressPct = THREE.MathUtils.clamp(((player.s - 24) / (totalRun - 24)) * 100, 0, 100);
    const distLeft = Math.max(0, Math.round(totalRun - player.s));

    const holder = this.racers.find((r) => r.hasParcel);

    // Look ahead for upcoming sharp turn warning!
    const ahead = sampleTrack(this.track.samples, this.track.totalLength, player.s + 58);
    let curveWarning: 'left' | 'right' | null = null;
    if (ahead.curvature > 0.0052) curveWarning = 'right';
    else if (ahead.curvature < -0.0052) curveWarning = 'left';

    const results: RacerResult[] = this.phase === 'FINISHED'
      ? ranked.map((r, idx) => ({
          id: r.id,
          name: r.isPlayer ? this.controls.playerName : r.brand.name,
          brandId: r.brand.id,
          color: r.brand.primary,
          isPlayer: r.isPlayer,
          place: idx + 1,
          finishTime: r.finished ? r.finishTime : this.elapsedSec + Math.max(0.5, (totalRun - r.s) / 42),
          deliveredParcel: r.hasParcel,
          crashes: r.crashes,
          steals: r.steals,
        }))
      : [];

    this.onHudUpdate({
      phase: this.phase,
      countdown: Math.max(0, Math.ceil(this.countdownTimer)),
      speedKmh: Math.round(player.speed * 1.95),
      place,
      totalRacers: this.racers.length,
      progressPct,
      distanceLeftM: distLeft,
      totalDistanceM: Math.round(totalRun),
      nitro: Math.round(player.nitro),
      leanDanger: player.leanDanger,
      hasParcel: player.hasParcel,
      parcelHolderName: holder ? (holder.isPlayer ? this.controls.playerName : holder.brand.name) : 'Road Pe!',
      parcelHolderColor: holder ? holder.brand.primary : '#facc15',
      crashKind: player.crashKind,
      crashCount: player.crashes,
      stealCount: player.steals,
      elapsedSec: this.elapsedSec,
      curveWarning,
      hornCooldown: THREE.MathUtils.clamp(player.hornCooldown / 1.25, 0, 1),
      minimapRacers: this.racers.map((r) => ({
        id: r.id,
        name: r.isPlayer ? this.controls.playerName : r.brand.name,
        color: r.brand.primary,
        x: r.rig.root.position.x,
        z: r.rig.root.position.z,
        heading: r.sample.heading,
        isPlayer: r.isPlayer,
        hasParcel: r.hasParcel,
        crashed: r.crashKind !== 'none',
      })),
      parcelWorldPos:
        this.worldParcel && this.worldParcel.active
          ? { x: this.worldParcel.mesh.position.x, z: this.worldParcel.mesh.position.z }
          : null,
      results,
      activeDialogue: this.activeDialogue,
      impactFlashKey: this.impactFlashKey,
      bestTimeSec: this.bestTimeSec,
    });
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastFrameMs) / 1000;
    this.lastFrameMs = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.updateSimulation(dt);
    this.updateCamera(dt);
    this.renderer.render(this.scene, this.camera);

    this.hudEmitAcc += dt;
    if (this.hudEmitAcc >= 0.055) {
      this.hudEmitAcc = 0;
      this.emitHud();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (this.inputBlocked) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    this.keys.add(e.code);

    if (this.isActionCode('pause', e.code)) {
      if (this.phase === 'PLAYING' || this.phase === 'PAUSED') {
        this.togglePause();
      }
    } else if ((e.code === 'Enter' || e.code === 'Space') && this.phase === 'TITLE') {
      this.startRace();
    } else if (this.isActionCode('horn', e.code) && this.phase === 'PLAYING') {
      this.hornJustPressed = true;
    } else if (this.isActionCode('boost', e.code) && this.phase === 'PLAYING') {
      this.boostJustPressed = true;
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handleBlur = () => {
    this.keys.clear();
    this.touchState = { left: false, right: false, throttle: false, brake: false, boost: false };
  };

  private handleResize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private bindEvents() {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    window.addEventListener('resize', this.handleResize);
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    window.removeEventListener('resize', this.handleResize);

    this.clearDynamicEntities();
    if (this.track) {
      this.track.dispose();
      this.track = null;
    }
    kaleshAudio.updateEngine(0, false, false, 0);
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
