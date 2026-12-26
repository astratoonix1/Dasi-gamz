import { useEffect, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import {
  ACTION_LABELS,
  BindableAction,
  cloneDefaults,
  ControlSettings,
  formatKeyCode,
} from '../game/controls';

interface ControlsModalProps {
  settings: ControlSettings;
  onChange: (next: ControlSettings) => void;
  onClose: () => void;
}

export function ControlsModal({ settings, onChange, onClose }: ControlsModalProps) {
  const [rebinding, setRebinding] = useState<BindableAction | null>(null);

  useEffect(() => {
    if (!rebinding) return;
    const handleKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape' && rebinding !== 'pause') {
        setRebinding(null);
        return;
      }
      const existing = settings.keybinds[rebinding] ?? [];
      const nextBinds = [e.code, ...existing.filter((c) => c !== e.code)].slice(0, 2);
      onChange({
        ...settings,
        keybinds: {
          ...settings.keybinds,
          [rebinding]: nextBinds,
        },
      });
      setRebinding(null);
    };
    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [rebinding, settings, onChange]);

  const toggle = (key: 'autoGas' | 'invertSteer' | 'turnAssist' | 'showTouchControls' | 'swapTouchSides') => {
    onChange({ ...settings, [key]: !settings[key] });
  };

  const previewPx = Math.round(52 * settings.buttonScale);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-amber-400/40 bg-[#171411] text-[#faf6ef] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div>
            <h2 className="font-display text-2xl font-extrabold tracking-wide text-amber-400 uppercase">
              Controls &amp; Settings
            </h2>
            <p className="text-xs text-stone-400">
              Button size, sensitivity, voice mode aur keys apne hisaab se set karo
            </p>
          </div>
          <button
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-stone-200 hover:bg-white/15"
            aria-label="Close controls"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="kalesh-scroll flex flex-col gap-5 overflow-y-auto p-5">
          {/* Rider Name */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="rider-name-input" className="text-xs font-bold tracking-wider text-amber-300 uppercase">
              Rider Name
            </label>
            <input
              id="rider-name-input"
              type="text"
              maxLength={18}
              value={settings.playerName}
              onChange={(e) =>
                onChange({ ...settings, playerName: e.target.value || 'Rajdev' })
              }
              className="rounded-lg border border-white/20 bg-[#221d18] px-3 py-2 text-sm font-bold text-white outline-none focus:border-amber-400"
              placeholder="Rajdev"
            />
          </div>

          {/* Left/Right Button Size Slider + Live Visual Preview */}
          <div className="flex flex-col gap-2 rounded-xl border border-amber-400/25 bg-[#1f1b17] p-3.5">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="tracking-wider text-amber-300 uppercase">
                Left / Right Button Size
              </span>
              <span className="font-mono-num text-white">
                {Math.round(settings.buttonScale * 100)}% ({previewPx}px)
              </span>
            </div>
            <input
              type="range"
              min={0.7}
              max={1.65}
              step={0.05}
              value={settings.buttonScale}
              onChange={(e) => onChange({ ...settings, buttonScale: parseFloat(e.target.value) })}
              className="h-2 w-full cursor-pointer appearance-none rounded-full bg-white/15 accent-amber-400"
            />
            <div className="flex justify-between text-[11px] text-stone-400">
              <span>Chhota (70%)</span>
              <span>Normal (100%)</span>
              <span>Bada (165%)</span>
            </div>
            {/* Live preview */}
            <div className="mt-1 flex items-center justify-center gap-3 rounded-lg bg-[#12100d] py-3">
              <div
                className="flex items-center justify-center rounded-2xl border-2 border-amber-400/60 bg-[#181512] font-black text-amber-300"
                style={{ width: previewPx, height: previewPx, fontSize: Math.round(22 * settings.buttonScale) }}
              >
                ←
              </div>
              <div
                className="flex items-center justify-center rounded-2xl border-2 border-amber-400/60 bg-[#181512] font-black text-amber-300"
                style={{ width: previewPx, height: previewPx, fontSize: Math.round(22 * settings.buttonScale) }}
              >
                →
              </div>
            </div>
          </div>

          {/* Dialogue Voice Mode (Solves robotic sound!) */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-bold tracking-wider text-amber-300 uppercase">
              Dialogue Voice Mode (Robotic Sound Fix)
            </span>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                onClick={() => onChange({ ...settings, voiceMode: 'clips_only' })}
                className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${
                  settings.voiceMode === 'clips_only'
                    ? 'border-amber-400 bg-amber-400/15'
                    : 'border-white/10 bg-[#201c18] hover:border-white/25'
                }`}
              >
                <div className="text-xs font-bold text-white">Real Clips Only (Recommended)</div>
                <div className="text-[11px] text-stone-400">
                  Sirf upload kiye MP3 + clean pop (no robot voice!)
                </div>
              </button>
              <button
                onClick={() => onChange({ ...settings, voiceMode: 'tts_fallback' })}
                className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${
                  settings.voiceMode === 'tts_fallback'
                    ? 'border-amber-400 bg-amber-400/15'
                    : 'border-white/10 bg-[#201c18] hover:border-white/25'
                }`}
              >
                <div className="text-xs font-bold text-white">Browser Voice Fallback</div>
                <div className="text-[11px] text-stone-400">
                  Clip na ho toh browser TTS se bolega
                </div>
              </button>
            </div>
          </div>

          {/* Steering Sensitivity Slider */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="tracking-wider text-amber-300 uppercase">
                Steering Sensitivity
              </span>
              <span className="font-mono-num text-white">{settings.sensitivity.toFixed(2)}×</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={1.8}
              step={0.05}
              value={settings.sensitivity}
              onChange={(e) => onChange({ ...settings, sensitivity: parseFloat(e.target.value) })}
              className="h-2 w-full cursor-pointer appearance-none rounded-full bg-white/15 accent-amber-400"
            />
            <div className="flex justify-between text-[11px] text-stone-400">
              <span>Smooth (0.5×)</span>
              <span>Balanced (1.15×)</span>
              <span>Fast (1.8×)</span>
            </div>
          </div>

          {/* Toggle switches */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {[
              {
                key: 'autoGas' as const,
                title: 'Auto-Gas (Auto Race)',
                desc: 'Sirf Left/Right aur Brake dabao',
              },
              {
                key: 'turnAssist' as const,
                title: 'Turn Assist (Anti-Skid)',
                desc: 'Mod pe kam fisal ke girega',
              },
              {
                key: 'showTouchControls' as const,
                title: 'Show Left / Right Buttons',
                desc: 'Desktop & mobile dono pe dikhega',
              },
              {
                key: 'swapTouchSides' as const,
                title: 'Swap Button Sides',
                desc: 'Left/Right arrows right side pe',
              },
              {
                key: 'invertSteer' as const,
                title: 'Invert Left / Right',
                desc: 'Ulta steering mode',
              },
            ].map((item) => {
              const active = settings[item.key];
              return (
                <button
                  key={item.key}
                  onClick={() => toggle(item.key)}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                    active
                      ? 'border-amber-400/70 bg-amber-400/12'
                      : 'border-white/10 bg-[#201c18] hover:border-white/25'
                  }`}
                >
                  <div>
                    <div className="text-xs font-bold text-white">{item.title}</div>
                    <div className="text-[11px] text-stone-400">{item.desc}</div>
                  </div>
                  <span
                    className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-black uppercase ${
                      active ? 'bg-amber-400 text-stone-950' : 'bg-white/10 text-stone-400'
                    }`}
                  >
                    {active ? 'ON' : 'OFF'}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Rebindable Keyboard Keys */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold tracking-wider text-amber-300 uppercase">
                Custom Keyboard Keys (Click to change)
              </span>
              {rebinding && (
                <span className="text-xs font-bold text-emerald-400">
                  Press any key now…
                </span>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              {ACTION_LABELS.map(({ action, label, hint }) => {
                const isWaiting = rebinding === action;
                const keys = settings.keybinds[action] ?? [];
                return (
                  <div
                    key={action}
                    className="flex items-center justify-between rounded-lg border border-white/10 bg-[#201c18] px-3 py-2"
                  >
                    <div>
                      <div className="text-xs font-bold text-white">{label}</div>
                      <div className="text-[11px] text-stone-400">{hint}</div>
                    </div>
                    <button
                      onClick={() => setRebinding(isWaiting ? null : action)}
                      className={`min-w-[110px] rounded-md border px-2.5 py-1.5 text-center font-mono-num text-xs font-bold transition-colors ${
                        isWaiting
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                          : 'border-white/20 bg-[#14120f] text-amber-300 hover:border-amber-400'
                      }`}
                    >
                      {isWaiting
                        ? 'Press Key…'
                        : keys.map((k) => formatKeyCode(k)).join(' / ')}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-white/10 bg-[#12100d] px-5 py-3">
          <button
            onClick={() => onChange(cloneDefaults())}
            className="flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-bold text-stone-300 hover:bg-white/10"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset Default
          </button>
          <button
            onClick={onClose}
            className="font-display rounded-lg bg-amber-400 px-6 py-1.5 text-base font-black text-stone-950 uppercase hover:bg-amber-300"
          >
            Save &amp; Close
          </button>
        </div>
      </div>
    </div>
  );
}
