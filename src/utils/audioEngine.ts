import type { FoleySfxId, MusicTrackPreset } from '../types/studio';

export const FOLEY_SFX_PRESETS: Array<{
  id: FoleySfxId;
  label: string;
  description: string;
}> = [
  { id: 'none', label: 'No SFX', description: 'Clean scene without sound effect' },
  { id: 'sparkle', label: 'Magical Sparkle', description: 'Shimmering ascending celesta chimes' },
  { id: 'boing', label: 'Comedic Boing', description: 'Playful cartoon spring bounce' },
  { id: 'footsteps', label: 'Footsteps', description: 'Light brisk stepping taps' },
  { id: 'whoosh', label: 'Cinema Whoosh', description: 'Fast air sweep transition' },
  { id: 'nature', label: 'Nature Ambience', description: 'Soft breeze and gentle bird chirps' },
  { id: 'fanfare', label: 'Victory Fanfare', description: 'Warm cheerful triad flourish' },
];

export function scheduleFoleySfx(
  ctx: BaseAudioContext,
  dest: AudioNode,
  sfxId: FoleySfxId | undefined,
  atTime: number
): void {
  if (!sfxId || sfxId === 'none') return;
  const t0 = Math.max(0, atTime);

  if (sfxId === 'sparkle') {
    const notes = [880, 1174.66, 1396.91, 1760, 2349.32];
    notes.forEach((freq, i) => {
      const start = t0 + i * 0.085;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.18, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.42);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(start);
      osc.stop(start + 0.45);
    });
    return;
  }

  if (sfxId === 'boing') {
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, t0);
    osc.frequency.exponentialRampToValueAtTime(520, t0 + 0.22);
    osc.frequency.exponentialRampToValueAtTime(240, t0 + 0.65);

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(18, t0);
    lfoGain.gain.setValueAtTime(34, t0);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(0.32, t0 + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.72);

    osc.connect(gain);
    gain.connect(dest);
    lfo.start(t0);
    osc.start(t0);
    lfo.stop(t0 + 0.75);
    osc.stop(t0 + 0.75);
    return;
  }

  if (sfxId === 'footsteps') {
    for (let i = 0; i < 4; i++) {
      const stepT = t0 + i * 0.28;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(145 - (i % 2) * 18, stepT);
      osc.frequency.exponentialRampToValueAtTime(52, stepT + 0.08);
      gain.gain.setValueAtTime(0.0001, stepT);
      gain.gain.linearRampToValueAtTime(0.28, stepT + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, stepT + 0.11);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(stepT);
      osc.stop(stepT + 0.12);
    }
    return;
  }

  if (sfxId === 'whoosh') {
    const length = Math.floor(ctx.sampleRate * 0.7);
    const noiseBuf = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.6;
    filter.frequency.setValueAtTime(220, t0);
    filter.frequency.exponentialRampToValueAtTime(1900, t0 + 0.28);
    filter.frequency.exponentialRampToValueAtTime(260, t0 + 0.68);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(0.26, t0 + 0.24);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.68);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    noise.start(t0);
    noise.stop(t0 + 0.7);
    return;
  }

  if (sfxId === 'nature') {
    const chirps = [
      { offset: 0.08, f1: 1850, f2: 2450 },
      { offset: 0.26, f1: 2100, f2: 2700 },
      { offset: 0.65, f1: 1720, f2: 2300 },
    ];
    chirps.forEach((c) => {
      const start = t0 + c.offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(c.f1, start);
      osc.frequency.exponentialRampToValueAtTime(c.f2, start + 0.07);
      osc.frequency.exponentialRampToValueAtTime(c.f1 * 0.92, start + 0.14);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.14, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.16);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(start);
      osc.stop(start + 0.18);
    });
    return;
  }

  if (sfxId === 'fanfare') {
    const notes = [
      { freq: 523.25, delay: 0, dur: 0.16 },
      { freq: 659.25, delay: 0.14, dur: 0.16 },
      { freq: 783.99, delay: 0.28, dur: 0.16 },
      { freq: 1046.5, delay: 0.44, dur: 0.55 },
    ];
    notes.forEach((n) => {
      const start = t0 + n.delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.24, start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, start + n.dur);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(start);
      osc.stop(start + n.dur + 0.03);
    });
  }
}

