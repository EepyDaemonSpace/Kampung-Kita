export type SoundEffectId =
  | 'build'
  | 'upgrade'
  | 'plant'
  | 'harvest'
  | 'collect'
  | 'sale'
  | 'level_up'
  | 'train'
  | 'motorbike'
  | 'tap'
  | 'chop'
  | 'timber'
  | 'remove'
  | 'error';

import { ambienceNotes, type Heard } from './ambience';
import { gameMinuteOfDay } from '@/domain/daylight/cycle';
import { celebrationNotes, musicStep, STEP_SECONDS, trackFor, type Note } from './gamelan';
import type { GameCommand } from '@/application/controllers/gameController';

type Store = Pick<Storage, 'getItem' | 'setItem'>;
const minuteOfDay = (): number => gameMinuteOfDay(Date.now());
const SETTINGS_KEY = 'kk_audio';
/** Seconds the music stays quieter while the level-up run plays. */
const CELEBRATION_SECONDS = 8;
const DUCK = 0.4;

/** The sound of a command that no game event already covers; a refused one sounds as an error. */
const COMMAND_SOUNDS: Partial<Record<GameCommand['type'], SoundEffectId>> = {
  SELL_ITEM: 'sale', TAKE_OFFER: 'sale',
  START_LOGGING: 'chop', HAUL_LOGS: 'timber',
  REMOVE_BUILDING: 'remove', REMOVE_ROAD: 'remove', UNDO_REMOVE: 'build', MOVE_BUILDING: 'build', ROTATE_BUILDING: 'build',
  UPGRADE_HOUSE: 'build',
  BUY_ITEM: 'sale', BUY_JAMU: 'sale', BUY_CREW: 'sale', WEAR: 'tap',
  CONTRIBUTE: 'build',
  CHOOSE_SPECIALITY: 'upgrade',
  DELIVER_CONTRACT: 'sale',
  ACCEPT_CONTRACT: 'tap',
  LOAD_TRUCK: 'collect', SEND_TRUCK: 'motorbike', UNLOAD_TRUCK: 'collect', SWAP_TRUCK: 'tap',
  CLAIM_TASK: 'sale', CLAIM_CHEST: 'level_up', CLAIM_WEEKLY: 'level_up', CLAIM_LOGIN: 'sale', SWAP_TASK: 'tap', FILL_EXPRESS: 'motorbike',
  COLLECT_ALL: 'collect',
  ACCEPT_HAJATAN: 'tap', DELIVER_COURSE: 'motorbike', CLAIM_DISTRICT: 'level_up', BUY_BOOST: 'sale', BUY_BUILDER: 'sale', BUY_STORAGE: 'upgrade', BUY_KEPENG_SLOT: 'upgrade',
  FEED_TOWN: 'collect', COLLECT_TAX: 'sale', TOGGLE_RUNNING: 'tap', UPGRADE_BUILDING: 'upgrade',
  SAIL: 'train', UNLOAD_BOAT: 'collect', CELEBRATE: 'sale', PADDLE: 'collect',
  UPGRADE_LUMBUNG: 'upgrade', BUY_SLOT: 'upgrade', SHARPEN_AXE: 'upgrade', BUY_TOOL: 'upgrade', USE_JAMU: 'upgrade',
  COLLECT_ANIMAL_PRODUCT: 'collect', LOAD_WAGON: 'collect', UNLOAD_TRAIN: 'collect',
  FEED_ANIMAL: 'plant', START_PRODUCTION: 'plant',
  SKIP_ORDER: 'tap', SWAP_WAGON: 'tap', CANCEL_JOB: 'tap',
};

export function soundFor(type: GameCommand['type'], ok: boolean): SoundEffectId | null {
  if (type === 'ADVANCE_TIME' || type === 'HYDRATE_STATE') return null;
  return ok ? (COMMAND_SOUNDS[type] ?? null) : 'error';
}

/** Storage and audio are optional: private windows and old browsers must not break the game. */
const browserStorage = (): Store | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
};
const browserContext = (): AudioContext | null =>
  typeof window !== 'undefined' && window.AudioContext ? new window.AudioContext() : null;

