import type { TuningParams } from '../types';

/**
 * 100% Web Audio API synthesized soundscape for LOOP HR: OVERTIME.
 * Zero external audio assets: synthesizes HVAC drone, fluorescent ballast buzz,
 * muffled 38th-floor rain, office IM PTSD pings, boss CRT gibberish, shove/shatter SFX,
 * footsteps, and tactile rotary dial detents.
 */
export class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private hvacGain: GainNode | null = null;
  private ballastGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private isUnlocked = false;

  private params: TuningParams;
  private nextPtsdPingTimer = 7.5;
  private nextHeartbeatTimer = 3.2;

  // Speech burst state for syncing South Park cut-jaw animation to audio syllables
  private speechEndTime = 0;
  private speechStartTime = 0;
  private speechSyllableSeed = 1;

  constructor(initialParams: TuningParams) {
    this.params = { ...initialParams };
  }

  public unlock(): void {
    if (this.isUnlocked && this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
    this.masterGain.gain.exponentialRampToValueAtTime(0.85, this.ctx.currentTime + 1.4);
    this.masterGain.connect(this.ctx.destination);

    this.setupContinuousBeds();
    this.isUnlocked = true;
    this.applyParams(this.params);
  }

  private createNoiseBuffer(durationSec: number, pink: boolean): AudioBuffer {
    const ctx = this.ctx!;
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    if (!pink) {
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buffer;
    }

    // Paul Kellet's refined pink noise approximation
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  private setupContinuousBeds(): void {
    const ctx = this.ctx!;
    const master = this.masterGain!;
    const pinkBuffer = this.createNoiseBuffer(6, true);

    // 1) Central HVAC low-frequency air-duct drone
    const hvacSource = ctx.createBufferSource();
    hvacSource.buffer = pinkBuffer;
    hvacSource.loop = true;

    const hvacLowpass = ctx.createBiquadFilter();
    hvacLowpass.type = 'lowpass';
    hvacLowpass.frequency.value = 128;
    hvacLowpass.Q.value = 1.1;

    const hvacTone = ctx.createOscillator();
    hvacTone.type = 'sine';
    hvacTone.frequency.value = 57;
    const hvacToneGain = ctx.createGain();
    hvacToneGain.gain.value = 0.035;

    const hvacLfo = ctx.createOscillator();
    hvacLfo.frequency.value = 0.09;
    const hvacLfoDepth = ctx.createGain();
    hvacLfoDepth.gain.value = 18;
    hvacLfo.connect(hvacLfoDepth);
    hvacLfoDepth.connect(hvacLowpass.frequency);

    this.hvacGain = ctx.createGain();
    this.hvacGain.gain.value = 0.22;

    hvacSource.connect(hvacLowpass);
    hvacLowpass.connect(this.hvacGain);
    hvacTone.connect(hvacToneGain);
    hvacToneGain.connect(this.hvacGain);
    this.hvacGain.connect(master);

    hvacSource.start();
    hvacTone.start();
    hvacLfo.start();

    // 2) Fluorescent tube ballast electrical buzz (100Hz + 200Hz subtle hum)
    const ballastOsc1 = ctx.createOscillator();
    ballastOsc1.type = 'sawtooth';
    ballastOsc1.frequency.value = 100;

    const ballastOsc2 = ctx.createOscillator();
    ballastOsc2.type = 'triangle';
    ballastOsc2.frequency.value = 200.4;

    const ballastBand = ctx.createBiquadFilter();
    ballastBand.type = 'bandpass';
    ballastBand.frequency.value = 240;
    ballastBand.Q.value = 3.2;

    this.ballastGain = ctx.createGain();
    this.ballastGain.gain.value = 0.018;

    ballastOsc1.connect(ballastBand);
    ballastOsc2.connect(ballastBand);
    ballastBand.connect(this.ballastGain);
    this.ballastGain.connect(master);

    ballastOsc1.start();
    ballastOsc2.start();

    // 3) Muffled 38th-floor rain hitting double-pane curtain glass
    const rainSource = ctx.createBufferSource();
    rainSource.buffer = pinkBuffer;
    rainSource.loop = true;

    const rainBand = ctx.createBiquadFilter();
    rainBand.type = 'bandpass';
    rainBand.frequency.value = 620;
    rainBand.Q.value = 0.55;

    const rainLow = ctx.createBiquadFilter();
    rainLow.type = 'lowpass';
    rainLow.frequency.value = 1550;

    const rainWindLfo = ctx.createOscillator();
    rainWindLfo.frequency.value = 0.14;
    const rainWindGain = ctx.createGain();
    rainWindGain.gain.value = 140;
    rainWindLfo.connect(rainWindGain);
    rainWindGain.connect(rainBand.frequency);

    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0.16;

    rainSource.connect(rainBand);
    rainBand.connect(rainLow);
    rainLow.connect(this.rainGain);
    this.rainGain.connect(master);

    rainSource.start();
    rainWindLfo.start();
  }

  public applyParams(params: TuningParams): void {
    this.params = { ...params };
    if (!this.ctx || !this.isUnlocked) return;

    const now = this.ctx.currentTime;
    const dread = this.params.overtimeDread;
    const ptsd = this.params.ptsdAudio;

    // Restrained, atmospheric mixing so ambient never overwhelms
    if (this.hvacGain) {
      this.hvacGain.gain.setTargetAtTime(0.11 + dread * 0.14 + ptsd * 0.08, now, 0.12);
    }
    if (this.ballastGain) {
      this.ballastGain.gain.setTargetAtTime(0.008 + dread * 0.018 + ptsd * 0.012, now, 0.12);
    }
    if (this.rainGain) {
      this.rainGain.gain.setTargetAtTime(0.08 + dread * 0.15, now, 0.12);
    }
  }

  public update(dt: number): void {
    if (!this.ctx || !this.isUnlocked || this.ctx.state !== 'running') return;

    const ptsd = this.params.ptsdAudio;
    const dread = this.params.overtimeDread;

    // Periodic eerie office IM notification chime ("叮咚")
    if (ptsd > 0.08) {
      this.nextPtsdPingTimer -= dt;
      if (this.nextPtsdPingTimer <= 0) {
        if (Math.random() < 0.78) {
          this.playOfficeImPing(0.16 + ptsd * 0.28);
        } else {
          this.playDistantPaChime(0.12 + ptsd * 0.18);
        }
        // Higher PTSD -> shorter interval between dreaded pings
        const baseMin = 24 - ptsd * 16.5;
        const baseMax = 34 - ptsd * 20;
        this.nextPtsdPingTimer = Math.max(5.5, baseMin + Math.random() * Math.max(2, baseMax - baseMin));
      }
    }

    // Subtle low heartbeat thump only when both dread & PTSD are elevated
    if (ptsd > 0.45 && dread > 0.45) {
      this.nextHeartbeatTimer -= dt;
      if (this.nextHeartbeatTimer <= 0) {
        this.playHeartbeatThump((ptsd - 0.4) * (dread - 0.35) * 0.48);
        this.nextHeartbeatTimer = 1.65 - ptsd * 0.45;
      }
    }
  }

  public triggerFlickerCrackle(intensity: number): void {
    if (!this.ctx || !this.masterGain || !this.isUnlocked || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140 + Math.random() * 120, now);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800 + Math.random() * 1400;
    filter.Q.value = 4;

    const amp = Math.min(0.06, 0.015 + intensity * 0.035);
    gain.gain.setValueAtTime(amp, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.05);
  }

  /** Office attendance card-reader punch-in beep */
  public playPunchInBeep(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1760, now);
    osc.frequency.setValueAtTime(2093, now + 0.065);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  /** Realistic corporate IM notification chime ("叮咚") with cold room echo */
  public playOfficeImPing(volume = 0.24): void {
    if (!this.ctx || !this.masterGain || !this.isUnlocked) return;
    const now = this.ctx.currentTime;

    const notes = Math.random() > 0.45 ? [1046.5, 1318.5] : [880, 1174.66];
    const delay = this.ctx.createDelay();
    delay.delayTime.value = 0.19;
    const feedback = this.ctx.createGain();
    feedback.gain.value = 0.28;
    const wet = this.ctx.createGain();
    wet.gain.value = 0.35;

    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(wet);
    wet.connect(this.masterGain);

    notes.forEach((freq, idx) => {
      const t = now + idx * 0.11;
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(volume * 0.38, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      gain.connect(delay);
      osc.start(t);
      osc.stop(t + 0.4);
    });
  }

  /** Hollow distant hallway PA chime */
  private playDistantPaChime(volume: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 950;
    filter.Q.value = 1.8;
    filter.connect(this.masterGain);

    [587.33, 493.88, 392.0].forEach((freq, idx) => {
      const t = now + idx * 0.24;
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(volume * 0.22, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      osc.connect(gain);
      gain.connect(filter);
      osc.start(t);
      osc.stop(t + 0.6);
    });
  }

  private playHeartbeatThump(volume: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const amp = Math.min(0.28, volume);
    [0, 0.22].forEach((offset, idx) => {
      const t = now + offset;
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 0 ? 58 : 48, t);
      osc.frequency.exponentialRampToValueAtTime(28, t + 0.16);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(idx === 0 ? amp : amp * 0.72, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  /** Synthesize robotic CRT speaker boss lecture syllables & sync jaw animation */
  public playBossSpeechBurst(durationSec = 2.6): void {
    this.unlock();
    const nowSec = performance.now() / 1000;
    this.speechStartTime = nowSec;
    this.speechEndTime = nowSec + durationSec;
    this.speechSyllableSeed = Math.floor(Math.random() * 1000) + 1;

    if (!this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const start = ctx.currentTime;

    // Radio/CRT speaker bandpass chain
    const speakerFilter = ctx.createBiquadFilter();
    speakerFilter.type = 'bandpass';
    speakerFilter.frequency.value = 1150;
    speakerFilter.Q.value = 1.4;

    const speechMaster = ctx.createGain();
    speechMaster.gain.value = 0.24;
    speakerFilter.connect(speechMaster);
    speechMaster.connect(this.masterGain);

    // Build rhythmic corporate-scolding syllable bursts
    const syllableCount = Math.floor(durationSec * 5.2);
    for (let i = 0; i < syllableCount; i++) {
      const t = start + i * (durationSec / syllableCount) + (Math.random() * 0.02);
      const len = 0.09 + Math.random() * 0.07;

      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      // Authoritative stern male-ish midrange fundamental with inflection jumps
      const basePitch = 112 + ((i * 23 + this.speechSyllableSeed) % 52);
      osc.frequency.setValueAtTime(basePitch, t);
      osc.frequency.linearRampToValueAtTime(basePitch * (0.86 + Math.random() * 0.26), t + len);

      const formant = ctx.createBiquadFilter();
      formant.type = 'bandpass';
      const vowelFreqs = [620, 880, 1280, 1650, 740];
      formant.frequency.setValueAtTime(vowelFreqs[(i + this.speechSyllableSeed) % vowelFreqs.length], t);
      formant.Q.value = 3.5;

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.75 + Math.random() * 0.25, t + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0001, t + len);

      osc.connect(formant);
      formant.connect(env);
      env.connect(speakerFilter);

      osc.start(t);
      osc.stop(t + len + 0.02);
    }
  }

  /** Returns 0..1 jaw openness synchronized to the active boss speech burst */
  public getSpeechEnvelope(): number {
    const nowSec = performance.now() / 1000;
    if (nowSec >= this.speechEndTime || nowSec < this.speechStartTime) {
      return 0;
    }
    const elapsed = nowSec - this.speechStartTime;
    const remaining = this.speechEndTime - nowSec;
    const fadeOut = Math.min(1, remaining / 0.25);

    // Fast mechanical choppy cadence (South Park cutout puppet feel)
    const waveA = Math.abs(Math.sin(elapsed * 16.5 + this.speechSyllableSeed));
    const waveB = Math.sin(elapsed * 7.2 + this.speechSyllableSeed * 0.3) * 0.5 + 0.5;
    const choppy = waveA * 0.72 + waveB * 0.28;
    return Math.min(1, Math.max(0, choppy * fadeOut));
  }

  /** Synthesize heavy dummy shove thud + CRT glass crack + static degauss zap */
  public playImpactShove(glitchIntensity = 0.4): void {
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // 1) Low physical dummy thud
    const thudOsc = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thudOsc.type = 'triangle';
    thudOsc.frequency.setValueAtTime(135, now);
    thudOsc.frequency.exponentialRampToValueAtTime(36, now + 0.16);
    thudGain.gain.setValueAtTime(0.42, now);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
    thudOsc.connect(thudGain);
    thudGain.connect(this.masterGain);
    thudOsc.start(now);
    thudOsc.stop(now + 0.21);

    // 2) Crisp CRT glass crack / static snap
    const noiseBuf = this.createNoiseBuffer(0.28, false);
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1800;

    const crackGain = ctx.createGain();
    crackGain.gain.setValueAtTime(0.24 + glitchIntensity * 0.18, now);
    crackGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14 + glitchIntensity * 0.12);

    noise.connect(hp);
    hp.connect(crackGain);
    crackGain.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 0.27);

    // 3) CRT degauss coil whine / electronic yelp
    const zapOsc = ctx.createOscillator();
    const zapGain = ctx.createGain();
    zapOsc.type = 'sawtooth';
    zapOsc.frequency.setValueAtTime(720 + glitchIntensity * 400, now);
    zapOsc.frequency.exponentialRampToValueAtTime(140, now + 0.22);
    zapGain.gain.setValueAtTime(0.11 + glitchIntensity * 0.08, now);
    zapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.23);
    zapOsc.connect(zapGain);
    zapGain.connect(this.masterGain);
    zapOsc.start(now);
    zapOsc.stop(now + 0.25);
  }

  /** Crisp mechanical rotary dial detent tick */
  public playDialTick(normalizedValue: number): void {
    if (!this.ctx || !this.masterGain || !this.isUnlocked || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    const base = 1150 + normalizedValue * 750;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.016);
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.018);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.02);
  }

  public playFootstep(): void {
    if (!this.ctx || !this.masterGain || !this.isUnlocked || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(95 + Math.random() * 25, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.055);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public playJump(isLand = false): void {
    if (!this.ctx || !this.masterGain || !this.isUnlocked || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    if (isLand) {
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(32, now + 0.09);
      gain.gain.setValueAtTime(0.11, now);
    } else {
      osc.frequency.setValueAtTime(120, now);
      osc.frequency.exponentialRampToValueAtTime(195, now + 0.06);
      gain.gain.setValueAtTime(0.05, now);
    }
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }
}