export function svgToDataUrl(svgMarkup: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
}

export function formatTimecode(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

class StudioAudioPlayer {
  private ctx: AudioContext | null = null;
  private timerId: number | null = null;
  private masterGain: GainNode | null = null;
  private step = 0;
  private currentTrackId: string | null = null;

  public getPlayingTrackId(): string | null {
    return this.currentTrackId;
  }

  public stop(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.masterGain && this.ctx) {
      try {
        this.masterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.08);
      } catch {
        // ignore audio context teardown errors
      }
    }
    this.currentTrackId = null;
  }

  public setVolume(volume: number): void {
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(Math.max(0.001, Math.min(0.6, volume * 0.45)), this.ctx.currentTime, 0.05);
    }
  }

  public playPreset(
    preset: Pick<MusicTrackPreset, 'id' | 'bpm' | 'baseFreq' | 'scaleIntervals' | 'waveform'>,
    volume = 0.55
  ): void {
    this.stop();

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    const master = this.ctx.createGain();
    master.gain.value = Math.max(0.01, Math.min(0.6, volume * 0.45));
    master.connect(this.ctx.destination);
    this.masterGain = master;
    this.currentTrackId = preset.id;
    this.step = 0;

    const stepMs = Math.max(140, Math.round((60 / Math.max(50, preset.bpm)) * 500));

    const playNote = () => {
      if (!this.ctx || !this.masterGain || this.currentTrackId !== preset.id) return;
      const now = this.ctx.currentTime;
      const intervals = preset.scaleIntervals.length > 0 ? preset.scaleIntervals : [0, 4, 7, 12];
      const pattern = [0, 2, 1, 3, 2, 4 % intervals.length, 1, 0];
      const interval = intervals[pattern[this.step % pattern.length] % intervals.length];
      const freq = preset.baseFreq * Math.pow(2, interval / 12);

      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();

      osc.type = preset.waveform;
      osc.frequency.setValueAtTime(freq, now);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(preset.waveform === 'sawtooth' ? 680 : 1850, now);

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.28, now + 0.03);
      env.gain.exponentialRampToValueAtTime(0.001, now + stepMs / 1000 * 0.92);

      osc.connect(filter);
      filter.connect(env);
      env.connect(this.masterGain);

      osc.start(now);
      osc.stop(now + stepMs / 1000);

      // Subtle root bass pulse every 4 steps
      if (this.step % 4 === 0) {
        const bass = this.ctx.createOscillator();
        const bassEnv = this.ctx.createGain();
        bass.type = 'sine';
        bass.frequency.setValueAtTime(preset.baseFreq * 0.5, now);
        bassEnv.gain.setValueAtTime(0.0001, now);
        bassEnv.gain.linearRampToValueAtTime(0.22, now + 0.04);
        bassEnv.gain.exponentialRampToValueAtTime(0.001, now + (stepMs * 2) / 1000);
        bass.connect(bassEnv);
        bassEnv.connect(this.masterGain);
        bass.start(now);
        bass.stop(now + (stepMs * 2) / 1000);
      }

      this.step += 1;
    };

    playNote();
    this.timerId = window.setInterval(playNote, stepMs);
  }

  public playFoleySfx(sfxId: FoleySfxId): void {
    if (sfxId === 'none') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    const sfxGain = this.ctx.createGain();
    sfxGain.gain.value = 0.85;
    sfxGain.connect(this.ctx.destination);
    scheduleFoleySfx(this.ctx, sfxGain, sfxId, this.ctx.currentTime + 0.02);
  }
}

export const studioAudio = new StudioAudioPlayer();

export function getBrowserSpeechVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  return window.speechSynthesis.getVoices();
}

export function speakWithBrowserTts(
  text: string,
  options?: { voiceName?: string; rate?: number; pitch?: number; onEnd?: () => void }
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text.trim()) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text.trim());
  const voices = window.speechSynthesis.getVoices();
  if (options?.voiceName) {
    const found = voices.find((v) => v.name === options.voiceName);
    if (found) utterance.voice = found;
  }
  utterance.rate = options?.rate ?? 1;
  utterance.pitch = options?.pitch ?? 1;
  if (options?.onEnd) {
    utterance.onend = options.onEnd;
    utterance.onerror = options.onEnd;
  }
  window.speechSynthesis.speak(utterance);
}

