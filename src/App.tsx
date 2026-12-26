import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Flame,
  Megaphone,
  Music,
  Pause,
  Play,
  RotateCcw,
  Settings2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AudioPackModal } from './components/AudioPackModal';
import { ControlsModal } from './components/ControlsModal';
import { DialogueBookModal } from './components/DialogueBookModal';
import { Minimap } from './components/Minimap';
import { kaleshAudio } from './game/audio';
import {
  ControlSettings,
  formatKeyCode,
  loadControlSettings,
  saveControlSettings,
} from './game/controls';
import { DeliveryKaleshEngine } from './game/engine';
import {
  BrandId,
  DELIVERY_BRANDS,
  HudSnapshot,
  MinimapPoint,
  TimeOfDay,
} from './game/types';

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const d = Math.floor((sec % 1) * 10);
  return `${m}:${String(s).padStart(2, '0')}.${d}`;
}

const INITIAL_HUD: HudSnapshot = {
  phase: 'TITLE',
  countdown: 3,
  speedKmh: 0,
  place: 1,
  totalRacers: 5,
  progressPct: 0,
  distanceLeftM: 1800,
  totalDistanceM: 1800,
  nitro: 55,
  leanDanger: 0,
  hasParcel: false,
  parcelHolderName: 'Road Pe!',
  parcelHolderColor: '#facc15',
  crashKind: 'none',
  crashCount: 0,
  stealCount: 0,
  elapsedSec: 0,
  curveWarning: null,
  hornCooldown: 0,
  minimapRacers: [],
  parcelWorldPos: null,
  results: [],
  activeDialogue: null,
  impactFlashKey: 0,
  bestTimeSec: null,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<DeliveryKaleshEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [selectedBrand, setSelectedBrand] = useState<BrandId>('blinkshit');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('day');
  const [musicOn, setMusicOn] = useState(true);
  const [sfxOn, setSfxOn] = useState(true);
  const [showDialogues, setShowDialogues] = useState(false);
  const [showControls, setShowControls] = useState(false);
  const [showAudioPack, setShowAudioPack] = useState(false);
  const [clipCount, setClipCount] = useState(0);
  const [controls, setControls] = useState<ControlSettings>(() => loadControlSettings());

  const [trackMeta, setTrackMeta] = useState<{
    minimapPoints: MinimapPoint[];
    minimapBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
    totalLength: number;
  }>({
    minimapPoints: [],
    minimapBounds: { minX: -20, maxX: 250, minZ: -1850, maxZ: 20 },
    totalLength: 1800,
  });

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new DeliveryKaleshEngine(
      el,
      (snapshot) => setHud(snapshot),
      (meta) => setTrackMeta(meta),
    );
    const initialControls = loadControlSettings();
    engine.setControlSettings(initialControls);
    kaleshAudio.setVoiceMode(initialControls.voiceMode);
    kaleshAudio.initAudioPack().then(() => setClipCount(kaleshAudio.getClipCount()));
    const unsubClips = kaleshAudio.onClipsChanged(() => {
      setClipCount(kaleshAudio.getClipCount());
    });
    engineRef.current = engine;

    return () => {
      unsubClips();
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setControlSettings(controls);
    saveControlSettings(controls);
  }, [controls]);

  useEffect(() => {
    engineRef.current?.setInputBlocked(showControls || showDialogues || showAudioPack);
  }, [showControls, showDialogues, showAudioPack]);

  const handleSelectBrand = (id: BrandId) => {
    setSelectedBrand(id);
    engineRef.current?.setBrand(id);
  };

  const handleSelectTime = (tod: TimeOfDay) => {
    setTimeOfDay(tod);
    engineRef.current?.setTimeOfDay(tod);
  };

  const handleStart = () => {
    engineRef.current?.startRace();
  };

  const handleToggleMusic = () => {
    kaleshAudio.unlock();
    const next = !musicOn;
    setMusicOn(next);
    kaleshAudio.setMusicEnabled(next);
    if (next) kaleshAudio.startMusic();
  };

  const handleToggleSfx = () => {
    kaleshAudio.unlock();
    const next = !sfxOn;
    setSfxOn(next);
    kaleshAudio.setSfxEnabled(next);
  };

  const currentBrand = DELIVERY_BRANDS.find((b) => b.id === selectedBrand) ?? DELIVERY_BRANDS[0];
  const isPlaying = hud.phase === 'PLAYING' || hud.phase === 'COUNTDOWN';
  const showTurnBadge = hud.phase === 'PLAYING' && hud.curveWarning !== null;

  const leftHint = (controls.keybinds.left ?? []).slice(0, 2).map(formatKeyCode).join('/');
  const rightHint = (controls.keybinds.right ?? []).slice(0, 2).map(formatKeyCode).join('/');
  const brakeHint = (controls.keybinds.brake ?? [])[0] ? formatKeyCode(controls.keybinds.brake[0]) : 'S';
  const boostHint = (controls.keybinds.boost ?? [])[0] ? formatKeyCode(controls.keybinds.boost[0]) : 'Space';
  const hornHint = (controls.keybinds.horn ?? [])[0] ? formatKeyCode(controls.keybinds.horn[0]) : 'E';

  const steerBtnSize = Math.round(54 * controls.buttonScale);
  const steerFontSize = Math.round(24 * controls.buttonScale);

  // Touch Steering cluster & Action cluster (resizable + swappable in Controls Settings)
  const steerButtons = (
    <div className="pointer-events-auto flex items-center gap-2">
      <button
        onPointerDown={(e) => {
          e.preventDefault();
          engineRef.current?.setTouchInput('left', true);
        }}
        onPointerUp={() => engineRef.current?.setTouchInput('left', false)}
        onPointerCancel={() => engineRef.current?.setTouchInput('left', false)}
        onPointerLeave={() => engineRef.current?.setTouchInput('left', false)}
        style={{ width: steerBtnSize, height: steerBtnSize, fontSize: steerFontSize }}
        className="flex touch-none items-center justify-center rounded-2xl border-2 border-amber-400/55 bg-[#14120f]/90 font-black text-amber-300 shadow-lg active:scale-95 active:bg-amber-400 active:text-stone-950"
        aria-label="Steer left"
      >
        ←
      </button>
      <button
        onPointerDown={(e) => {
          e.preventDefault();
          engineRef.current?.setTouchInput('right', true);
        }}
        onPointerUp={() => engineRef.current?.setTouchInput('right', false)}
        onPointerCancel={() => engineRef.current?.setTouchInput('right', false)}
        onPointerLeave={() => engineRef.current?.setTouchInput('right', false)}
        style={{ width: steerBtnSize, height: steerBtnSize, fontSize: steerFontSize }}
        className="flex touch-none items-center justify-center rounded-2xl border-2 border-amber-400/55 bg-[#14120f]/90 font-black text-amber-300 shadow-lg active:scale-95 active:bg-amber-400 active:text-stone-950"
        aria-label="Steer right"
      >
        →
      </button>
    </div>
  );

  const actionButtons = (
    <div className="pointer-events-auto flex items-center gap-2">
      <button
        onPointerDown={(e) => {
          e.preventDefault();
          engineRef.current?.setTouchInput('brake', true);
        }}
        onPointerUp={() => engineRef.current?.setTouchInput('brake', false)}
        onPointerCancel={() => engineRef.current?.setTouchInput('brake', false)}
        onPointerLeave={() => engineRef.current?.setTouchInput('brake', false)}
        className="flex h-12 touch-none items-center justify-center rounded-xl border border-red-400/50 bg-[#14120f]/90 px-3 text-xs font-black tracking-wide text-red-300 uppercase active:scale-95 active:bg-red-500 active:text-white"
        title={`Brake (${brakeHint})`}
      >
        Brake
      </button>

      <button
        onClick={() => engineRef.current?.triggerHornButton()}
        className="flex h-12 items-center gap-1.5 rounded-xl border border-white/25 bg-[#14120f]/90 px-3 text-xs font-bold text-amber-300 hover:bg-[#231e19] active:scale-95"
        title={`Horn Shove (${hornHint})`}
      >
        <Megaphone className="h-4 w-4" />
        <span className="hidden sm:inline">Horn ({hornHint})</span>
      </button>

      <button
        onPointerDown={(e) => {
          e.preventDefault();
          engineRef.current?.setTouchInput('boost', true);
        }}
        onPointerUp={() => engineRef.current?.setTouchInput('boost', false)}
        onPointerCancel={() => engineRef.current?.setTouchInput('boost', false)}
        onPointerLeave={() => engineRef.current?.setTouchInput('boost', false)}
        className="flex h-12 touch-none items-center gap-1.5 rounded-xl border-2 border-stone-950 bg-amber-400 px-3.5 text-xs font-black text-stone-950 uppercase shadow active:scale-95"
        title={`Chai Boost (${boostHint})`}
      >
        <Flame className="h-4 w-4" />
        <span>Boost</span>
      </button>
    </div>
  );

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#181512]">
      {/* Isolated WebGL Canvas Container */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Brief impact flash on heavy crash launch */}
      {hud.impactFlashKey > 0 && (
        <div
          key={hud.impactFlashKey}
          className="animate-flash-impact pointer-events-none fixed inset-0 z-10 bg-amber-300"
        />
      )}

      {/* ─── TOP-RIGHT AUDIO, CONTROLS & PAUSE BUTTONS ─── */}
      <div className="fixed top-4 right-4 z-30 flex items-center gap-2">
        <button
          onClick={() => setShowControls(true)}
          className="flex h-10 items-center gap-1.5 rounded-lg border border-amber-400/50 bg-[#14120f]/90 px-2.5 text-xs font-bold text-amber-300 hover:bg-[#221d18]"
          title="Controls & Settings"
          aria-label="Controls and Settings"
        >
          <Settings2 className="h-4 w-4" />
          <span className="hidden sm:inline">Controls</span>
        </button>

        <button
          onClick={handleToggleMusic}
          className={`flex h-10 w-10 items-center justify-center rounded-lg border transition-colors ${
            musicOn
              ? 'border-amber-400/50 bg-[#14120f]/90 text-amber-400 hover:bg-[#221d18]'
              : 'border-white/15 bg-[#14120f]/80 text-stone-400 hover:text-white'
          }`}
          title={musicOn ? 'Mute Song' : 'Play Song'}
          aria-label={musicOn ? 'Mute Song' : 'Play Song'}
        >
          <Music className="h-4 w-4" />
        </button>

        <button
          onClick={handleToggleSfx}
          className={`flex h-10 w-10 items-center justify-center rounded-lg border transition-colors ${
            sfxOn
              ? 'border-amber-400/50 bg-[#14120f]/90 text-amber-400 hover:bg-[#221d18]'
              : 'border-white/15 bg-[#14120f]/80 text-stone-400 hover:text-white'
          }`}
          title={sfxOn ? 'Mute Voices & SFX' : 'Unmute Voices & SFX'}
          aria-label={sfxOn ? 'Mute Voices & SFX' : 'Unmute Voices & SFX'}
        >
          {sfxOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
        </button>

        {hud.phase === 'PLAYING' && (
          <button
            onClick={() => engineRef.current?.togglePause()}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/20 bg-[#14120f]/90 text-white hover:bg-[#24201b]"
            title="Pause"
            aria-label="Pause"
          >
            <Pause className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* ─── TITLE SCREEN OVER LIVE 3D WORLD ─── */}
      {hud.phase === 'TITLE' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-5 sm:p-8">
          <div className="pointer-events-none fixed inset-x-0 top-0 h-56 bg-gradient-to-b from-black/65 via-black/25 to-transparent" />
          <div className="pointer-events-none fixed inset-x-0 bottom-0 h-64 bg-gradient-to-t from-black/85 via-black/40 to-transparent" />

          {/* Bespoke Street-Poster Title Lockup + Rajdev Edition Credit */}
          <div className="relative z-10 flex flex-col items-start gap-2">
            <svg
              viewBox="0 0 420 112"
              className="h-20 w-auto drop-shadow-[0_6px_18px_rgba(0,0,0,0.65)] sm:h-24"
              aria-label="Delivery Kalesh"
            >
              <g transform="skewX(-8)">
                <rect x="18" y="10" width="388" height="44" rx="4" fill="#facc15" />
                <text
                  x="212"
                  y="42"
                  textAnchor="middle"
                  fill="#18181b"
                  fontFamily="Barlow Condensed, sans-serif"
                  fontWeight="900"
                  fontSize="38"
                  letterSpacing="3"
                >
                  DELIVERY
                </text>
                <rect x="34" y="54" width="356" height="48" rx="4" fill="#dc2626" />
                <text
                  x="212"
                  y="90"
                  textAnchor="middle"
                  fill="#fef9c3"
                  fontFamily="Barlow Condensed, sans-serif"
                  fontWeight="900"
                  fontSize="44"
                  letterSpacing="4"
                >
                  KALESH
                </text>
              </g>
            </svg>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-amber-100 drop-shadow sm:text-sm">
              <span className="font-bold text-amber-300">By Rajdev</span>
              <span aria-hidden="true">·</span>
              <span>One Parcel, Full Kalesh</span>
              <span aria-hidden="true">·</span>
              <span>30 Babu Bhaiya &amp; Desi Dialogues</span>
            </div>
          </div>

          {/* Bottom Launch Dock */}
          <div className="pointer-events-auto relative z-10 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex flex-col gap-2.5">
              {/* Parody Brand Selector */}
              <div className="flex flex-wrap items-center gap-1.5">
                {DELIVERY_BRANDS.map((b) => {
                  const active = b.id === selectedBrand;
                  return (
                    <button
                      key={b.id}
                      onClick={() => handleSelectBrand(b.id)}
                      className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-bold transition-transform active:scale-95 ${
                        active
                          ? 'scale-[1.03] border-white bg-[#171411] text-white shadow-lg'
                          : 'border-white/20 bg-[#171411]/80 text-stone-300 hover:border-white/50 hover:text-white'
                      }`}
                    >
                      <span
                        className="h-3 w-3 rounded-sm border border-black/40"
                        style={{ backgroundColor: b.primary }}
                      />
                      <span className="whitespace-nowrap">{b.name}</span>
                    </button>
                  );
                })}
              </div>

              {/* Time of Day + Dialogues + Custom Controls */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex rounded-lg border border-white/15 bg-[#171411]/85 p-0.5">
                  <button
                    onClick={() => handleSelectTime('day')}
                    className={`rounded-md px-3 py-1 text-xs font-bold transition-colors ${
                      timeOfDay === 'day'
                        ? 'bg-amber-400 text-stone-950'
                        : 'text-stone-300 hover:text-white'
                    }`}
                  >
                    Silicon Loop · Day
                  </button>
                  <button
                    onClick={() => handleSelectTime('night')}
                    className={`rounded-md px-3 py-1 text-xs font-bold transition-colors ${
                      timeOfDay === 'night'
                        ? 'bg-indigo-500 text-white'
                        : 'text-stone-300 hover:text-white'
                    }`}
                  >
                    Silk Board · Night
                  </button>
                </div>

                <button
                  onClick={() => setShowAudioPack(true)}
                  className="flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-400/15 px-3 py-1.5 text-xs font-bold text-amber-300 hover:bg-amber-400/25"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Audio Clips ({clipCount}/250)</span>
                </button>

                <button
                  onClick={() => setShowDialogues(true)}
                  className="flex items-center gap-1.5 rounded-lg border border-white/20 bg-[#171411]/85 px-3 py-1.5 text-xs font-bold text-stone-200 hover:border-amber-400/60 hover:bg-[#241f1a]"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>Text Lines</span>
                </button>

                <button
                  onClick={() => setShowControls(true)}
                  className="flex items-center gap-1.5 rounded-lg border border-white/20 bg-[#171411]/85 px-3 py-1.5 text-xs font-bold text-stone-100 hover:border-amber-400/60 hover:bg-[#241f1a]"
                >
                  <Settings2 className="h-3.5 w-3.5" />
                  <span>Set Controls</span>
                </button>

                <span className="hidden text-xs text-stone-300 lg:inline">
                  {currentBrand.name}: {currentBrand.tagline}
                </span>
              </div>
            </div>

            {/* Primary Start CTA + Dynamic Control Hint */}
            <div className="flex flex-col items-stretch gap-2 sm:items-end">
              <button
                onClick={handleStart}
                className="font-display flex items-center justify-center gap-2 rounded-xl border-2 border-stone-950 bg-amber-400 px-9 py-3.5 text-2xl font-black tracking-wider text-stone-950 uppercase shadow-[0_6px_0_#18181b] transition-transform hover:bg-amber-300 active:translate-y-0.5 active:shadow-[0_3px_0_#18181b]"
              >
                <Play className="h-6 w-6 fill-current" />
                <span>Start Race</span>
              </button>
              <div className="text-center text-[11px] font-medium text-stone-200/90 sm:text-right">
                {leftHint} / {rightHint} Steer · {brakeHint} Brake · {boostHint} Boost · {hornHint} Horn
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── COUNTDOWN OVERLAY ─── */}
      {hud.phase === 'COUNTDOWN' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center">
          <div className="font-display text-8xl font-black tracking-wider text-amber-400 drop-shadow-[0_8px_0_#18181b] sm:text-9xl">
            {hud.countdown > 0 ? hud.countdown : 'BHAGO!'}
          </div>
        </div>
      )}

      {/* ─── ACTIVE IN-GAME PERIMETER HUD ─── */}
      {isPlaying && (
        <div className="pointer-events-none fixed inset-0 z-20">
          {/* Top-Left Compact Rank, Rider Name (Rajdev) & Parcel Status */}
          <div className="fixed top-4 left-4 flex flex-col gap-2">
            <div className="flex items-baseline gap-3 rounded-xl border border-amber-400/35 bg-[#12100e]/85 px-3.5 py-2 shadow-lg">
              <div className="font-display text-4xl font-black leading-none text-amber-400 tabular-nums">
                #{hud.place}
                <span className="text-lg font-bold text-stone-400">/{hud.totalRacers}</span>
              </div>
              <div className="flex flex-col leading-tight">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-extrabold text-amber-300">{controls.playerName}</span>
                  <span className="font-mono-num text-xs font-bold text-white">
                    {formatTime(hud.elapsedSec)}
                  </span>
                </div>
                <span className="text-[11px] font-medium text-stone-400">
                  Crashes {hud.crashCount} · Steals {hud.stealCount}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-lg border border-white/15 bg-[#12100e]/85 px-3 py-1.5 text-xs font-bold shadow">
              <span
                className="h-3 w-3 rounded-sm border border-black/40"
                style={{ backgroundColor: hud.parcelHolderColor }}
              />
              <span className="text-stone-400">Parcel:</span>
              <span className={hud.hasParcel ? 'text-amber-300' : 'text-white'}>
                {hud.hasParcel ? `${controls.playerName} LE KE BHAG!` : hud.parcelHolderName}
              </span>
            </div>
          </div>

          {/* Sharp Turn Warning Chevron */}
          {showTurnBadge && (
            <div className="fixed top-20 left-1/2 -translate-x-1/2">
              <div className="font-display flex items-center gap-2 rounded-lg border-2 border-stone-950 bg-amber-400 px-3.5 py-1 text-lg font-black tracking-wide text-stone-950 uppercase shadow-lg">
                <span>{hud.curveWarning === 'left' ? '← TEZ LEFT MOD' : 'TEZ RIGHT MOD →'}</span>
              </div>
            </div>
          )}

          {/* Side Mini-Map (Right side below audio buttons) */}
          <div className="fixed top-16 right-4 hidden sm:block">
            <Minimap
              points={trackMeta.minimapPoints}
              bounds={trackMeta.minimapBounds}
              racers={hud.minimapRacers}
              parcelWorldPos={hud.parcelWorldPos}
              distanceLeftM={hud.distanceLeftM}
              progressPct={hud.progressPct}
            />
          </div>

          {/* Comic Speech Bubble for all 30 Dialogues */}
          {hud.activeDialogue && (
            <div
              key={hud.activeDialogue.key}
              className="animate-bubble-pop fixed top-32 left-1/2 z-30 max-w-[90vw] sm:max-w-md"
            >
              <div className="relative rounded-2xl border-2 border-stone-950 bg-[#fffbeb] px-4 py-2.5 text-stone-950 shadow-[0_6px_0_#18181b]">
                <div className="mb-0.5 flex items-center gap-2 text-[10px] font-black tracking-wider uppercase">
                  <span
                    className="rounded px-1.5 py-0.5 text-stone-950"
                    style={{ backgroundColor: hud.activeDialogue.color }}
                  >
                    {hud.activeDialogue.eventTag}
                  </span>
                  <span className="text-stone-500">
                    #{String(hud.activeDialogue.entry.id).padStart(2, '0')} · {hud.activeDialogue.entry.speaker}
                  </span>
                </div>
                <p className="font-display text-xl font-extrabold leading-tight sm:text-2xl">
                  “{hud.activeDialogue.entry.text}”
                </p>
              </div>
            </div>
          )}

          {/* Bottom-Left: Speedometer / Chai Nitro (dynamically rises above resizable buttons!) */}
          <div
            className="fixed left-4 flex flex-col gap-1.5"
            style={{
              bottom:
                controls.showTouchControls && !controls.swapTouchSides
                  ? `${steerBtnSize + 28}px`
                  : '16px',
            }}
          >
            {hud.leanDanger > 0.25 && (
              <div className="rounded-md bg-red-600 px-2.5 py-1 text-[11px] font-black tracking-wider text-white uppercase shadow">
                Brake! Slip hone wala hai ({Math.round(hud.leanDanger * 100)}%)
              </div>
            )}

            <div className="flex items-end gap-3 rounded-xl border border-white/15 bg-[#12100e]/85 px-3.5 py-2 shadow-lg">
              <div className="flex items-baseline gap-1">
                <span className="font-mono-num text-3xl font-bold leading-none text-white sm:text-4xl">
                  {hud.speedKmh}
                </span>
                <span className="text-[11px] font-bold text-stone-400">KM/H</span>
              </div>

              <div className="flex w-28 flex-col gap-1 sm:w-32">
                <div className="flex items-center justify-between text-[10px] font-bold text-amber-300 uppercase">
                  <span className="flex items-center gap-1">
                    <Flame className="h-3 w-3" /> Chai Nitro
                  </span>
                  <span className="font-mono-num text-white">{hud.nitro}%</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full bg-gradient-to-r from-orange-500 to-amber-300 transition-[width] duration-75"
                    style={{ width: `${hud.nitro}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Left & Right Interactive Touch / Steering Controls (Swappable!) */}
          <div className="fixed right-4 bottom-4 left-4 flex items-end justify-between">
            <div>
              {controls.showTouchControls
                ? controls.swapTouchSides
                  ? actionButtons
                  : steerButtons
                : !controls.swapTouchSides
                  ? null
                  : actionButtons}
            </div>
            <div>
              {controls.showTouchControls
                ? controls.swapTouchSides
                  ? steerButtons
                  : actionButtons
                : actionButtons}
            </div>
          </div>
        </div>
      )}

      {/* ─── PAUSE MODAL ─── */}
      {hud.phase === 'PAUSED' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-amber-400/40 bg-[#171411] p-6 text-center shadow-2xl">
            <h2 className="font-display text-4xl font-black tracking-wide text-amber-400 uppercase">
              Paused
            </h2>
            <p className="mt-1 text-xs text-stone-400">
              {controls.playerName} · {hud.distanceLeftM}m left · #{hud.place}/{hud.totalRacers}
            </p>
            <div className="mt-5 flex flex-col gap-2.5">
              <button
                onClick={() => engineRef.current?.togglePause()}
                className="font-display rounded-xl bg-amber-400 py-3 text-xl font-black text-stone-950 uppercase hover:bg-amber-300"
              >
                Resume Race
              </button>
              <button
                onClick={() => setShowAudioPack(true)}
                className="flex items-center justify-center gap-2 rounded-xl border border-amber-400/40 bg-amber-400/10 py-2.5 text-sm font-bold text-amber-300 hover:bg-amber-400/20"
              >
                <Upload className="h-4 w-4" /> Audio Clips ({clipCount}/250)
              </button>
              <button
                onClick={() => setShowControls(true)}
                className="flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 py-2.5 text-sm font-bold text-white hover:bg-white/10"
              >
                <Settings2 className="h-4 w-4" /> Controls &amp; Keys
              </button>
              <button
                onClick={() => setShowDialogues(true)}
                className="flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 py-2.5 text-sm font-bold text-amber-300 hover:bg-white/10"
              >
                <BookOpen className="h-4 w-4" /> View 30 Dialogues
              </button>
              <button
                onClick={handleStart}
                className="rounded-xl border border-white/15 bg-white/5 py-2.5 text-sm font-bold text-white hover:bg-white/10"
              >
                Restart Race
              </button>
              <button
                onClick={() => engineRef.current?.goToTitle()}
                className="rounded-xl py-2 text-xs font-semibold text-stone-400 hover:text-white"
              >
                Back to Title
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── FINISH / LEADERBOARD MODAL ─── */}
      {hud.phase === 'FINISHED' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl border border-amber-400/45 bg-[#171411] p-6 shadow-2xl">
            <div className="text-center">
              <h2 className="font-display text-5xl font-black tracking-wide text-amber-400 uppercase">
                {hud.place === 1 ? `${controls.playerName} Jeet Gaya!` : `Finished #${hud.place}`}
              </h2>
              <p className="mt-1 text-sm text-stone-300">
                Time <span className="font-mono-num font-bold text-white">{formatTime(hud.elapsedSec)}</span>
                {hud.bestTimeSec !== null && (
                  <>
                    {' '}· Best <span className="font-mono-num font-bold text-amber-300">{formatTime(hud.bestTimeSec)}</span>
                  </>
                )}
              </p>
              {hud.activeDialogue && (
                <p className="mt-2 rounded-lg bg-amber-400/15 px-3 py-1.5 text-sm font-bold text-amber-200">
                  “{hud.activeDialogue.entry.text}”
                </p>
              )}
            </div>

            <div className="mt-4 flex flex-col gap-1.5">
              {hud.results.map((r) => (
                <div
                  key={r.id}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 text-sm ${
                    r.isPlayer
                      ? 'border-amber-400 bg-amber-400/15 font-bold text-white'
                      : 'border-white/10 bg-[#211d18] text-stone-300'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono-num w-6 text-amber-400">#{r.place}</span>
                    <span
                      className="h-3 w-3 rounded-sm"
                      style={{ backgroundColor: r.color }}
                    />
                    <span>{r.name}</span>
                    {r.deliveredParcel && (
                      <span className="text-[11px] font-bold text-amber-300">Parcel</span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-xs">
                    <span className="text-stone-400">{r.crashes} falls</span>
                    <span className="font-mono-num text-white">{formatTime(r.finishTime)}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-5 flex gap-2.5">
              <button
                onClick={handleStart}
                className="font-display flex flex-1 items-center justify-center gap-2 rounded-xl bg-amber-400 py-3 text-xl font-black text-stone-950 uppercase hover:bg-amber-300"
              >
                <RotateCcw className="h-5 w-5" /> Race Again
              </button>
              <button
                onClick={() => engineRef.current?.goToTitle()}
                className="rounded-xl border border-white/20 bg-white/5 px-4 text-sm font-bold text-stone-200 hover:bg-white/10"
              >
                Menu
              </button>
            </div>
            <p className="mt-3 text-center text-[11px] text-stone-500">
              Delivery Kalesh · Created by Rajdev
            </p>
          </div>
        </div>
      )}

      {/* 30 Dialogues Reference & Preview Modal */}
      {showDialogues && <DialogueBookModal onClose={() => setShowDialogues(false)} />}

      {/* Custom Controls & Keybindings Modal */}
      {showControls && (
        <ControlsModal
          settings={controls}
          onChange={setControls}
          onClose={() => setShowControls(false)}
        />
      )}

      {/* 250-Slot Auto-Detect Audio Pack Uploader Modal */}
      {showAudioPack && <AudioPackModal onClose={() => setShowAudioPack(false)} />}
    </div>
  );
}
