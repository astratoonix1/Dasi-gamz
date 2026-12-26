export type AudioCategory =
  | 'auto_hit'
  | 'bus_hit'
  | 'cow_hit'
  | 'barricade_hit'
  | 'turn_fall'
  | 'fall'
  | 'steal'
  | 'horn_boost'
  | 'start'
  | 'finish';

export interface AudioCategorySpec {
  id: AudioCategory;
  prefix: string;
  label: string;
  hinglishDesc: string;
  slotCount: number; // 25 slots each -> 10 * 25 = 250 total slots
  startNumber: number; // global slot number 1..250
  aliases: string[];
  eventTag: string;
  badgeColor: string;
}

export const AUDIO_CATEGORIES: AudioCategorySpec[] = [
  {
    id: 'auto_hit',
    prefix: 'auto',
    label: 'Auto Se Takkar',
    hinglishDesc: 'Auto-rickshaw se thok ke udne pe',
    slotCount: 25,
    startNumber: 1,
    aliases: ['auto', 'rickshaw', 'tuk'],
    eventTag: 'AUTO SE TAKKAR!',
    badgeColor: '#facc15',
  },
  {
    id: 'bus_hit',
    prefix: 'bus',
    label: 'Bus Se Takkar',
    hinglishDesc: 'City bus se bhidne pe',
    slotCount: 25,
    startNumber: 26,
    aliases: ['bus', 'bmtc', 'truck'],
    eventTag: 'BUS SE BHIDA!',
    badgeColor: '#3b82f6',
  },
  {
    id: 'cow_hit',
    prefix: 'cow',
    label: 'Gaay Se Takkar',
    hinglishDesc: 'Sadak ki gaay se takrane pe',
    slotCount: 25,
    startNumber: 51,
    aliases: ['cow', 'gaay', 'gay', 'gai'],
    eventTag: 'GAAY MATA!',
    badgeColor: '#f97316',
  },
  {
    id: 'barricade_hit',
    prefix: 'barricade',
    label: 'Barricade / Rival',
    hinglishDesc: 'Barricade, cone ya rival se udne pe',
    slotCount: 25,
    startNumber: 76,
    aliases: ['barricade', 'cone', 'wall', 'rival', 'shove', 'ud'],
    eventTag: 'UD GAYA BHAI!',
    badgeColor: '#ef4444',
  },
  {
    id: 'turn_fall',
    prefix: 'turn',
    label: 'Mud Ke Girna',
    hinglishDesc: 'Tez mod pe skid hokar girne pe',
    slotCount: 25,
    startNumber: 101,
    aliases: ['turn', 'mod', 'skid', 'drift', 'mud'],
    eventTag: 'MUD KE GIRA!',
    badgeColor: '#a855f7',
  },
  {
    id: 'fall',
    prefix: 'fall',
    label: 'Normal Girna',
    hinglishDesc: 'Kichad, curb ya normal slip pe',
    slotCount: 25,
    startNumber: 126,
    aliases: ['fall', 'gir', 'slip', 'puddle', 'gareeb'],
    eventTag: 'GIR GAYA!',
    badgeColor: '#ec4899',
  },
  {
    id: 'steal',
    prefix: 'steal',
    label: 'Parcel Kalesh',
    hinglishDesc: 'Parcel pakadne ya chheenne pe',
    slotCount: 25,
    startNumber: 151,
    aliases: ['steal', 'parcel', 'chheen', 'dabba'],
    eventTag: 'PARCEL KALESH!',
    badgeColor: '#eab308',
  },
  {
    id: 'horn_boost',
    prefix: 'horn',
    label: 'Horn & Chai Boost',
    hinglishDesc: 'Horn bajane ya nitro boost pe',
    slotCount: 25,
    startNumber: 176,
    aliases: ['horn', 'boost', 'chai', 'nitro', 'turbo', 'peep'],
    eventTag: 'FULL TURBO!',
    badgeColor: '#14b8a6',
  },
  {
    id: 'start',
    prefix: 'start',
    label: 'Race Start',
    hinglishDesc: 'Race shuru hone pe',
    slotCount: 25,
    startNumber: 201,
    aliases: ['start', 'intro', 'go', 'begin'],
    eventTag: 'KALESH SHURU!',
    badgeColor: '#22c55e',
  },
  {
    id: 'finish',
    prefix: 'finish',
    label: 'Win / Lose Finish',
    hinglishDesc: 'Race jeetne ya haarne pe',
    slotCount: 25,
    startNumber: 226,
    aliases: ['finish', 'win', 'lose', 'jeet', 'haar', 'end'],
    eventTag: 'FINISH!',
    badgeColor: '#84cc16',
  },
];

export const TOTAL_AUDIO_SLOTS = AUDIO_CATEGORIES.reduce((sum, c) => sum + c.slotCount, 0); // 250