export function stopBrowserTts(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

function encodeAudioBufferToWav(buffer: AudioBuffer): Uint8Array {
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const dataSize = length * numChannels * 2;
  const out = new ArrayBuffer(44 + dataSize);
  const view = new DataView(out);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) {
      view.setUint8(offset + i, s.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  let pos = 44;
  for (let i = 0; i < length; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(pos, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      pos += 2;
    }
  }

  return new Uint8Array(out);
}

export async function renderProjectAudioMixWav(params: {
  totalDurationSec: number;
  titleSlateDurationSec: number;
  signatureShimmerTimes?: number[];
  musicPreset: Pick<MusicTrackPreset, 'bpm' | 'baseFreq' | 'scaleIntervals' | 'waveform'>;
  musicGain?: number;
  enableAutoDuck?: boolean;
  includeFoley?: boolean;
  scenes: Array<{
    durationSeconds: number;
    voiceAudioBase64?: string;
    sfxPresetId?: FoleySfxId;
    clipVoiceBuffer?: AudioBuffer | null;
  }>;
}): Promise<Uint8Array> {
  const sampleRate = 24000;
  const totalSec = Math.max(1, params.totalDurationSec);
  const OfflineCtx =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext })
      .webkitOfflineAudioContext;

  const ctx = new OfflineCtx(2, Math.ceil(totalSec * sampleRate), sampleRate);

  // Optional gentle crystalline shimmer aligned with calligraphy light-beam sweeps
  if (params.signatureShimmerTimes?.length) {
    const shimmerGain = ctx.createGain();
    shimmerGain.gain.value = 0.22;
    shimmerGain.connect(ctx.destination);
    params.signatureShimmerTimes.forEach((sweepAt) => {
      if (sweepAt >= 0 && sweepAt < totalSec - 0.3) {
        [523.25, 783.99, 1046.5].forEach((freq, idx) => {
          const t0 = sweepAt + idx * 0.055;
          const osc = ctx.createOscillator();
          const env = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, t0);
          env.gain.setValueAtTime(0.0001, t0);
          env.gain.linearRampToValueAtTime(0.18, t0 + 0.04);
          env.gain.exponentialRampToValueAtTime(0.0008, Math.min(totalSec, t0 + 0.45));
          osc.connect(env);
          env.connect(shimmerGain);
          osc.start(t0);
          osc.stop(Math.min(totalSec, t0 + 0.48));
        });
      }
    });
  }

  // Music bed routed through dynamic ducking gain node
  const baseMusicGain = params.musicGain ?? 0.25;
  const musicBus = ctx.createGain();
  musicBus.gain.value = baseMusicGain;
  const musicDuckGain = ctx.createGain();
  musicDuckGain.gain.setValueAtTime(1, 0);
  musicBus.connect(musicDuckGain);
  musicDuckGain.connect(ctx.destination);

  const stepSec = Math.max(0.16, (60 / Math.max(50, params.musicPreset.bpm)) * 0.5);
  const intervals =
    params.musicPreset.scaleIntervals.length > 0
      ? params.musicPreset.scaleIntervals
      : [0, 4, 7, 12];
  const pattern = [0, 2, 1, 3, 2, 4 % intervals.length, 1, 0];

  let stepIdx = 0;
  for (let t = 0; t < totalSec - 0.1; t += stepSec) {
    const interval = intervals[pattern[stepIdx % pattern.length] % intervals.length];
    const freq = params.musicPreset.baseFreq * Math.pow(2, interval / 12);

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    osc.type = params.musicPreset.waveform;
    osc.frequency.setValueAtTime(freq, t);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(
      params.musicPreset.waveform === 'sawtooth' ? 620 : 1650,
      t
    );

    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.24, t + 0.03);
    env.gain.exponentialRampToValueAtTime(0.001, Math.min(totalSec, t + stepSec * 0.92));

    osc.connect(filter);
    filter.connect(env);
    env.connect(musicBus);
    osc.start(t);
    osc.stop(Math.min(totalSec, t + stepSec));

    if (stepIdx % 4 === 0) {
      const bass = ctx.createOscillator();
      const bassEnv = ctx.createGain();
      bass.type = 'sine';
      bass.frequency.setValueAtTime(params.musicPreset.baseFreq * 0.5, t);
      bassEnv.gain.setValueAtTime(0.0001, t);
      bassEnv.gain.linearRampToValueAtTime(0.18, t + 0.04);
      bassEnv.gain.exponentialRampToValueAtTime(0.001, Math.min(totalSec, t + stepSec * 1.9));
      bass.connect(bassEnv);
      bassEnv.connect(musicBus);
      bass.start(t);
      bass.stop(Math.min(totalSec, t + stepSec * 2));
    }

    stepIdx += 1;
  }

  const sfxBus = ctx.createGain();
  sfxBus.gain.value = 0.72;
  sfxBus.connect(ctx.destination);

  const shouldDuck = params.enableAutoDuck !== false;
  const shouldIncludeFoley = params.includeFoley !== false;

  // Overlay Foley SFX, synthesized narration, and talking clip speech + apply Automatic Voice Ducking
  let cursor = params.titleSlateDurationSec;
  for (const sc of params.scenes) {
    if (shouldIncludeFoley && sc.sfxPresetId && sc.sfxPresetId !== 'none') {
      scheduleFoleySfx(ctx, sfxBus, sc.sfxPresetId, cursor + 0.15);
    }

    let speechDuration = 0;

    if (sc.clipVoiceBuffer) {
      try {
        const src = ctx.createBufferSource();
        src.buffer = sc.clipVoiceBuffer;
        const voiceGain = ctx.createGain();
        voiceGain.gain.value = 0.98;
        src.connect(voiceGain);
        voiceGain.connect(ctx.destination);
        src.start(cursor, 0, Math.min(sc.durationSeconds, sc.clipVoiceBuffer.duration));
        speechDuration = Math.max(speechDuration, Math.min(sc.durationSeconds, sc.clipVoiceBuffer.duration));
      } catch {
        // ignore invalid clip buffer
      }
    }

    if (sc.voiceAudioBase64) {
      try {
        const raw = sc.voiceAudioBase64.includes(',')
          ? sc.voiceAudioBase64.split(',')[1]
          : sc.voiceAudioBase64;
        const bin = atob(raw);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) {
          bytes[i] = bin.charCodeAt(i);
        }
        const decoded = await ctx.decodeAudioData(bytes.buffer.slice(0));
        const src = ctx.createBufferSource();
        src.buffer = decoded;
        const voiceGain = ctx.createGain();
        voiceGain.gain.value = 0.96;
        src.connect(voiceGain);
        voiceGain.connect(ctx.destination);
        src.start(cursor);
        speechDuration = Math.max(speechDuration, Math.min(sc.durationSeconds, decoded.duration));
      } catch {
        // skip invalid audio clip gracefully
      }
    }

    if (shouldDuck && speechDuration > 0.15) {
      const duckStart = Math.max(0, cursor - 0.08);
      const duckEnd = Math.min(totalSec, cursor + speechDuration + 0.12);
      musicDuckGain.gain.setValueAtTime(1, duckStart);
      musicDuckGain.gain.linearRampToValueAtTime(0.24, Math.min(totalSec, duckStart + 0.15));
      musicDuckGain.gain.setValueAtTime(0.24, Math.max(duckStart + 0.16, duckEnd - 0.2));
      musicDuckGain.gain.linearRampToValueAtTime(1, duckEnd);
    }

    cursor += sc.durationSeconds;
  }

  const rendered = await ctx.startRendering();
  return encodeAudioBufferToWav(rendered);
}