/** Overtones give each instrument its colour: [frequency multiple, loudness]. */
const PARTIALS: Record<Note['voice'], Array<[number, number]>> = {
  saron: [[1, 1], [2.76, 0.25], [5.4, 0.08]],
  peking: [[1, 1], [2.76, 0.2]],
  kenong: [[1, 1], [1.5, 0.15], [2.76, 0.1]],
  gong: [[1, 1], [1.02, 0.6], [2, 0.2]],
  angklung: [[1, 1], [2, 0.4]],
  suling: [[1, 1], [2, 0.12]],
  kendang: [[1, 1], [1.6, 0.2]],
  bird: [[1, 1]],
  cricket: [[1, 1]],
  murmur: [[1, 1], [1.5, 0.4]],
  bell: [[1, 1], [2.4, 0.2]],
};

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private sfxMuted = false;
  private sfxVolume = 0.25;
  private musicMuted = false;
  private musicVolume = 0.3;
  private musicTimer: number | null = null;
  private step = 0;
  private track: 'day' | 'night' | null = null;
  private sinceChange = Infinity;
  /** Browsers allow no sound before the first tap or key press. */
  private unlocked = false;
  private duckUntil = 0;
  private hidden = false;
  private heard: Heard = { field: false, market: false };
  private ambienceTimer: number | null = null;
  private ambienceStep = 0;

  constructor(
    private readonly store: Store | null = browserStorage(),
    private readonly createContext: () => AudioContext | null = browserContext,
  ) {
    try {
      const saved = JSON.parse(store?.getItem(SETTINGS_KEY) ?? '{}') as Record<string, unknown>;
      const level = (v: unknown, fallback: number) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : fallback);
      this.sfxMuted = saved.sfxMuted === true;
      this.musicMuted = saved.musicMuted === true;
      this.sfxVolume = level(saved.sfxVolume, this.sfxVolume);
      this.musicVolume = level(saved.musicVolume, this.musicVolume);
    } catch {
      // a damaged setting falls back to the defaults
    }
  }

  private remember(): void {
    const { sfxMuted, sfxVolume, musicMuted, musicVolume } = this;
    try {
      this.store?.setItem(SETTINGS_KEY, JSON.stringify({ sfxMuted, sfxVolume, musicMuted, musicVolume }));
    } catch {
      // a full or blocked store only means the choice is not kept
    }
  }

  /** Call on the player's first tap or key press: from then on the game may make sound. */
  unlock(): void {
    this.unlocked = true;
    this.getContext();
    if (!this.musicMuted) this.startMusicLoop();
    this.startAmbienceLoop();
  }

  /** What is on screen, for the ambience. */
  setAmbience(heard: Heard): void {
    this.heard = heard;
  }

  private startAmbienceLoop(): void {
    if (typeof window === 'undefined' || this.ambienceTimer !== null) return;
    this.ambienceTimer = window.setInterval(() => {
      // ambience is an effect: it follows the effects switch and volume
      if (this.hidden || this.sfxMuted || this.sfxVolume <= 0) return;
      const notes = ambienceNotes(this.ambienceStep++, this.heard, trackFor(minuteOfDay()) === 'night');
      const ctx = notes.length ? this.getContext() : null;
      if (ctx) for (const note of notes) this.strike(ctx, note, this.sfxVolume, note.at);
    }, 1000);
  }

  /** A hidden tab is silent. */
  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    if (!this.ctx) return;
    void (hidden ? this.ctx.suspend() : this.ctx.resume());
  }

  setSfxMuted(muted: boolean): void {
    this.sfxMuted = muted;
    this.remember();
  }

  isSfxMuted(): boolean {
    return this.sfxMuted;
  }

  setSfxVolume(vol: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, vol));
    this.remember();
  }

  getSfxVolume(): number {
    return this.sfxVolume;
  }

  setMusicMuted(muted: boolean): void {
    this.musicMuted = muted;
    this.remember();
    if (muted) {
      this.stopMusicLoop();
    } else if (this.unlocked) {
      this.startMusicLoop();
    }
  }

  isMusicMuted(): boolean {
    return this.musicMuted;
  }

  setMusicVolume(vol: number): void {
    this.musicVolume = Math.max(0, Math.min(1, vol));
    this.remember();
  }

  getMusicVolume(): number {
    return this.musicVolume;
  }

  private getContext(): AudioContext | null {
    this.ctx ??= this.createContext();
    if (this.ctx && this.ctx.state === 'suspended' && this.unlocked && !this.hidden) {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  /** The angklung run for a level-up, over quieter music; one at a time. */
  celebrate(): void {
    if (!this.unlocked || this.musicMuted || this.musicVolume <= 0) return;
    const ctx = this.getContext();
    if (!ctx || ctx.currentTime < this.duckUntil) return;
    this.duckUntil = ctx.currentTime + CELEBRATION_SECONDS;
    for (const note of celebrationNotes()) this.strike(ctx, note, this.musicVolume, note.at);
  }

  private startMusicLoop(): void {
    if (typeof window === 'undefined' || this.musicTimer !== null) return;
    this.musicTimer = window.setInterval(() => {
      if (this.hidden || this.musicMuted || this.musicVolume <= 0) return;
      const ctx = this.getContext();
      if (!ctx) return;
      const track = trackFor(minuteOfDay());
      if (this.track && this.track !== track) this.sinceChange = 0;
      this.track = track;
      const notes = musicStep(track, this.step, this.sinceChange++);
      const volume = this.musicVolume * (ctx.currentTime < this.duckUntil ? DUCK : 1);
      for (const note of notes) this.strike(ctx, note, volume);
      this.step += 1;
    }, STEP_SECONDS * 1000);
  }

  /** One struck (or, for angklung, shaken) note. */
  private strike(ctx: AudioContext, note: Note, volume: number, delay = 0): void {
    const now = ctx.currentTime + delay;
    const shakes = note.voice === 'angklung' ? 5 : 1;
    for (let shake = 0; shake < shakes; shake++) {
      const at = now + shake * 0.07;
      for (const [multiple, level] of PARTIALS[note.voice]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(note.freq * multiple, at);
        if (note.to) osc.frequency.exponentialRampToValueAtTime(note.to * multiple, at + note.dur / shakes);
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.linearRampToValueAtTime(volume * note.gain * level, at + (note.attack ?? 0.01));
        gain.gain.exponentialRampToValueAtTime(0.0001, at + note.dur / shakes);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(at);
        osc.stop(at + note.dur / shakes + 0.05);
      }
    }
  }

  stopMusicLoop(): void {
    if (this.musicTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  play(id: SoundEffectId): void {
    if (this.sfxMuted || this.sfxVolume <= 0) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    const freqs: Record<SoundEffectId, [number, number]> = {
      build: [220, 330],
      upgrade: [330, 523],
      plant: [330, 440],
      harvest: [440, 660],
      collect: [523, 784],
      sale: [587, 880],
      level_up: [523, 1046],
      train: [392, 392],
      motorbike: [80, 180],
      tap: [700, 600],
      chop: [130, 60],
      timber: [320, 70],
      remove: [300, 150],
      error: [200, 160],
    };

    const [startFreq, endFreq] = freqs[id];
    // A train whistle and an engine need longer, rougher tones than the taps.
    const long = id === 'train' || id === 'motorbike' || id === 'timber';
    const length = long ? 0.7 : id === 'tap' ? 0.05 : 0.14;
    osc.type = id === 'motorbike' || id === 'timber' ? 'sawtooth' : id === 'train' || id === 'chop' || id === 'error' ? 'square' : 'triangle';
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + (long ? 0.5 : Math.min(0.12, length)));

    // taps are heard often, so they stay in the background
    const level = this.sfxVolume * (long || id === 'error' ? 0.35 : id === 'tap' || id === 'chop' ? 0.5 : 1);
    gain.gain.setValueAtTime(level, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + length);

    osc.start(now);
    osc.stop(now + length + 0.01);
  }
}

export const soundEngine = new SoundEngine();
