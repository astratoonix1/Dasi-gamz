import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Music, Play, Trash2, Upload, X } from 'lucide-react';
import { kaleshAudio } from '../game/audio';
import {
  ALL_250_SLOTS,
  AUDIO_CATEGORIES,
  AudioCategory,
  TOTAL_AUDIO_SLOTS,
} from '../game/audioSlots';
import { ClipMeta } from '../game/clipStore';

interface AudioPackModalProps {
  onClose: () => void;
}

export function AudioPackModal({ onClose }: AudioPackModalProps) {
  const [clips, setClips] = useState<ClipMeta[]>(() => kaleshAudio.getClipsSnapshot());
  const [selectedCat, setSelectedCat] = useState<AudioCategory>('auto_hit');
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const bulkInputRef = useRef<HTMLInputElement | null>(null);
  const songInputRef = useRef<HTMLInputElement | null>(null);
  const slotInputRef = useRef<HTMLInputElement | null>(null);
  const pendingSlotRef = useRef<string | null>(null);

  useEffect(() => {
    kaleshAudio.initAudioPack().then(() => setClips(kaleshAudio.getClipsSnapshot()));
    const unsub = kaleshAudio.onClipsChanged(() => {
      setClips(kaleshAudio.getClipsSnapshot());
    });
    return () => {
      unsub();
    };
  }, []);

  const clipMap = new Map<string, ClipMeta>();
  clips.forEach((c) => clipMap.set(c.slotKey, c));
  const songClip = clipMap.get('song');
  const totalUploaded = clips.filter((c) => c.category !== 'song').length;

  const handleBulkFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const res = await kaleshAudio.uploadFiles(files);
    if (res.unmatched.length > 0) {
      setStatusMsg(
        `Added ${res.added.length} clips. Rename unmatched: ${res.unmatched.slice(0, 3).join(', ')} (use auto_01.mp3, bus_01.mp3, cow_01.mp3, fall_01.mp3, turn_01.mp3, etc.)`,
      );
    } else {
      setStatusMsg(`Auto-detected & saved ${res.added.length} audio clip(s)!`);
    }
    if (bulkInputRef.current) bulkInputRef.current.value = '';
  };

  const handleSongFile = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    await kaleshAudio.uploadFileToSlot(files[0], 'song');
    setStatusMsg(`Background song set: ${files[0].name}`);
    if (songInputRef.current) songInputRef.current.value = '';
  };

  const handleSingleSlotFile = async (files: FileList | null) => {
    if (!files || files.length === 0 || !pendingSlotRef.current) return;
    const slotKey = pendingSlotRef.current;
    await kaleshAudio.uploadFileToSlot(files[0], slotKey);
    setStatusMsg(`Uploaded ${files[0].name} → ${slotKey}.mp3`);
    pendingSlotRef.current = null;
    if (slotInputRef.current) slotInputRef.current.value = '';
  };

  const handleCopyManifest = () => {
    const manifest = {
      version: 1,
      song: songClip ? songClip.fileName : '',
      clips: clips
        .filter((c) => c.category !== 'song')
        .sort((a, b) => a.globalId - b.globalId)
        .map((c) => `${c.slotKey}.mp3`),
    };
    navigator.clipboard?.writeText(JSON.stringify(manifest, null, 2)).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const activeCategorySpec =
    AUDIO_CATEGORIES.find((c) => c.id === selectedCat) ?? AUDIO_CATEGORIES[0];
  const visibleSlots = ALL_250_SLOTS.filter((s) => s.category === selectedCat);

  const countForCat = (cat: AudioCategory) =>
    clips.filter((c) => c.category === cat).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-amber-400/40 bg-[#171411] text-[#faf6ef] shadow-2xl">
        {/* Hidden File Inputs */}
        <input
          ref={bulkInputRef}
          type="file"
          multiple
          accept="audio/*"
          className="hidden"
          onChange={(e) => handleBulkFiles(e.target.files)}
        />
        <input
          ref={songInputRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={(e) => handleSongFile(e.target.files)}
        />
        <input
          ref={slotInputRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={(e) => handleSingleSlotFile(e.target.files)}
        />

        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div>
            <h2 className="font-display text-2xl font-extrabold tracking-wide text-amber-400 uppercase">
              250 Audio Clip Manager (Auto-Detect)
            </h2>
            <p className="text-xs text-stone-400">
              Uploaded: <span className="font-mono-num font-bold text-white">{totalUploaded} / {TOTAL_AUDIO_SLOTS}</span>
              {' '}· File name se automatic detect hota hai (jaise{' '}
              <span className="font-mono-num text-amber-200">auto_01.mp3</span>,{' '}
              <span className="font-mono-num text-amber-200">bus_01.mp3</span>,{' '}
              <span className="font-mono-num text-amber-200">cow_01.mp3</span>,{' '}
              <span className="font-mono-num text-amber-200">turn_01.mp3</span>,{' '}
              <span className="font-mono-num text-amber-200">fall_01.mp3</span>)
            </p>
          </div>
          <button
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-stone-200 hover:bg-white/15"
            aria-label="Close audio pack manager"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Upload Actions Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#12100d] px-5 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => bulkInputRef.current?.click()}
              className="flex items-center gap-2 rounded-lg bg-amber-400 px-3.5 py-2 text-xs font-black text-stone-950 uppercase hover:bg-amber-300"
            >
              <Upload className="h-4 w-4" />
              Upload Multiple Clips (Auto-Detect)
            </button>

            <button
              onClick={() => songInputRef.current?.click()}
              className="flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/5 px-3 py-2 text-xs font-bold text-white hover:bg-white/10"
            >
              <Music className="h-4 w-4 text-amber-300" />
              {songClip ? `Song: ${songClip.fileName}` : 'Upload song.mp3'}
            </button>
            {songClip && (
              <button
                onClick={() => kaleshAudio.removeClip('song')}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-red-400/30 text-red-300 hover:bg-red-500/15"
                title="Remove custom song"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleCopyManifest}
              className="flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-2 text-xs font-bold text-amber-300 hover:bg-white/10"
              title="Copy JSON for public/audio/manifest.json on GitHub Pages"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied!' : 'Copy manifest.json'}
            </button>
            {totalUploaded > 0 && (
              <button
                onClick={() => kaleshAudio.clearUploadedClips()}
                className="rounded-lg border border-red-400/35 px-2.5 py-2 text-xs font-bold text-red-300 hover:bg-red-500/15"
              >
                Clear All
              </button>
            )}
          </div>
        </div>

        {/* Status Toast */}
        {statusMsg && (
          <div className="border-b border-emerald-500/20 bg-emerald-500/10 px-5 py-2 text-xs font-semibold text-emerald-300">
            {statusMsg}
          </div>
        )}

        {/* 10 Event Category Tabs (25 slots each = 250 total) */}
        <div className="flex flex-wrap gap-1.5 border-b border-white/10 bg-[#161310] px-5 py-2.5">
          {AUDIO_CATEGORIES.map((cat) => {
            const count = countForCat(cat.id);
            const active = selectedCat === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => setSelectedCat(cat.id)}
                className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-bold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-amber-400 text-stone-950'
                    : 'bg-white/5 text-stone-300 hover:bg-white/10'
                }`}
              >
                <span>{cat.label}</span>
                <span
                  className={`font-mono-num rounded px-1 text-[10px] ${
                    active ? 'bg-black/20 text-stone-950' : count > 0 ? 'bg-emerald-500/25 text-emerald-300' : 'text-stone-500'
                  }`}
                >
                  {count}/25
                </span>
              </button>
            );
          })}
        </div>

        {/* Active Category Description */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#1c1814] px-5 py-2 text-xs">
          <div>
            <span className="font-bold text-white">{activeCategorySpec.label}</span>
            <span className="mx-2 text-stone-500">·</span>
            <span className="text-stone-300">{activeCategorySpec.hinglishDesc}</span>
          </div>
          <span className="font-mono-num text-amber-300">
            Auto-detect names: {activeCategorySpec.aliases.slice(0, 3).map((a) => `${a}_01.mp3`).join(', ')}
          </span>
        </div>

        {/* 25 Slots Grid for Selected Category */}
        <div className="kalesh-scroll grid grid-cols-1 gap-2 overflow-y-auto p-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibleSlots.map((slot) => {
            const slotKey = slot.fileName.replace(/\.mp3$/, '');
            const existing = clipMap.get(slotKey);
            return (
              <div
                key={slotKey}
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 ${
                  existing
                    ? 'border-emerald-400/45 bg-emerald-500/10'
                    : 'border-white/10 bg-[#201c18]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-[11px]">
                    <span className="font-mono-num font-bold text-amber-400">
                      #{String(slot.globalId).padStart(3, '0')}
                    </span>
                    <span className="font-mono-num font-bold text-white">{slot.fileName}</span>
                  </div>
                  <div className="truncate text-[11px] text-stone-400">
                    {existing ? `${existing.fileName} (${existing.source})` : 'Empty slot — click Upload'}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  {existing ? (
                    <>
                      <button
                        onClick={() => kaleshAudio.previewSlot(slotKey)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-400 text-stone-950 hover:bg-amber-300"
                        title="Play clip"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                      </button>
                      <button
                        onClick={() => kaleshAudio.removeClip(slotKey)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-red-400/30 text-red-300 hover:bg-red-500/15"
                        title="Remove clip"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={() => {
                        pendingSlotRef.current = slotKey;
                        slotInputRef.current?.click();
                      }}
                      className="rounded-lg border border-white/20 bg-white/5 px-2.5 py-1.5 text-[11px] font-bold text-stone-200 hover:border-amber-400 hover:text-amber-300"
                    >
                      Upload
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