export function inferBrowserTtsParamsFromDirection(
  directionPrompt?: string,
  baseRate = 1,
  basePitch = 1
): { rate: number; pitch: number } {
  const lower = (directionPrompt || '').toLowerCase();
  let rate = baseRate;
  let pitch = basePitch;

  if (/\b(nervous|breathless|urgent|fast|frantic|panicked|excited|hurried)\b/.test(lower)) {
    rate = Math.min(1.26, rate + 0.12);
  } else if (/\b(slow|slowly|measured|wise|wizard|elder|nostalgic|calm|soothing)\b/.test(lower)) {
    rate = Math.max(0.78, rate - 0.12);
  }

  if (/\b(wizard|deep|elder|gruff|dark|ominous|baritone|menacing|ancient)\b/.test(lower)) {
    pitch = Math.max(0.72, pitch - 0.16);
  } else if (/\b(child|youthful|cheerful|bright|high|pixie|playful)\b/.test(lower)) {
    pitch = Math.min(1.25, pitch + 0.12);
  } else if (/\b(angry|shout|shouting|furious|fierce)\b/.test(lower)) {
    rate = Math.min(1.24, rate + 0.08);
    pitch = Math.min(1.14, pitch + 0.06);
  }

  return {
    rate: Number(rate.toFixed(2)),
    pitch: Number(pitch.toFixed(2)),
  };
}

