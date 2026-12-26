export type BindableAction =
  | 'left'
  | 'right'
  | 'throttle'
  | 'brake'
  | 'boost'
  | 'horn'
  | 'pause';

export type VoiceMode = 'clips_only' | 'tts_fallback';

export interface ControlSettings {
  playerName: string;
  sensitivity: number; // 0.5 .. 1.8
  buttonScale: number; // 0.7 .. 1.65 (resizes Left / Right & action buttons!)
  voiceMode: VoiceMode; // 'clips_only' = no robotic voice (default)
  autoGas: boolean;
  invertSteer: boolean;
  turnAssist: boolean;
  showTouchControls: boolean;
  swapTouchSides: boolean;
  keybinds: Record<BindableAction, string[]>;
}

export const DEFAULT_CONTROLS: ControlSettings = {
  playerName: 'Rajdev',
  sensitivity: 1.15,
  buttonScale: 1.0,
  voiceMode: 'clips_only',
  autoGas: true,
  invertSteer: false,
  turnAssist: false,
  showTouchControls: true,
  swapTouchSides: false,
  keybinds: {
    left: ['ArrowLeft', 'KeyA'],
    right: ['ArrowRight', 'KeyD'],
    throttle: ['ArrowUp', 'KeyW'],
    brake: ['ArrowDown', 'KeyS'],
    boost: ['Space', 'ShiftLeft'],
    horn: ['KeyE', 'KeyH'],
    pause: ['Escape', 'KeyP'],
  },
};

export const ACTION_LABELS: Array<{ action: BindableAction; label: string; hint: string }> = [
  { action: 'left', label: 'Steer Left', hint: 'Baaye mudna' },
  { action: 'right', label: 'Steer Right', hint: 'Daaye mudna' },
  { action: 'throttle', label: 'Gas / Race', hint: 'Speed badhana' },
  { action: 'brake', label: 'Brake / Slow', hint: 'Mod pe slow karna' },
  { action: 'boost', label: 'Chai Nitro', hint: 'Turbo speed burst' },
  { action: 'horn', label: 'Horn / Shove', hint: 'Takkar & parcel chheenna' },
  { action: 'pause', label: 'Pause Menu', hint: 'Game rokna' },
];

const STORAGE_KEY = 'delivery_kalesh_controls_v3';

export function loadControlSettings(): ControlSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('delivery_kalesh_controls_v2');
    if (!raw) return cloneDefaults();
    const parsed = JSON.parse(raw) as Partial<ControlSettings>;
    return {
      playerName:
        typeof parsed.playerName === 'string' && parsed.playerName.trim()
          ? parsed.playerName.trim().slice(0, 18)
          : DEFAULT_CONTROLS.playerName,
      sensitivity:
        typeof parsed.sensitivity === 'number'
          ? Math.min(1.8, Math.max(0.5, parsed.sensitivity))
          : DEFAULT_CONTROLS.sensitivity,
      buttonScale:
        typeof parsed.buttonScale === 'number'
          ? Math.min(1.65, Math.max(0.7, parsed.buttonScale))
          : DEFAULT_CONTROLS.buttonScale,
      voiceMode:
        parsed.voiceMode === 'tts_fallback' || parsed.voiceMode === 'clips_only'
          ? parsed.voiceMode
          : DEFAULT_CONTROLS.voiceMode,
      autoGas: typeof parsed.autoGas === 'boolean' ? parsed.autoGas : DEFAULT_CONTROLS.autoGas,
      invertSteer:
        typeof parsed.invertSteer === 'boolean' ? parsed.invertSteer : DEFAULT_CONTROLS.invertSteer,
      turnAssist:
        typeof parsed.turnAssist === 'boolean' ? parsed.turnAssist : DEFAULT_CONTROLS.turnAssist,
      showTouchControls:
        typeof parsed.showTouchControls === 'boolean'
          ? parsed.showTouchControls
          : DEFAULT_CONTROLS.showTouchControls,
      swapTouchSides:
        typeof parsed.swapTouchSides === 'boolean'
          ? parsed.swapTouchSides
          : DEFAULT_CONTROLS.swapTouchSides,
      keybinds: {
        ...DEFAULT_CONTROLS.keybinds,
        ...(parsed.keybinds ?? {}),
      },
    };
  } catch {
    return cloneDefaults();
  }
}

export function saveControlSettings(settings: ControlSettings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

export function cloneDefaults(): ControlSettings {
  return {
    ...DEFAULT_CONTROLS,
    keybinds: {
      left: [...DEFAULT_CONTROLS.keybinds.left],
      right: [...DEFAULT_CONTROLS.keybinds.right],
      throttle: [...DEFAULT_CONTROLS.keybinds.throttle],
      brake: [...DEFAULT_CONTROLS.keybinds.brake],
      boost: [...DEFAULT_CONTROLS.keybinds.boost],
      horn: [...DEFAULT_CONTROLS.keybinds.horn],
      pause: [...DEFAULT_CONTROLS.keybinds.pause],
    },
  };
}

export function formatKeyCode(code: string): string {
  if (code === 'ArrowLeft') return '←';
  if (code === 'ArrowRight') return '→';
  if (code === 'ArrowUp') return '↑';
  if (code === 'ArrowDown') return '↓';
  if (code === 'Space') return 'Space';
  if (code === 'ShiftLeft') return 'L-Shift';
  if (code === 'ShiftRight') return 'R-Shift';
  if (code === 'ControlLeft') return 'L-Ctrl';
  if (code === 'Escape') return 'Esc';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  return code;
}