export interface AudioSlotInfo {
  globalId: number; // 1..250
  category: AudioCategory;
  indexInCategory: number; // 1..25
  fileName: string; // e.g. 'auto_01.mp3'
}

/** Generate all 250 canonical slot definitions */
export function getAll250Slots(): AudioSlotInfo[] {
  const list: AudioSlotInfo[] = [];
  for (const spec of AUDIO_CATEGORIES) {
    for (let i = 1; i <= spec.slotCount; i++) {
      list.push({
        globalId: spec.startNumber + (i - 1),
        category: spec.id,
        indexInCategory: i,
        fileName: `${spec.prefix}_${String(i).padStart(2, '0')}.mp3`,
      });
    }
  }
  return list;
}

export const ALL_250_SLOTS = getAll250Slots();

export function getCategorySpec(cat: AudioCategory): AudioCategorySpec {
  return AUDIO_CATEGORIES.find((c) => c.id === cat) ?? AUDIO_CATEGORIES[5];
}

export interface DetectedClipTarget {
  type: 'song' | 'clip';
  slotKey: string; // 'song' or e.g. 'auto_01'
  category?: AudioCategory;
  indexInCategory?: number;
  globalId?: number;
}

/**
 * Automatically detects which of the 250 slots (or background song) an audio filename maps to.
 * Supports:
 *  - auto_01.mp3 .. auto_25.mp3, bus_01.mp3, cow_01.mp3, barricade_01.mp3, turn_01.mp3,
 *    fall_01.mp3, steal_01.mp3, horn_01.mp3, start_01.mp3, finish_01.mp3
 *  - Hinglish aliases: rickshaw_2.wav, gaay_03.mp3, mod_05.mp3, gir_1.mp3, parcel_4.mp3, etc.
 *  - Pure numbered files: 001.mp3 .. 250.mp3 (mapped straight into global slots 1..250)
 *  - Legacy d01.mp3 .. d30.mp3
 *  - Song files: song.mp3, music.mp3, bgm.mp3
 */
export function detectAudioSlotFromFilename(fileName: string): DetectedClipTarget | null {
  const lower = fileName.toLowerCase().trim();
  const base = lower.replace(/\.(mp3|wav|ogg|m4a|webm|aac)$/i, '');

  // Background song detection
  if (/^(song|music|bgm|bg_music|track|gaana)/.test(base)) {
    return { type: 'song', slotKey: 'song' };
  }

  // Extract trailing/embedded number if any
  const numMatch = base.match(/(\d{1,3})/);
  const rawNum = numMatch ? parseInt(numMatch[1], 10) : 1;

  // Match by category prefix or Hinglish alias
  for (const spec of AUDIO_CATEGORIES) {
    for (const alias of spec.aliases) {
      const rx = new RegExp(`(^|[_\\-\\s])${alias}([_\\-\\s\\d]|$)`, 'i');
      if (rx.test(base) || base.startsWith(alias)) {
        const idx = Math.max(1, Math.min(spec.slotCount, rawNum || 1));
        return {
          type: 'clip',
          slotKey: `${spec.prefix}_${String(idx).padStart(2, '0')}`,
          category: spec.id,
          indexInCategory: idx,
          globalId: spec.startNumber + (idx - 1),
        };
      }
    }
  }

  // Legacy d01..d30 support -> spread nicely across key crash/race categories
  const legacyMatch = base.match(/^d(\d{1,2})$/);
  if (legacyMatch) {
    const n = parseInt(legacyMatch[1], 10);
    if (n >= 1 && n <= 30) {
      const slot = ALL_250_SLOTS[n - 1];
      return {
        type: 'clip',
        slotKey: slot.fileName.replace(/\.mp3$/, ''),
        category: slot.category,
        indexInCategory: slot.indexInCategory,
        globalId: slot.globalId,
      };
    }
  }

  // Pure numeric 1..250 -> global slot mapping
  if (/^\d{1,3}$/.test(base) && rawNum >= 1 && rawNum <= TOTAL_AUDIO_SLOTS) {
    const slot = ALL_250_SLOTS[rawNum - 1];
    return {
      type: 'clip',
      slotKey: slot.fileName.replace(/\.mp3$/, ''),
      category: slot.category,
      indexInCategory: slot.indexInCategory,
      globalId: slot.globalId,
    };
  }

  return null;
}

/** Map generic DialogueCategory to AudioCategory */
export function dialogueCategoryToAudioCategory(cat: string): AudioCategory {
  switch (cat) {
    case 'crash_launch':
      return 'auto_hit';
    case 'turn_fall':
      return 'turn_fall';
    case 'fall':
      return 'fall';
    case 'steal':
      return 'steal';
    case 'horn_boost':
      return 'horn_boost';
    case 'start':
      return 'start';
    case 'finish':
      return 'finish';
    default:
      return 'fall';
  }
}