export type AmbientLayerId =
  | 'rain'
  | 'thunder'
  | 'spaceship'
  | 'console'
  | 'ocean'
  | 'foghorn'
  | 'wind'
  | 'crickets'
  | 'birds'
  | 'fire'
  | 'clockwork'
  | 'footsteps'
  | 'chimes'
  | 'city'
  | 'room-tone';

const AMBIENT_LAYER_LABELS: Record<AmbientLayerId, string> = {
  rain: 'Rain',
  thunder: 'Distant Thunder',
  spaceship: 'Spaceship Hum',
  console: 'Console Beeps',
  ocean: 'Ocean Waves',
  foghorn: 'Harbor Foghorn',
  wind: 'Atmospheric Wind',
  crickets: 'Night Crickets',
  birds: 'Forest Birds',
  fire: 'Crackling Fire',
  clockwork: 'Clockwork Gears',
  footsteps: 'Footsteps',
  chimes: 'Harmonic Chimes',
  city: 'City Murmur',
  'room-tone': 'Cinema Room Tone',
};

export function matchAmbientLayersFromCue(cue: string): AmbientLayerId[] {
  const lower = (cue || '').toLowerCase();
  const layers: AmbientLayerId[] = [];

  if (/\b(rain|rainfall|drizzle|downpour|storm|wet|puddle|droplet)\b/.test(lower)) {
    layers.push('rain');
  }
  if (/\b(thunder|lightning|storm|tempest)\b/.test(lower)) {
    layers.push('thunder');
  }
  if (
    /\b(spaceship|spacecraft|starship|hull|engine|reactor|sci-fi|cyber|neon|hum|drone|turbine|hover|shuttle)\b/.test(
      lower
    )
  ) {
    layers.push('spaceship');
  }
  if (/\b(console|beep|radar|telemetry|computer|terminal|scanner|digital|synth)\b/.test(lower)) {
    layers.push('console');
  }
  if (/\b(ocean|wave|waves|sea|surf|harbor|tide|river|stream|water|boat|ship)\b/.test(lower)) {
    layers.push('ocean');
  }
  if (/\b(foghorn|horn|lighthouse|dock|harbor)\b/.test(lower)) {
    layers.push('foghorn');
  }
  if (/\b(wind|breeze|gust|gale|mist|mountain|cliff|valley|rooftop|air)\b/.test(lower)) {
    layers.push('wind');
  }
  if (/\b(cricket|crickets|night|midnight|evening|twilight|swamp)\b/.test(lower)) {
    layers.push('crickets');
  }
  if (/\b(bird|birds|chirp|forest|meadow|woods|jungle|morning|dawn|garden)\b/.test(lower)) {
    layers.push('birds');
  }
  if (/\b(fire|fireplace|hearth|campfire|ember|crackle|crackling|flame|torch|forge)\b/.test(lower)) {
    layers.push('fire');
  }
  if (/\b(clock|clockwork|gear|gears|tick|ticking|mechanical|robot|piston|steam|brass)\b/.test(lower)) {
    layers.push('clockwork');
  }
  if (/\b(footstep|footsteps|step|steps|walking|running|stairs|gravel|cobble|boots)\b/.test(lower)) {
    layers.push('footsteps');
  }
  if (/\b(chime|chimes|bell|bells|magic|magical|crystal|shimmer|sparkle|glow|enchanted|chord)\b/.test(lower)) {
    layers.push('chimes');
  }
  if (/\b(city|traffic|street|crowd|market|alley|siren|noir|urban)\b/.test(lower)) {
    layers.push('city');
  }

  if (layers.length === 0) {
    layers.push('room-tone');
  }
  return layers.slice(0, 4);
}

