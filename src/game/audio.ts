import { AudioCategory, detectAudioSlotFromFilename, dialogueCategoryToAudioCategory } from './audioSlots';
import { ClipMeta, clearAllStoredClips, deleteStoredClip, loadAllStoredClips, saveClipFile } from './clipStore';
import { VoiceMode } from './controls';
import { DialogueEntry } from './types';

/**
 * OPTIONAL CUSTOM SONG FROM YOUR GITHUB REPO
 * ------------------------------------------
 * Drop `song.mp3` into `public/audio/song.mp3` and add `"song": "song.mp3"` to
 * `public/audio/manifest.json` — OR upload `song.mp3` inside the game's Audio Pack uploader!
 */
export const BG_MUSIC_URL = '';

class KaleshAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private screechNoise: AudioBufferSourceNode | null = null;
  private screechGain: GainNode | null = null;
  private screechFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private musicTimer: number | null = null;
  private musicStep = 0;
  private isPlayingMusic = false;
  private musicEnabled = true;
  private sfxEnabled = true;
  private voiceMode: VoiceMode = 'clips_only';

  private customBgAudio: HTMLAudioElement | null = null;
  private activeVoiceAudio: HTMLAudioElement | null = null;
  private lastSpokenAt = 0;
  private lastPlayedByCategory: Record<string, string> = {};

  // Unified map of active clips (IndexedDB uploaded + GitHub repo manifest.json)
  private clipsBySlot = new Map<string, ClipMeta>();
  private clipListeners = new Set<() => void>();
  private loadedPack = false;

  public async initAudioPack(): Promise<void> {
    if (this.loadedPack) return;
    this.loadedPack = true;

    // 1. Load GitHub repo manifest.json if present
    try {
      const res = await fetch('./audio/manifest.json', { cache: 'no-cache' });
      if (res.ok) {
        const data = (await res.json()) as { song?: string; clips?: string[] };
        if (data.song) {
          this.clipsBySlot.set('song', {
            slotKey: 'song',
            fileName: data.song,
            category: 'song',
            indexInCategory: 0,
            globalId: 0,
            size: 0,
            url: `./audio/${data.song}`,
            source: 'repo',
          });
        }
        if (Array.isArray(data.clips)) {
          for (const fName of data.clips) {
            const det = detectAudioSlotFromFilename(fName);
            if (!det || det.type === 'song' || !det.category) continue;
            this.clipsBySlot.set(det.slotKey, {
              slotKey: det.slotKey,
              fileName: fName,
              category: det.category,
              indexInCategory: det.indexInCategory ?? 1,
              globalId: det.globalId ?? 1,
              size: 0,
              url: `./audio/${fName}`,
              source: 'repo',
            });
          }
        }
      }
    } catch {
      // ignore if manifest missing
    }

    // 2. Load user-uploaded clips from IndexedDB (overrides repo clips if same slot!)
    const stored = await loadAllStoredClips();
    for (const rec of stored) {
      const url = URL.createObjectURL(rec.blob);
      const old = this.clipsBySlot.get(rec.slotKey);
      if (old?.source === 'uploaded') URL.revokeObjectURL(old.url);
      this.clipsBySlot.set(rec.slotKey, {
        slotKey: rec.slotKey,
        fileName: rec.fileName,
        category: rec.category,
        indexInCategory: rec.indexInCategory,
        globalId: rec.globalId,
        size: rec.size,
        url,
        source: 'uploaded',
      });
    }

    this.notifyClipListeners();
  }

  public onClipsChanged(cb: () => void): () => void {
    this.clipListeners.add(cb);
    return () => this.clipListeners.delete(cb);
  }

  private notifyClipListeners() {
    this.clipListeners.forEach((cb) => cb());
  }

  public getClipsSnapshot(): ClipMeta[] {
    return Array.from(this.clipsBySlot.values());
  }

  public getClipCount(): number {
    let n = 0;
    this.clipsBySlot.forEach((c) => {
      if (c.category !== 'song') n++;
    });
    return n;
  }

  public async uploadFiles(files: FileList | File[]): Promise<{
    added: Array<{ fileName: string; slotKey: string; category: string }>;
    unmatched: string[];
  }> {
    const added: Array<{ fileName: string; slotKey: string; category: string }> = [];
    const unmatched: string[] = [];

    for (const file of Array.from(files)) {
      const saved = await saveClipFile(file);
      if (!saved) {
        unmatched.push(file.name);
        continue;
      }
      const old = this.clipsBySlot.get(saved.slotKey);
      if (old?.source === 'uploaded') URL.revokeObjectURL(old.url);
      const url = URL.createObjectURL(saved.blob);
      this.clipsBySlot.set(saved.slotKey, {
        slotKey: saved.slotKey,
        fileName: saved.fileName,
        category: saved.category,
        indexInCategory: saved.indexInCategory,
        globalId: saved.globalId,
        size: saved.size,
        url,
        source: 'uploaded',
      });
      added.push({ fileName: saved.fileName, slotKey: saved.slotKey, category: saved.category });

      if (saved.category === 'song' && this.isPlayingMusic) {
        this.restartMusicSource();
      }
    }

    if (added.length > 0) this.notifyClipListeners();
    return { added, unmatched };
  }

  public async uploadFileToSlot(file: File, slotKey: string): Promise<boolean> {
    const saved = await saveClipFile(file, slotKey);
    if (!saved) return false;
    const old = this.clipsBySlot.get(saved.slotKey);
    if (old?.source === 'uploaded') URL.revokeObjectURL(old.url);
    const url = URL.createObjectURL(saved.blob);
    this.clipsBySlot.set(saved.slotKey, {
      slotKey: saved.slotKey,
      fileName: saved.fileName,
      category: saved.category,
      indexInCategory: saved.indexInCategory,
      globalId: saved.globalId,
      size: saved.size,
      url,
      source: 'uploaded',
    });
    this.notifyClipListeners();
    if (slotKey === 'song' && this.isPlayingMusic) {
      this.restartMusicSource();
    }
    return true;
  }

  public async removeClip(slotKey: string): Promise<void> {
    const existing = this.clipsBySlot.get(slotKey);
    if (existing?.source === 'uploaded') {
      URL.revokeObjectURL(existing.url);
    }
    this.clipsBySlot.delete(slotKey);
    await deleteStoredClip(slotKey);
    this.notifyClipListeners();
    if (slotKey === 'song' && this.isPlayingMusic) {
      this.restartMusicSource();
    }
  }

  public async clearUploadedClips(): Promise<void> {
    this.clipsBySlot.forEach((c, key) => {
      if (c.source === 'uploaded') {
        URL.revokeObjectURL(c.url);
        this.clipsBySlot.delete(key);
      }
    });
    await clearAllStoredClips();
    this.notifyClipListeners();
    if (this.isPlayingMusic) this.restartMusicSource();
  }

  public previewSlot(slotKey: string): boolean {
    const clip = this.clipsBySlot.get(slotKey);
    if (!clip) return false;
    this.unlock();
    this.stopVoice();
    const audio = new Audio(clip.url);
    audio.volume = 0.95;
    this.activeVoiceAudio = audio;
    audio.play().catch(() => {});
    return true;
  }

  public setVoiceMode(mode: VoiceMode) {
    this.voiceMode = mode;
    if (mode === 'clips_only' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // noop
      }
    }
  }

  public unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.85;
      this.masterGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicEnabled ? 0.34 : 0;
      this.musicGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxEnabled ? 0.72 : 0;
      this.sfxGain.connect(this.masterGain);

      this.createNoiseBuffer();
      this.setupEngineAndScreech();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private createNoiseBuffer() {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 1.5;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  private setupEngineAndScreech() {
    if (!this.ctx || !this.sfxGain) return;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    this.engineGain.connect(filter);
    filter.connect(this.sfxGain);

    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 62;
    this.engineOsc.connect(this.engineGain);
    this.engineOsc.start();

    this.engineSubOsc = this.ctx.createOscillator();
    this.engineSubOsc.type = 'triangle';
    this.engineSubOsc.frequency.value = 31;
    this.engineSubOsc.connect(this.engineGain);
    this.engineSubOsc.start();

    if (this.noiseBuffer) {
      this.screechGain = this.ctx.createGain();
      this.screechGain.gain.value = 0;
      this.screechFilter = this.ctx.createBiquadFilter();
      this.screechFilter.type = 'bandpass';
      this.screechFilter.frequency.value = 1850;
      this.screechFilter.Q.value = 7;

      this.screechNoise = this.ctx.createBufferSource();
      this.screechNoise.buffer = this.noiseBuffer;
      this.screechNoise.loop = true;
      this.screechNoise.connect(this.screechFilter);
      this.screechFilter.connect(this.screechGain);
      this.screechGain.connect(this.sfxGain);
      this.screechNoise.start();
    }
  }

  public setMusicEnabled(enabled: boolean) {
    this.musicEnabled = enabled;
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(enabled ? 0.34 : 0, this.ctx.currentTime, 0.08);
    }
    if (this.customBgAudio) {
      this.customBgAudio.muted = !enabled;
    }
  }

  public setSfxEnabled(enabled: boolean) {
    this.sfxEnabled = enabled;
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(enabled ? 0.72 : 0, this.ctx.currentTime, 0.06);
    }
    if (!enabled) this.stopVoice();
  }

  private restartMusicSource() {
    this.stopMusic();
    this.startMusic();
  }

  public startMusic() {
    this.unlock();
    if (this.isPlayingMusic) return;
    this.isPlayingMusic = true;

    const uploadedSong = this.clipsBySlot.get('song');
    const songSrc = uploadedSong?.url || BG_MUSIC_URL;

    if (songSrc) {
      if (this.customBgAudio) {
        this.customBgAudio.pause();
      }
      this.customBgAudio = new Audio(songSrc);
      this.customBgAudio.loop = true;
      this.customBgAudio.volume = 0.42;
      this.customBgAudio.muted = !this.musicEnabled;
      this.customBgAudio.play().catch(() => {
        this.startProceduralSong();
      });
      return;
    }

    this.startProceduralSong();
  }

  public stopMusic() {
    this.isPlayingMusic = false;
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.customBgAudio) {
      this.customBgAudio.pause();
    }
  }

  public setMusicIntensity(activeRace: boolean) {
    if (this.musicGain && this.ctx) {
      const target = this.musicEnabled ? (activeRace ? 0.36 : 0.16) : 0;
      this.musicGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.25);
    }
    if (this.customBgAudio) {
      this.customBgAudio.volume = activeRace ? 0.45 : 0.2;
    }
  }

  /** Upbeat 128 BPM Desi Street-Beat Web Audio song */
  private startProceduralSong() {
    if (this.musicTimer !== null) return;
    const stepMs = 117;
    const leadPattern = [
      293.66, 0, 311.13, 0, 369.99, 0, 392.0, 440.0,
      392.0, 0, 369.99, 0, 311.13, 293.66, 0, 293.66,
      440.0, 0, 466.16, 0, 587.33, 0, 466.16, 440.0,
      392.0, 0, 369.99, 311.13, 293.66, 0, 220.0, 0,
    ];
    const bassPattern = [
      73.42, 0, 0, 73.42, 0, 0, 110.0, 0,
      73.42, 0, 0, 73.42, 92.5, 0, 82.41, 0,
      73.42, 0, 0, 73.42, 0, 0, 110.0, 0,
      116.54, 0, 110.0, 0, 92.5, 0, 73.42, 0,
    ];
    const dholLow =  [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0, 0, 1, 0, 0];
    const dholHigh = [0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 1];
    const hats =     [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1];

    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || !this.musicEnabled || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const s = this.musicStep % 32;
      const d = this.musicStep % 16;

      if (dholLow[d]) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(145, now);
        osc.frequency.exponentialRampToValueAtTime(48, now + 0.13);
        g.gain.setValueAtTime(0.65, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
        osc.connect(g);
        g.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.18);
      }
      if (dholHigh[d]) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(d % 2 === 0 ? 410 : 320, now);
        osc.frequency.exponentialRampToValueAtTime(190, now + 0.065);
        g.gain.setValueAtTime(0.28, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
        osc.connect(g);
        g.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.08);
      }
      if (hats[d] && this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 6500;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(d % 4 === 2 ? 0.11 : 0.045, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
        src.connect(hp);
        hp.connect(g);
        g.connect(this.musicGain);
        src.start(now);
        src.stop(now + 0.045);
      }
      const bFreq = bassPattern[s];
      if (bFreq > 0) {
        const osc = this.ctx.createOscillator();
        const flt = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(bFreq, now);
        flt.type = 'lowpass';
        flt.frequency.setValueAtTime(420, now);
        flt.frequency.exponentialRampToValueAtTime(160, now + 0.16);
        g.gain.setValueAtTime(0.22, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
        osc.connect(flt);
        flt.connect(g);
        g.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.2);
      }
      const lFreq = leadPattern[s];
      if (lFreq > 0) {
        const osc = this.ctx.createOscillator();
        const flt = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(lFreq, now);
        if (s % 4 === 2) {
          osc.frequency.exponentialRampToValueAtTime(lFreq * 1.03, now + 0.04);
          osc.frequency.exponentialRampToValueAtTime(lFreq, now + 0.1);
        }
        flt.type = 'lowpass';
        flt.frequency.setValueAtTime(2200, now);
        flt.frequency.exponentialRampToValueAtTime(700, now + 0.14);
        g.gain.setValueAtTime(0.11, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.connect(flt);
        flt.connect(g);
        g.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 0.16);
      }
      this.musicStep++;
    }, stepMs);
  }

  public updateEngine(speedRatio: number, active: boolean, boosting: boolean, skidRatio: number) {
    if (!this.ctx || !this.engineGain || !this.engineOsc || !this.engineSubOsc) return;
    const now = this.ctx.currentTime;
    const targetGain = active && this.sfxEnabled ? (0.045 + speedRatio * 0.075 + (boosting ? 0.04 : 0)) : 0;
    const freq = 58 + speedRatio * 145 + (boosting ? 55 : 0);
    this.engineGain.gain.setTargetAtTime(targetGain, now, 0.05);
    this.engineOsc.frequency.setTargetAtTime(freq, now, 0.06);
    this.engineSubOsc.frequency.setTargetAtTime(freq * 0.5, now, 0.06);

    if (this.screechGain && this.screechFilter) {
      const sTarget = active && this.sfxEnabled && skidRatio > 0.35 ? (skidRatio - 0.35) * 0.22 : 0;
      this.screechGain.gain.setTargetAtTime(sTarget, now, 0.04);
      this.screechFilter.frequency.setTargetAtTime(1650 + skidRatio * 700, now, 0.05);
    }
  }

  public playHorn() {
    this.unlock();
    if (!this.ctx || !this.sfxGain || !this.sfxEnabled) return;
    const now = this.ctx.currentTime;
    [0, 0.14].forEach((offset) => {
      if (!this.ctx || !this.sfxGain) return;
      const o1 = this.ctx.createOscillator();
      const o2 = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o1.type = 'sawtooth';
      o2.type = 'square';
      o1.frequency.setValueAtTime(510, now + offset);
      o2.frequency.setValueAtTime(640, now + offset);
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.value = 1100;
      g.gain.setValueAtTime(0.001, now + offset);
      g.gain.linearRampToValueAtTime(0.28, now + offset + 0.015);
      g.gain.setValueAtTime(0.26, now + offset + 0.085);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.115);
      o1.connect(flt);
      o2.connect(flt);
      flt.connect(g);
      g.connect(this.sfxGain);
      o1.start(now + offset);
      o2.start(now + offset);
      o1.stop(now + offset + 0.12);
      o2.stop(now + offset + 0.12);
    });
  }

  public playBoost() {
    this.unlock();
    if (!this.ctx || !this.sfxGain || !this.sfxEnabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.25);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  public playParcelPickup() {
    this.unlock();
    if (!this.ctx || !this.sfxGain || !this.sfxEnabled) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.055);
      g.gain.setValueAtTime(0.22, now + i * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.16);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.17);
    });
  }

  public playCrash(kind: 'fall' | 'turn_fall' | 'crash_launch') {
    this.unlock();
    if (!this.ctx || !this.sfxGain || !this.sfxEnabled) return;
    const now = this.ctx.currentTime;
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(kind === 'crash_launch' ? 2400 : 1100, now);
      flt.frequency.exponentialRampToValueAtTime(160, now + 0.38);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(kind === 'crash_launch' ? 0.58 : 0.36, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      src.connect(flt);
      flt.connect(g);
      g.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.45);
    }

    const thud = this.ctx.createOscillator();
    const tg = this.ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(kind === 'crash_launch' ? 185 : 130, now);
    thud.frequency.exponentialRampToValueAtTime(34, now + 0.28);
    tg.gain.setValueAtTime(kind === 'crash_launch' ? 0.65 : 0.42, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    thud.connect(tg);
    tg.connect(this.sfxGain);
    thud.start(now);
    thud.stop(now + 0.32);

    if (kind === 'crash_launch') {
      const w = this.ctx.createOscillator();
      const wg = this.ctx.createGain();
      w.type = 'sine';
      w.frequency.setValueAtTime(380, now + 0.04);
      w.frequency.exponentialRampToValueAtTime(1450, now + 0.32);
      w.frequency.exponentialRampToValueAtTime(310, now + 0.72);
      wg.gain.setValueAtTime(0.18, now + 0.04);
      wg.gain.exponentialRampToValueAtTime(0.001, now + 0.76);
      w.connect(wg);
      wg.connect(this.sfxGain);
      w.start(now + 0.04);
      w.stop(now + 0.78);
    } else if (kind === 'turn_fall') {
      const s = this.ctx.createOscillator();
      const sg = this.ctx.createGain();
      s.type = 'triangle';
      s.frequency.setValueAtTime(860, now);
      s.frequency.exponentialRampToValueAtTime(210, now + 0.26);
      sg.gain.setValueAtTime(0.2, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      s.connect(sg);
      sg.connect(this.sfxGain);
      s.start(now);
      s.stop(now + 0.3);
    }
  }

  public playCountdownBeep(go: boolean) {
    this.unlock();
    if (!this.ctx || !this.sfxGain || !this.sfxEnabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = go ? 'square' : 'triangle';
    osc.frequency.setValueAtTime(go ? 784 : 440, now);
    if (go) osc.frequency.setValueAtTime(1046.5, now + 0.08);
    g.gain.setValueAtTime(0.2, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (go ? 0.35 : 0.18));
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + (go ? 0.36 : 0.2));
  }

  public playFinish(win: boolean) {
    this.unlock();
    if (!this.ctx || !this.sfxGain || !this.sfxEnabled) return;
    const now = this.ctx.currentTime;
    const notes = win ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : [392, 349.23, 311.13, 261.63];
    notes.forEach((n, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = win ? 'triangle' : 'sawtooth';
      o.frequency.setValueAtTime(n, now + i * 0.11);
      g.gain.setValueAtTime(win ? 0.22 : 0.14, now + i * 0.11);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + (win ? 0.34 : 0.28));
      o.connect(g);
      g.connect(this.sfxGain);
      o.start(now + i * 0.11);
      o.stop(now + i * 0.11 + 0.36);
    });
  }

  /** Crisp non-robotic comic popup chime when no audio clip is uploaded */
  private playComicPop() {
    if (!this.ctx || !this.sfxGain || !this.sfxEnabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.065);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  /**
   * Plays a REAL uploaded/repo audio clip matching the exact event category (250 slots!).
   * Zero robotic TTS by default (`clips_only` mode). Only uses browser SpeechSynthesis if
   * the user explicitly switches Voice Mode to `tts_fallback`.
   */
  public playEventAudio(audioCategory: AudioCategory, fallbackEntry: DialogueEntry) {
    if (!this.sfxEnabled) return;
    const nowMs = Date.now();
    if (nowMs - this.lastSpokenAt < 280) return;
    this.lastSpokenAt = nowMs;

    this.stopVoice();

    // 1. Pick random real uploaded/repo clip for this exact event category
    const pool: ClipMeta[] = [];
    this.clipsBySlot.forEach((c) => {
      if (c.category === audioCategory) pool.push(c);
    });

    if (pool.length > 0) {
      const lastKey = this.lastPlayedByCategory[audioCategory];
      const filtered = pool.length > 1 ? pool.filter((c) => c.slotKey !== lastKey) : pool;
      const chosen = filtered[Math.floor(Math.random() * filtered.length)] ?? pool[0];
      this.lastPlayedByCategory[audioCategory] = chosen.slotKey;

      const audio = new Audio(chosen.url);
      audio.volume = 0.98;
      this.activeVoiceAudio = audio;
      audio.play().catch(() => this.playComicPop());
      return;
    }

    // 2. If entry explicitly has a hardcoded URL, play it
    if (fallbackEntry.audioUrl) {
      const audio = new Audio(fallbackEntry.audioUrl);
      audio.volume = 0.95;
      this.activeVoiceAudio = audio;
      audio.play().catch(() => this.playComicPop());
      return;
    }

    // 3. Default = crisp non-robotic comic chime! (No robotic TTS unless user turns it ON)
    this.playComicPop();
    if (this.voiceMode === 'tts_fallback') {
      this.speakFallback(fallbackEntry);
    }
  }

  public playDialogue(entry: DialogueEntry) {
    this.playEventAudio(dialogueCategoryToAudioCategory(entry.category), entry);
  }

  private speakFallback(entry: DialogueEntry) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const voices = window.speechSynthesis.getVoices();
      const hindiVoice =
        voices.find((v) => /hi[-_]IN/i.test(v.lang)) ||
        voices.find((v) => /Hindi/i.test(v.name));
      const indianEngVoice =
        voices.find((v) => /en[-_]IN/i.test(v.lang)) ||
        voices.find((v) => /India/i.test(v.name));

      const chosenVoice = hindiVoice || indianEngVoice;
      const lineToSpeak = hindiVoice && entry.hindiText ? entry.hindiText : entry.text;

      const utter = new SpeechSynthesisUtterance(lineToSpeak);
      if (chosenVoice) utter.voice = chosenVoice;
      utter.lang = hindiVoice ? 'hi-IN' : indianEngVoice ? 'en-IN' : 'hi-IN';
      utter.pitch = entry.pitch ?? 1.08;
      utter.rate = entry.rate ?? 1.12;
      utter.volume = 1.0;
      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore speech synthesis errors on restricted devices
    }
  }

  public stopVoice() {
    if (this.activeVoiceAudio) {
      this.activeVoiceAudio.pause();
      this.activeVoiceAudio = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // noop
      }
    }
  }

  public dispose() {
    this.stopMusic();
    this.stopVoice();
    this.clipsBySlot.forEach((c) => {
      if (c.source === 'uploaded') URL.revokeObjectURL(c.url);
    });
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

export const kaleshAudio = new KaleshAudioEngine();
