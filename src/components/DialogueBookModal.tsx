import { useState } from 'react';
import { Play, X } from 'lucide-react';
import { kaleshAudio } from '../game/audio';
import { DIALOGUE_CATEGORY_LABELS, DIALOGUES_30 } from '../game/dialogues';
import { DialogueCategory } from '../game/types';

interface DialogueBookModalProps {
  onClose: () => void;
}

const CATEGORIES: Array<'all' | DialogueCategory> = [
  'all',
  'crash_launch',
  'turn_fall',
  'fall',
  'steal',
  'horn_boost',
  'start',
  'finish',
];

export function DialogueBookModal({ onClose }: DialogueBookModalProps) {
  const [filter, setFilter] = useState<'all' | DialogueCategory>('all');
  const [playingId, setPlayingId] = useState<number | null>(null);

  const visible =
    filter === 'all' ? DIALOGUES_30 : DIALOGUES_30.filter((d) => d.category === filter);

  const previewLine = (id: number) => {
    const entry = DIALOGUES_30.find((d) => d.id === id);
    if (!entry) return;
    kaleshAudio.unlock();
    setPlayingId(id);
    kaleshAudio.playDialogue(entry);
    window.setTimeout(() => setPlayingId((prev) => (prev === id ? null : prev)), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="flex max-h-[86vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-amber-400/35 bg-[#171411] text-[#faf6ef] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div>
            <h2 className="font-display text-2xl font-extrabold tracking-wide text-amber-400 uppercase">
              30 Kalesh Dialogues
            </h2>
            <p className="text-xs text-stone-400">
              Drop MP3s in <span className="font-mono-num text-stone-200">public/audio/d01.mp3</span> –{' '}
              <span className="font-mono-num text-stone-200">d30.mp3</span> and{' '}
              <span className="font-mono-num text-stone-200">song.mp3</span>
            </p>
          </div>
          <button
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-stone-200 hover:bg-white/15"
            aria-label="Close dialogue list"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Filter bar */}
        <div className="flex flex-wrap gap-1.5 border-b border-white/10 bg-[#12100d] px-5 py-2.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setFilter(cat)}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                filter === cat
                  ? 'bg-amber-400 text-stone-950'
                  : 'bg-white/5 text-stone-300 hover:bg-white/10'
              }`}
            >
              {cat === 'all' ? `All (${DIALOGUES_30.length})` : DIALOGUE_CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>

        {/* List */}
        <div className="kalesh-scroll grid grid-cols-1 gap-2 overflow-y-auto p-4 sm:grid-cols-2">
          {visible.map((d) => {
            const isPlaying = playingId === d.id;
            return (
              <div
                key={d.id}
                className={`flex items-start justify-between gap-3 rounded-xl border p-3 transition-colors ${
                  isPlaying
                    ? 'border-amber-400 bg-amber-400/12'
                    : 'border-white/10 bg-[#201c18]'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex items-center gap-2 text-[11px] text-stone-400">
                    <span className="font-mono-num font-bold text-amber-400">
                      #{String(d.id).padStart(2, '0')}
                    </span>
                    <span>·</span>
                    <span className="truncate">{DIALOGUE_CATEGORY_LABELS[d.category]}</span>
                    <span>·</span>
                    <span className="font-mono-num text-stone-300">{d.fileKey}</span>
                  </div>
                  <p className="text-sm font-bold leading-snug text-white">“{d.text}”</p>
                  <p className="mt-0.5 text-xs font-medium text-amber-200/85">{d.hindiText}</p>
                  <p className="mt-0.5 text-[11px] text-stone-400">{d.meaning}</p>
                </div>
                <button
                  onClick={() => previewLine(d.id)}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-400 text-stone-950 hover:bg-amber-300 active:scale-95"
                  aria-label={`Play dialogue ${d.id}`}
                >
                  <Play className="h-4 w-4 fill-current" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
