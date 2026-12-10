import type { Track } from '../types/music';

// 10ms silent WAV data URI to unlock HTMLAudioElement synchronously inside iOS Safari user gestures
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

class MusicFoxAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private stepTimer: number | null = null;
  private currentStep = 0;
  private currentTrack: Track | null = null;
  private isPlaying = false;
  private volume = 0.75;
  private muted = false;
  private noiseBuffer: AudioBuffer | null = null;
  private htmlAudio: HTMLAudioElement | null = null;
  private htmlAudioUnlocked = false;
  private htmlAudioSrcActive = false;
  private onTimeUpdateCb?: (sec: number) => void;
  private onDurationChangeCb?: (sec: number) => void;
  private onEndedCb?: () => void;
  private onErrorCb?: () => void;

  public setCallbacks(cbs: {
    onTimeUpdate?: (sec: number) => void;
    onDurationChange?: (sec: number) => void;
    onEnded?: () => void;
    onError?: () => void;
  }) {
    this.onTimeUpdateCb = cbs.onTimeUpdate;
    this.onDurationChangeCb = cbs.onDurationChange;
    this.onEndedCb = cbs.onEnded;
    this.onErrorCb = cbs.onError;
  }

  public hasHtmlAudio(): boolean {
    return this.htmlAudio !== null && this.htmlAudioSrcActive;
  }

  public async promptCast(): Promise<'opened' | 'no-media' | 'unsupported'> {
    if (!this.htmlAudio) return 'no-media';
    const remote = (this.htmlAudio as HTMLAudioElement & {
      remote?: { prompt?: () => Promise<void> };
    }).remote;
    if (!remote?.prompt) return 'unsupported';
    try {
      await remote.prompt();
      return 'opened';
    } catch {
      return 'unsupported';
    }
  }

  private ensureContext() {
    try {
      const navWithSession = navigator as unknown as {
        audioSession?: { type: string };
      };
      if (navWithSession.audioSession && navWithSession.audioSession.type !== 'playback') {
        navWithSession.audioSession.type = 'playback';
      }

      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 128;
        this.analyser.smoothingTimeConstant = 0.8;

        this.masterGain.connect(this.analyser);
        this.analyser.connect(this.ctx.destination);
        this.masterGain.gain.value = this.muted ? 0 : this.volume * 0.45;
        this.applyVolume();
        this.createNoiseBuffer();
      }
      if (this.ctx.state !== 'running') {
        void this.ctx.resume().catch(() => {
          // ignore autoplay resume restriction until user gesture
        });
      }
    } catch {
      // ignore AudioContext initialization failures in restricted environments
    }
  }

  private ensureHtmlAudioElement(): HTMLAudioElement | null {
    if (typeof Audio === 'undefined') return null;
    if (this.htmlAudio) return this.htmlAudio;

    const audio = new Audio();
    audio.preload = 'auto';
    audio.setAttribute('playsinline', '');
    audio.volume = this.muted ? 0 : this.volume;

    audio.addEventListener('timeupdate', () => {
      if (this.htmlAudio === audio && this.htmlAudioSrcActive) {
        this.onTimeUpdateCb?.(Math.floor(audio.currentTime));
      }
    });
    audio.addEventListener('durationchange', () => {
      if (
        this.htmlAudio === audio &&
        this.htmlAudioSrcActive &&
        Number.isFinite(audio.duration) &&
        audio.duration > 0
      ) {
        this.onDurationChangeCb?.(Math.round(audio.duration));
      }
    });
    audio.addEventListener('ended', () => {
      if (this.htmlAudio === audio && this.htmlAudioSrcActive) {
        this.isPlaying = false;
        this.onEndedCb?.();
      }
    });
    audio.addEventListener('error', () => {
      if (this.htmlAudio === audio && this.htmlAudioSrcActive) {
        this.isPlaying = false;
        this.onErrorCb?.();
      }
    });

    this.htmlAudio = audio;
    return audio;
  }

  /**
   * Must be called synchronously inside a user gesture (click / touchend) on iOS Safari
   * so both WebAudio AudioContext and the persistent HTMLAudioElement are unlocked
   * before any async URL fetch completes.
   */
  public unlockFromGesture() {
    this.ensureContext();
    if (this.ctx) {
      try {
        if (this.ctx.state !== 'running') {
          void this.ctx.resume().catch(() => {});
        }
        const silentBuf = this.ctx.createBuffer(1, 1, 22050);
        const src = this.ctx.createBufferSource();
        src.buffer = silentBuf;
        src.connect(this.ctx.destination);
        src.start(0);
      } catch {
        // ignore WebAudio unlock error
      }
    }

    if (!this.htmlAudioUnlocked) {
      const audio = this.ensureHtmlAudioElement();
      if (audio && !this.htmlAudioSrcActive) {
        this.htmlAudioUnlocked = true;
        audio.src = SILENT_WAV_DATA_URI;
        void audio.play().then(
          () => {
            if (!this.htmlAudioSrcActive) {
              audio.pause();
            }
          },
          () => {
            this.htmlAudioUnlocked = false;
          }
        );
      }
    }
  }

  private createNoiseBuffer() {
    if (!this.ctx) return;
    const bufferSize = this.ctx.sampleRate * 0.5;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  private applyVolume() {
    if (this.htmlAudio) {
      this.htmlAudio.volume = this.muted ? 0 : this.volume;
    }
    if (!this.masterGain || !this.ctx) return;
    const target = this.muted ? 0 : this.volume * 0.45;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.03);
  }

  public setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    this.applyVolume();
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    this.applyVolume();
  }

  public start(track: Track, startStep = 0) {
    this.ensureContext();
    this.stopScheduler();
    this.stopHtmlAudio();
    this.currentTrack = track;
    this.currentStep = startStep;
    this.isPlaying = true;

    const mediaSrc = track.audioUrl || track.videoUrl;
    if (mediaSrc) {
      const audio = this.ensureHtmlAudioElement();
      if (!audio) return;
      this.htmlAudioSrcActive = true;
      this.htmlAudioUnlocked = true;
      audio.volume = this.muted ? 0 : this.volume;
      audio.src = mediaSrc;
      audio.currentTime = 0;

      void audio.play().catch((err: unknown) => {
        if (this.htmlAudio !== audio || !this.htmlAudioSrcActive) return;
        const errName = err instanceof DOMException ? err.name : '';
        if (errName === 'AbortError') return;
        this.isPlaying = false;
        if (errName !== 'NotAllowedError') {
          this.onErrorCb?.();
        }
      });
      return;
    }

    const stepMs = (60 / track.audio.bpm / 4) * 1000; // 16th note
    this.tick();
    this.stepTimer = window.setInterval(() => this.tick(), stepMs);
  }

  public pause() {
    this.isPlaying = false;
    this.stopScheduler();
    if (this.htmlAudio) {
      this.htmlAudio.pause();
    }
  }

  public resume(track: Track) {
    this.unlockFromGesture();
    if (!this.isPlaying) {
      if ((track.audioUrl || track.videoUrl) && this.htmlAudio && this.htmlAudioSrcActive) {
        this.isPlaying = true;
        void this.htmlAudio.play().catch((err: unknown) => {
          const errName = err instanceof DOMException ? err.name : '';
          if (errName === 'AbortError') return;
          this.isPlaying = false;
          if (errName !== 'NotAllowedError') {
            this.onErrorCb?.();
          }
        });
      } else {
        this.start(track, this.currentStep);
      }
    }
  }

  public seekToProgress(progressRatio: number) {
    if (!this.currentTrack) return;
    if (this.htmlAudio && Number.isFinite(this.htmlAudio.duration)) {
      this.htmlAudio.currentTime = progressRatio * this.htmlAudio.duration;
    }
    this.currentStep = Math.floor(progressRatio * 64) % 64;
  }

  private stopHtmlAudio() {
    this.htmlAudioSrcActive = false;
    if (this.htmlAudio) {
      this.htmlAudio.pause();
    }
  }

  private stopScheduler() {
    if (this.stepTimer !== null) {
      window.clearInterval(this.stepTimer);
      this.stepTimer = null;
    }
  }

  public getFrequencyData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser || !this.isPlaying) {
      target.fill(0);
      return false;
    }
    this.analyser.getByteFrequencyData(target);
    return true;
  }

  private tick() {
    if (!this.ctx || !this.masterGain || !this.currentTrack || !this.isPlaying) return;
    const now = this.ctx.currentTime;
    const { chords, synthType, bpm } = this.currentTrack.audio;
    const stepInBar = this.currentStep % 16;
    const barIndex = Math.floor(this.currentStep / 16) % chords.length;
    const chord = chords[barIndex];
    const stepDuration = 60 / bpm / 4;

    // 1. Pad / Chord on beat 1 (and beat 3 for some styles)
    if (stepInBar === 0) {
      this.playChord(chord, now, stepDuration * 14, synthType);
    } else if (stepInBar === 8 && (synthType === 'pop' || synthType === 'synthwave')) {
      this.playChord(chord, now, stepDuration * 6, synthType, 0.55);
    }

    // 2. Bassline
    const bassNote = chord[0] - 12;
    if (synthType === 'hiphop') {
      if (stepInBar === 0 || stepInBar === 6 || stepInBar === 10) {
        this.playBass(bassNote, now, stepDuration * 4, 'sine', 0.55);
      }
    } else if (synthType === 'synthwave' || synthType === 'pop') {
      if (stepInBar % 2 === 0) {
        const octaveOffset = stepInBar % 4 === 2 ? 12 : 0;
        this.playBass(bassNote + octaveOffset, now, stepDuration * 1.6, 'sawtooth', 0.28);
      }
    } else {
      if (stepInBar === 0 || stepInBar === 8) {
        this.playBass(bassNote, now, stepDuration * 6, 'triangle', 0.35);
      }
    }

    // 3. Melodic Arpeggio / Pluck
    const arpPattern = [0, 2, 1, 3, 2, 1, 3, 2];
    if (stepInBar % 2 === 0) {
      const idx = (stepInBar / 2 + barIndex) % arpPattern.length;
      const note = chord[arpPattern[idx] % chord.length] + (stepInBar === 12 ? 12 : 0);
      if (synthType !== 'hiphop' || stepInBar % 4 === 0) {
        this.playPluck(note, now, stepDuration * 1.8, synthType);
      }
    }

    // 4. Drums
    const kickSteps =
      synthType === 'pop' || synthType === 'synthwave'
        ? [0, 4, 8, 12]
        : synthType === 'hiphop'
          ? [0, 3, 10]
          : [0, 8, 10];
    if (kickSteps.includes(stepInBar)) {
      this.playKick(now, synthType === 'hiphop' ? 0.65 : 0.48);
    }

    if (stepInBar === 4 || stepInBar === 12) {
      this.playSnare(now, synthType === 'lofi' || synthType === 'acoustic' ? 0.14 : 0.24);
    }

    if (synthType !== 'acoustic' && (stepInBar % 2 === 0 || (synthType === 'hiphop' && stepInBar % 2 === 1))) {
      this.playHiHat(now, stepInBar % 4 === 2 ? 0.09 : 0.045);
    }

    this.currentStep = (this.currentStep + 1) % (chords.length * 16);
  }

  private playChord(
    notes: number[],
    time: number,
    duration: number,
    synthType: Track['audio']['synthType'],
    gainScale = 1
  ) {
    if (!this.ctx || !this.masterGain) return;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(
      synthType === 'lofi' ? 950 : synthType === 'acoustic' ? 1400 : 2100,
      time
    );

    const chordGain = this.ctx.createGain();
    const peak = (synthType === 'lofi' ? 0.08 : 0.065) * gainScale;
    chordGain.gain.setValueAtTime(0.001, time);
    chordGain.gain.linearRampToValueAtTime(peak, time + 0.06);
    chordGain.gain.exponentialRampToValueAtTime(0.001, time + duration);

    filter.connect(chordGain);
    chordGain.connect(this.masterGain);

    notes.forEach((midi) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = synthType === 'synthwave' ? 'sawtooth' : synthType === 'lofi' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(midiToFreq(midi), time);
      osc.connect(filter);
      osc.start(time);
      osc.stop(time + duration + 0.05);
    });
  }

  private playBass(
    midi: number,
    time: number,
    duration: number,
    type: OscillatorType,
    peak: number
  ) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(midiToFreq(midi), time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, time);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(time);
    osc.stop(time + duration + 0.03);
  }

  private playPluck(
    midi: number,
    time: number,
    duration: number,
    synthType: Track['audio']['synthType']
  ) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = synthType === 'acoustic' ? 'triangle' : synthType === 'synthwave' ? 'square' : 'sine';
    osc.frequency.setValueAtTime(midiToFreq(midi), time);

    const peak = synthType === 'synthwave' ? 0.045 : 0.08;
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(time);
    osc.stop(time + duration + 0.03);
  }

  private playKick(time: number, peak: number) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(135, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.12);

    gain.gain.setValueAtTime(peak, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.24);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(time);
    osc.stop(time + 0.26);
  }

  private playSnare(time: number, peak: number) {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const source = this.ctx.createBufferSource();
    source.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1800, time);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(peak, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.14);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    source.start(time);
    source.stop(time + 0.16);
  }

  private playHiHat(time: number, peak: number) {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const source = this.ctx.createBufferSource();
    source.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(7500, time);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(peak, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.05);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    source.start(time);
    source.stop(time + 0.06);
  }
}

export const audioEngine = new MusicFoxAudioEngine();
