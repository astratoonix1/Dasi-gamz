export type GamePhase = 'TITLE' | 'COUNTDOWN' | 'PLAYING' | 'PAUSED' | 'FINISHED';

export type TimeOfDay = 'day' | 'night';

export type BrandId = 'blinkshit' | 'twiggy' | 'bhomato' | 'chapoto' | 'chhotabasket';

export interface DeliveryBrand {
  id: BrandId;
  name: string;
  tagline: string;
  primary: string;
  secondary: string;
  accent: string;
  hexPrimary: number;
  hexSecondary: number;
  hexAccent: number;
  topSpeed: number;
  accel: number;
  grip: number;
  ramPower: number;
}

export const DELIVERY_BRANDS: DeliveryBrand[] = [
  {
    id: 'blinkshit',
    name: 'Blinkshit',
    tagline: '10 sec ya batti gul',
    primary: '#facc15',
    secondary: '#18181b',
    accent: '#ffffff',
    hexPrimary: 0xfacc15,
    hexSecondary: 0x18181b,
    hexAccent: 0xffffff,
    topSpeed: 54,
    accel: 34,
    grip: 1.0,
    ramPower: 1.0,
  },
  {
    id: 'twiggy',
    name: 'Twiggy',
    tagline: 'Bhookh ka kalesh',
    primary: '#f97316',
    secondary: '#fff7ed',
    accent: '#1c1917',
    hexPrimary: 0xf97316,
    hexSecondary: 0xfff7ed,
    hexAccent: 0x1c1917,
    topSpeed: 52.5,
    accel: 32,
    grip: 1.16,
    ramPower: 0.95,
  },
  {
    id: 'bhomato',
    name: 'Bhomato',
    tagline: 'Thok ke delivery',
    primary: '#e11d48',
    secondary: '#fff1f2',
    accent: '#1f2937',
    hexPrimary: 0xe11d48,
    hexSecondary: 0xfff1f2,
    hexAccent: 0x1f2937,
    topSpeed: 53,
    accel: 30,
    grip: 0.98,
    ramPower: 1.35,
  },
  {
    id: 'chapoto',
    name: 'Chapoto',
    tagline: 'Mud ke drift',
    primary: '#9333ea',
    secondary: '#fdf4ff',
    accent: '#f472b6',
    hexPrimary: 0x9333ea,
    hexSecondary: 0xfdf4ff,
    hexAccent: 0xf472b6,
    topSpeed: 51.5,
    accel: 31,
    grip: 1.28,
    ramPower: 0.9,
  },
  {
    id: 'chhotabasket',
    name: 'Chhota Basket',
    tagline: 'Top speed sabzi',
    primary: '#16a34a',
    secondary: '#f0fdf4',
    accent: '#facc15',
    hexPrimary: 0x16a34a,
    hexSecondary: 0xf0fdf4,
    hexAccent: 0xfacc15,
    topSpeed: 56,
    accel: 29,
    grip: 1.04,
    ramPower: 1.1,
  },
];

export type CrashKind = 'none' | 'fall' | 'turn_fall' | 'crash_launch';

export type DialogueCategory =
  | 'crash_launch'
  | 'turn_fall'
  | 'fall'
  | 'steal'
  | 'horn_boost'
  | 'start'
  | 'finish';

export interface DialogueEntry {
  id: number;
  fileKey: string; // e.g. 'd01.mp3' for GitHub repo audio files
  category: DialogueCategory;
  speaker: string;
  text: string;
  /** Devanagari Hindi script used by SpeechSynthesis (hi-IN) for authentic desi pronunciation */
  hindiText: string;
  meaning: string;
  /** Optional audio file URL from your repo, e.g. '/audio/d01.mp3'. Leave '' to use voice synth fallback. */
  audioUrl: string;
  pitch?: number;
  rate?: number;
}

export interface MinimapPoint {
  x: number;
  z: number;
}

export interface MinimapRacer {
  id: string;
  name: string;
  color: string;
  x: number;
  z: number;
  heading: number;
  isPlayer: boolean;
  hasParcel: boolean;
  crashed: boolean;
}

export interface ActiveDialogue {
  key: number;
  entry: DialogueEntry;
  speakerName: string;
  color: string;
  eventTag: string;
}

export interface RacerResult {
  id: string;
  name: string;
  brandId: BrandId;
  color: string;
  isPlayer: boolean;
  place: number;
  finishTime: number;
  deliveredParcel: boolean;
  crashes: number;
  steals: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  countdown: number;
  speedKmh: number;
  place: number;
  totalRacers: number;
  progressPct: number;
  distanceLeftM: number;
  totalDistanceM: number;
  nitro: number; // 0..100
  leanDanger: number; // 0..1 (skid wipeout warning)
  hasParcel: boolean;
  parcelHolderName: string;
  parcelHolderColor: string;
  crashKind: CrashKind;
  crashCount: number;
  stealCount: number;
  elapsedSec: number;
  curveWarning: 'left' | 'right' | null;
  hornCooldown: number; // 0..1
  minimapRacers: MinimapRacer[];
  parcelWorldPos: MinimapPoint | null;
  results: RacerResult[];
  activeDialogue: ActiveDialogue | null;
  impactFlashKey: number;
  bestTimeSec: number | null;
}