export function describeMatchedAmbientLayers(cue: string): string[] {
  return matchAmbientLayersFromCue(cue).map((id) => AMBIENT_LAYER_LABELS[id]);
}

class CinemaAmbientSfxEngine {
  private ctx: AudioContext | null = null;
  private busGain: GainNode | null = null;
  private stopNodes: Array<() => void> = [];
  private intervalIds: number[] = [];
  private timeoutId: number | null = null;
  private activeCue: string | null = null;
  private activeToken = 0;

  public isPlaying(): boolean {
    return this.activeCue !== null;
  }

  public getActiveCue(): string | null {
    return this.activeCue;
  }

  public stop(): void {
    this.activeToken += 1;
    this.activeCue = null;

    if (this.timeoutId !== null) {
      window.clearTimeout(this.timeoutId);
      this.timeoutId = null;
    }

    this.intervalIds.forEach((id) => window.clearInterval(id));
    this.intervalIds = [];

    const oldBus = this.busGain;
    const oldStoppers = this.stopNodes;
    this.busGain = null;
    this.stopNodes = [];

    if (oldBus && this.ctx) {
      try {
        const now = this.ctx.currentTime;
        oldBus.gain.cancelScheduledValues(now);
        oldBus.gain.setValueAtTime(oldBus.gain.value, now);
        oldBus.gain.linearRampToValueAtTime(0.0001, now + 0.16);
      } catch {
        // ignore
      }
      window.setTimeout(() => {
        oldStoppers.forEach((fn) => fn());
        try {
          oldBus.disconnect();
        } catch {
          // ignore
        }
      }, 190);
    } else {
      oldStoppers.forEach((fn) => fn());
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext, seconds = 3, pink = false): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buf = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      if (pink) {
        b0 = 0.99765 * b0 + white * 0.099046;
        b1 = 0.963 * b1 + white * 0.2965164;
        b2 = 0.57 * b2 + white * 1.0526913;
        data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.1848) * 0.16));
      } else {
        data[i] = white * 0.5;
      }
    }
    return buf;
  }

  public start(cue: string, options?: { volume?: number }): string[] {
    this.stop();
    const ctx = this.ensureContext();
    if (!ctx) return [];

    const layers = matchAmbientLayersFromCue(cue);
    const bus = ctx.createGain();
    const targetVolume = Math.max(0.03, Math.min(0.4, options?.volume ?? 0.2));
    const now = ctx.currentTime;
    bus.gain.setValueAtTime(0.0001, now);
    bus.gain.linearRampToValueAtTime(targetVolume, now + 0.35);
    bus.connect(ctx.destination);

    this.busGain = bus;
    this.activeCue = cue;
    const token = this.activeToken;

    const registerStop = (fn: () => void) => {
      this.stopNodes.push(fn);
    };

    const startNoiseLoop = (
      filterType: BiquadFilterType,
      freq: number,
      q: number,
      gainVal: number,
      pink = true,
      lfoFreq?: number,
      lfoDepth?: number
    ) => {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 3.2, pink);
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(freq, ctx.currentTime);
      filter.Q.setValueAtTime(q, ctx.currentTime);

      const g = ctx.createGain();
      g.gain.setValueAtTime(gainVal, ctx.currentTime);

      let lfo: OscillatorNode | null = null;
      if (lfoFreq && lfoDepth) {
        lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(lfoFreq, ctx.currentTime);
        lfoGain.gain.setValueAtTime(lfoDepth, ctx.currentTime);
        lfo.connect(lfoGain);
        lfoGain.connect(filter.frequency);
        lfo.start();
      }

      src.connect(filter);
      filter.connect(g);
      g.connect(bus);
      src.start();

      registerStop(() => {
        try {
          src.stop();
          lfo?.stop();
        } catch {
          // ignore
        }
      });
    };

    for (const layer of layers) {
      if (layer === 'rain') {
        startNoiseLoop('bandpass', 1550, 0.75, 0.36, true);
        startNoiseLoop('highpass', 3200, 0.5, 0.14, false);
      } else if (layer === 'thunder') {
        const triggerRumble = () => {
          if (this.activeToken !== token || !this.ctx || !this.busGain) return;
          const t0 = this.ctx.currentTime;
          const src = this.ctx.createBufferSource();
          src.buffer = this.createNoiseBuffer(this.ctx, 2.8, true);
          const lp = this.ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(120, t0);
          const g = this.ctx.createGain();
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.linearRampToValueAtTime(0.32, t0 + 0.35);
          g.gain.exponentialRampToValueAtTime(0.001, t0 + 2.6);
          src.connect(lp);
          lp.connect(g);
          g.connect(this.busGain);
          src.start(t0);
          src.stop(t0 + 2.7);
        };
        triggerRumble();
        const id = window.setInterval(triggerRumble, 4800);
        this.intervalIds.push(id);
      } else if (layer === 'spaceship') {
        const o1 = ctx.createOscillator();
        const o2 = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const g = ctx.createGain();
        o1.type = 'sawtooth';
        o2.type = 'sine';
        o1.frequency.setValueAtTime(58, now);
        o2.frequency.setValueAtTime(116.8, now);
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(185, now);
        g.gain.setValueAtTime(0.24, now);
        o1.connect(lp);
        o2.connect(lp);
        lp.connect(g);
        g.connect(bus);
        o1.start();
        o2.start();
        startNoiseLoop('lowpass', 240, 0.9, 0.14, true);
        registerStop(() => {
          try {
            o1.stop();
            o2.stop();
          } catch {
            // ignore
          }
        });
      } else if (layer === 'console') {
        const beep = () => {
          if (this.activeToken !== token || !this.ctx || !this.busGain) return;
          const t0 = this.ctx.currentTime;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'sine';
          const freqs = [920, 1240, 1480, 1760];
          osc.frequency.setValueAtTime(freqs[Math.floor(Math.random() * freqs.length)], t0);
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.linearRampToValueAtTime(0.11, t0 + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.14);
          osc.connect(g);
          g.connect(this.busGain);
          osc.start(t0);
          osc.stop(t0 + 0.16);
        };
        const id = window.setInterval(beep, 1650);
        this.intervalIds.push(id);
      } else if (layer === 'ocean') {
        startNoiseLoop('lowpass', 480, 0.85, 0.42, true, 0.15, 290);
      } else if (layer === 'foghorn') {
        const blowHorn = () => {
          if (this.activeToken !== token || !this.ctx || !this.busGain) return;
          const t0 = this.ctx.currentTime;
          const osc = this.ctx.createOscillator();
          const lp = this.ctx.createBiquadFilter();
          const g = this.ctx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(86, t0);
          osc.frequency.linearRampToValueAtTime(82, t0 + 1.8);
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(220, t0);
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.linearRampToValueAtTime(0.16, t0 + 0.4);
          g.gain.exponentialRampToValueAtTime(0.001, t0 + 2.1);
          osc.connect(lp);
          lp.connect(g);
          g.connect(this.busGain);
          osc.start(t0);
          osc.stop(t0 + 2.2);
        };
        blowHorn();
        const id = window.setInterval(blowHorn, 5200);
        this.intervalIds.push(id);
      } else if (layer === 'wind') {
        startNoiseLoop('bandpass', 520, 2.2, 0.28, true, 0.19, 210);
      } else if (layer === 'crickets') {
        const chirp = () => {
          if (this.activeToken !== token || !this.ctx || !this.busGain) return;
          for (let i = 0; i < 3; i++) {
            const t0 = this.ctx.currentTime + i * 0.085;
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(3850, t0);
            g.gain.setValueAtTime(0.0001, t0);
            g.gain.linearRampToValueAtTime(0.08, t0 + 0.015);
            g.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.055);
            osc.connect(g);
            g.connect(this.busGain);
            osc.start(t0);
            osc.stop(t0 + 0.06);
          }
        };
        chirp();
        const id = window.setInterval(chirp, 1900);
        this.intervalIds.push(id);
      } else if (layer === 'birds') {
        const bird = () => {
          if (this.activeToken !== token || !this.ctx || !this.busGain) return;
          const t0 = this.ctx.currentTime;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'sine';
          const f = 1750 + Math.random() * 550;
          osc.frequency.setValueAtTime(f, t0);
          osc.frequency.exponentialRampToValueAtTime(f * 1.35, t0 + 0.08);
          osc.frequency.exponentialRampToValueAtTime(f * 0.95, t0 + 0.16);
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.linearRampToValueAtTime(0.11, t0 + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.18);
          osc.connect(g);
          g.connect(this.busGain);
          osc.start(t0);
          osc.stop(t0 + 0.2);
        };
        bird();
        const id = window.setInterval(bird, 2400);
        this.intervalIds.push(id);
      } else if (layer === 'fire') {
        startNoiseLoop('lowpass', 280, 0.7, 0.26, true);
        const crackle = () => {
          if (this.activeToken !== token || !this.ctx || !this.busGain) return;
          const t0 = this.ctx.currentTime;
          const src = this.ctx.createBufferSource();
          src.buffer = this.createNoiseBuffer(this.ctx, 0.08, false);
          const hp = this.ctx.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.setValueAtTime(2400, t0);
          const g = this.ctx.createGain();
          g.gain.setValueAtTime(0.18, t0);
          g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.055);
          src.connect(hp);
          hp.connect(g);
          g.connect(this.busGain);
          src.start(t0);
          src.stop(t0 + 0.06);
        };
        const id = window.setInterval(crackle, 420);
        this.intervalIds.push(id);
      } else if (layer === 'clockwork') {
        let tickOdd = false;
        const tick = () => {
          if (this.activeToken !== token || !this.ctx || !this.busGain) return;
          const t0 = this.ctx.currentTime;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(tickOdd ? 1180 : 960, t0);
          osc.frequency.exponentialRampToValueAtTime(320, t0 + 0.03);
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.linearRampToValueAtTime(0.15, t0 + 0.004);
          g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.045);
          osc.connect(g);
          g.connect(this.busGain);
          osc.start(t0);
          osc.stop(t0 + 0.05);
          tickOdd = !tickOdd;
        };
        tick();
        const id = window.setInterval(tick, 520);
        this.intervalIds.push(id);
      } else if (layer === 'footsteps') {
        let stepAlt = false;
        const step = () => {
          if (this.activeToken !== token || !this.ctx || !this.busGain) return;
          const t0 = this.ctx.currentTime;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(stepAlt ? 142 : 128, t0);
          osc.frequency.exponentialRampToValueAtTime(48, t0 + 0.09);
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.linearRampToValueAtTime(0.24, t0 + 0.008);
          g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.11);
          osc.connect(g);
          g.connect(this.busGain);
          osc.start(t0);
          osc.stop(t0 + 0.12);
          stepAlt = !stepAlt;
        };
        step();
        const id = window.setInterval(step, 540);
        this.intervalIds.push(id);
      } else if (layer === 'chimes') {
        const notes = [880, 1174.66, 1396.91, 1760];
        let idx = 0;
        const chime = () => {
          if (this.activeToken !== token || !this.ctx || !this.busGain) return;
          const t0 = this.ctx.currentTime;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(notes[idx % notes.length], t0);
          g.gain.setValueAtTime(0.0001, t0);
          g.gain.linearRampToValueAtTime(0.11, t0 + 0.03);
          g.gain.exponentialRampToValueAtTime(0.0006, t0 + 0.9);
          osc.connect(g);
          g.connect(this.busGain);
          osc.start(t0);
          osc.stop(t0 + 0.95);
          idx += 1;
        };
        chime();
        const id = window.setInterval(chime, 1300);
        this.intervalIds.push(id);
      } else if (layer === 'city') {
        startNoiseLoop('lowpass', 360, 0.7, 0.25, true, 0.12, 95);
      } else {
        // 'room-tone'
        startNoiseLoop('lowpass', 240, 0.7, 0.16, true);
      }
    }

    return layers.map((id) => AMBIENT_LAYER_LABELS[id]);
  }

  public preview(cue: string, durationMs = 4500, onStop?: () => void): boolean {
    if (this.activeCue === cue) {
      this.stop();
      onStop?.();
      return false;
    }
    this.start(cue, { volume: 0.26 });
    this.timeoutId = window.setTimeout(() => {
      this.stop();
      onStop?.();
    }, durationMs);
    return true;
  }
}

export const studioAmbientAudio = new CinemaAmbientSfxEngine();

