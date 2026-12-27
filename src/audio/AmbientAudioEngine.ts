import type { PortalColor, TuningParams } from '../types';

/**
 * 100% Web Audio API procedural sound engine for LOOP HR: OVERTIME (Stage 2).
 * Zero external audio files — master bus includes a DynamicsCompressorNode limiter
 * so rapid portal loops, wall slams, and screams stay punchy, crisp, and clip-free.
 *
 * Synthesizes:
 * - Restrained late-night beds: HVAC drone, fluorescent ballast buzz, muffled rain
 * - Office PTSD cues: penetrating IM "叮咚" chime, cold HR mic-open "滴——" PA beep, heartbeat
 * - Mechanisms: Blue/Orange portal gun blasts, speed-scaled portal whoosh, continuous
 *   E-key gravity beam magnetic hum, pneumatic launch pad spring "咣当", incinerator roast &
 *   ceiling chute respawn "咚"
 * - Impact & Voice: heavy wall slam + CRT glass shatter + electric short-circuit "滋啦",
 *   and speed-pitched comedic boss scream / corporate gibberish synced to cut-jaw animation
 */
export class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private hvacGain: GainNode | null = null;
  private ballastGain: GainNode | null = null;
  private rainGain: GainNode | null = null;

  // Continuous gravity-beam magnetic hum nodes
  private gravityGain: GainNode | null = null;
  private gravityOscA: OscillatorNode | null = null;
  private gravityOscB: OscillatorNode | null = null;
  private gravityBeamActive = false;

  // Shared reusable chamber echo bus for IM chimes (prevents DelayNode leak)
  private imEchoSend: GainNode | null = null;

  // Reusable noise buffers
  private pinkNoiseBuf: AudioBuffer | null = null;
  private whiteNoiseBuf: AudioBuffer | null = null;

  private isUnlocked = false;
  private params: TuningParams;
  private nextPtsdPingTimer = 9.0;
  private nextHeartbeatTimer = 3.2;

  // Speech / scream envelope state for South Park cut-jaw animation
  private speechEndTime = 0;
  private speechStartTime = 0;
  private speechSyllableSeed = 1;
  private speechIsScream = false;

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

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    // Master compressor protects against clipping when multiple collisions & portal loops overlap
    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -11;
    this.compressor.knee.value = 14;
    this.compressor.ratio.value = 7.5;
    this.compressor.attack.value = 0.004;
    this.compressor.release.value = 0.16;
    this.compressor.connect(this.ctx.destination);

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
    this.masterGain.gain.exponentialRampToValueAtTime(0.9, this.ctx.currentTime + 0.9);
    this.masterGain.connect(this.compressor);

    // Single reusable echo delay loop for all IM pings (zero AudioNode leak)
    const imDelay = this.ctx.createDelay();
    imDelay.delayTime.value = 0.18;
    const imFeedback = this.ctx.createGain();
    imFeedback.gain.value = 0.25;
    const imWet = this.ctx.createGain();
    imWet.gain.value = 0.32;
    this.imEchoSend = this.ctx.createGain();
    this.imEchoSend.gain.value = 1.0;

    this.imEchoSend.connect(imDelay);
    imDelay.connect(imFeedback);
    imFeedback.connect(imDelay);
    imDelay.connect(imWet);
    imWet.connect(this.masterGain);

    this.pinkNoiseBuf = this.createNoiseBuffer(5, true);
    this.whiteNoiseBuf = this.createNoiseBuffer(2.5, false);

    this.setupContinuousBeds();
    this.setupGravityBeamLoop();
    this.isUnlocked = true;
    this.applyParams(this.params);
  }

  private canPlayOneShot(): boolean {
    return Boolean(this.ctx && this.masterGain && this.isUnlocked && this.ctx.state === 'running');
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

    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
      b6 = white * 0.115926;
    }
    return buffer;
  }

  private setupContinuousBeds(): void {
    const ctx = this.ctx!;
    const master = this.masterGain!;
    const pinkBuffer = this.pinkNoiseBuf!;

    // 1) Central HVAC low-frequency air-duct drone (kept restrained below interactive SFX)
    const hvacSource = ctx.createBufferSource();
    hvacSource.buffer = pinkBuffer;
    hvacSource.loop = true;

    const hvacLowpass = ctx.createBiquadFilter();
    hvacLowpass.type = 'lowpass';
    hvacLowpass.frequency.value = 122;
    hvacLowpass.Q.value = 1.0;

    const hvacTone = ctx.createOscillator();
    hvacTone.type = 'sine';
    hvacTone.frequency.value = 56;
    const hvacToneGain = ctx.createGain();
    hvacToneGain.gain.value = 0.028;

    const hvacLfo = ctx.createOscillator();
    hvacLfo.frequency.value = 0.09;
    const hvacLfoDepth = ctx.createGain();
    hvacLfoDepth.gain.value = 16;
    hvacLfo.connect(hvacLfoDepth);
    hvacLfoDepth.connect(hvacLowpass.frequency);

    this.hvacGain = ctx.createGain();
    this.hvacGain.gain.value = 0.12;

    hvacSource.connect(hvacLowpass);
    hvacLowpass.connect(this.hvacGain);
    hvacTone.connect(hvacToneGain);
    hvacToneGain.connect(this.hvacGain);
    this.hvacGain.connect(master);

    hvacSource.start();
    hvacTone.start();
    hvacLfo.start();

    // 2) Fluorescent tube ballast electrical buzz (quiet background texture)
    const ballastOsc1 = ctx.createOscillator();
    ballastOsc1.type = 'sawtooth';
    ballastOsc1.frequency.value = 100;

    const ballastOsc2 = ctx.createOscillator();
    ballastOsc2.type = 'triangle';
    ballastOsc2.frequency.value = 200.4;

    const ballastBand = ctx.createBiquadFilter();
    ballastBand.type = 'bandpass';
    ballastBand.frequency.value = 240;
    ballastBand.Q.value = 3.4;

    this.ballastGain = ctx.createGain();
    this.ballastGain.gain.value = 0.012;

    ballastOsc1.connect(ballastBand);
    ballastOsc2.connect(ballastBand);
    ballastBand.connect(this.ballastGain);
    this.ballastGain.connect(master);

    ballastOsc1.start();
    ballastOsc2.start();

    // 3) Muffled 38th-floor rain hitting thick curtain glass
    const rainSource = ctx.createBufferSource();
    rainSource.buffer = pinkBuffer;
    rainSource.loop = true;

    const rainBand = ctx.createBiquadFilter();
    rainBand.type = 'bandpass';
    rainBand.frequency.value = 640;
    rainBand.Q.value = 0.55;

    const rainLow = ctx.createBiquadFilter();
    rainLow.type = 'lowpass';
    rainLow.frequency.value = 1500;

    const rainWindLfo = ctx.createOscillator();
    rainWindLfo.frequency.value = 0.14;
    const rainWindGain = ctx.createGain();
    rainWindGain.gain.value = 130;
    rainWindLfo.connect(rainWindGain);
    rainWindGain.connect(rainBand.frequency);

    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0.1;

    rainSource.connect(rainBand);
    rainBand.connect(rainLow);
    rainLow.connect(this.rainGain);
    this.rainGain.connect(master);

    rainSource.start();
    rainWindLfo.start();
  }

  /** Continuous low-frequency magnetic hum for E-key Gravity Beam */
  private setupGravityBeamLoop(): void {
    const ctx = this.ctx!;
    const master = this.masterGain!;

    this.gravityOscA = ctx.createOscillator();
    this.gravityOscA.type = 'sine';
    this.gravityOscA.frequency.value = 84;

    this.gravityOscB = ctx.createOscillator();
    this.gravityOscB.type = 'triangle';
    this.gravityOscB.frequency.value = 128.5;

    const lfo = ctx.createOscillator();
    lfo.frequency.value = 5.4;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 6.5;
    lfo.connect(lfoDepth);
    lfoDepth.connect(this.gravityOscB.frequency);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    filter.Q.value = 2.4;

    this.gravityGain = ctx.createGain();
    this.gravityGain.gain.value = 0.0001;

    this.gravityOscA.connect(filter);
    this.gravityOscB.connect(filter);
    filter.connect(this.gravityGain);
    this.gravityGain.connect(master);

    this.gravityOscA.start();
    this.gravityOscB.start();
    lfo.start();
  }

  public setGravityBeamActive(active: boolean): void {
    if (this.gravityBeamActive === active) return;
    this.gravityBeamActive = active;
    if (!this.ctx || !this.gravityGain || !this.isUnlocked) return;
    const now = this.ctx.currentTime;
    this.gravityGain.gain.cancelScheduledValues(now);
    this.gravityGain.gain.setTargetAtTime(active ? 0.19 : 0.0001, now, active ? 0.045 : 0.06);
  }

  public applyParams(params: TuningParams): void {
    this.params = { ...params };
    if (!this.ctx || !this.isUnlocked) return;

    const now = this.ctx.currentTime;
    const dread = this.params.overtimeDread;
    const ptsd = this.params.ptsdAudio;

    // Carefully balanced ambient bed so interactive SFX always cut cleanly through
    if (this.hvacGain) {
      this.hvacGain.gain.setTargetAtTime(0.065 + dread * 0.085 + ptsd * 0.045, now, 0.12);
    }
    if (this.ballastGain) {
      this.ballastGain.gain.setTargetAtTime(0.005 + dread * 0.011 + ptsd * 0.008, now, 0.12);
    }
    if (this.rainGain) {
      this.rainGain.gain.setTargetAtTime(0.055 + dread * 0.095, now, 0.12);
    }
  }

  public update(dt: number): void {
    if (!this.ctx || !this.isUnlocked || this.ctx.state !== 'running') return;

    const ptsd = this.params.ptsdAudio;
    const dread = this.params.overtimeDread;

    if (ptsd > 0.08) {
      this.nextPtsdPingTimer -= dt;
      if (this.nextPtsdPingTimer <= 0) {
        if (Math.random() < 0.8) {
          this.playOfficeImPing(0.24 + ptsd * 0.3);
        } else {
          this.playHrBroadcastMicBeep(0.2 + ptsd * 0.18);
        }
        const baseMin = 24 - ptsd * 15.5;
        const baseMax = 35 - ptsd * 19;
        this.nextPtsdPingTimer = Math.max(6.2, baseMin + Math.random() * Math.max(2, baseMax - baseMin));
      }
    }

    if (ptsd > 0.5 && dread > 0.5) {
      this.nextHeartbeatTimer -= dt;
      if (this.nextHeartbeatTimer <= 0) {
        this.playHeartbeatThump((ptsd - 0.45) * (dread - 0.42) * 0.36);
        this.nextHeartbeatTimer = 1.75 - ptsd * 0.48;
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

    const amp = Math.min(0.055, 0.014 + intensity * 0.03);
    gain.gain.setValueAtTime(amp, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.048);
  }

  /** Office attendance badge-reader punch-in beep */
  public playPunchInBeep(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1760, now);
    osc.frequency.setValueAtTime(2093, now + 0.065);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  /** Piercing corporate IM notification chime ("叮咚") with shared reusable chamber echo */
  public playOfficeImPing(volume = 0.36): void {
    if (!this.canPlayOneShot()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;

    const notes = Math.random() > 0.45 ? [1174.66, 1567.98] : [1046.5, 1318.51];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.1;
      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(freq * 2, t);

      const overtoneGain = ctx.createGain();
      overtoneGain.gain.value = 0.16;

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(volume * 0.46, t + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);

      osc.connect(gain);
      overtone.connect(overtoneGain);
      overtoneGain.connect(gain);
      gain.connect(this.masterGain!);
      if (this.imEchoSend) gain.connect(this.imEchoSend);

      osc.start(t);
      overtone.start(t);
      osc.stop(t + 0.38);
      overtone.stop(t + 0.38);
    });
  }

  /** Cold electronic HR intercom mic-open "滴——" + hollow PA announcement cue */
  public playHrBroadcastMicBeep(volume = 0.3): void {
    if (!this.canPlayOneShot()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1450;
    filter.Q.value = 1.9;
    filter.connect(this.masterGain!);

    const beep = ctx.createOscillator();
    const beepGain = ctx.createGain();
    beep.type = 'sine';
    beep.frequency.setValueAtTime(1480, now);
    beep.frequency.setValueAtTime(1180, now + 0.14);
    beepGain.gain.setValueAtTime(0.0001, now);
    beepGain.gain.linearRampToValueAtTime(volume * 0.55, now + 0.008);
    beepGain.gain.setValueAtTime(volume * 0.45, now + 0.18);
    beepGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
    beep.connect(beepGain);
    beepGain.connect(filter);
    beep.start(now);
    beep.stop(now + 0.4);

    // Properly attenuated radio static click routed through clickGain BEFORE filter!
    if (this.whiteNoiseBuf) {
      const click = ctx.createBufferSource();
      click.buffer = this.whiteNoiseBuf;
      const clickGain = ctx.createGain();
      clickGain.gain.setValueAtTime(volume * 0.18, now);
      clickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
      click.connect(clickGain);
      clickGain.connect(filter);
      click.start(now);
      click.stop(now + 0.038);
    }
  }

  /** Sci-fi Blue / Orange Portal Gun firing sound with distinct pitch signatures */
  public playPortalFire(color: PortalColor): void {
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const isBlue = color === 'blue';
    const startFreq = isBlue ? 980 : 690;
    const endFreq = isBlue ? 290 : 195;

    const osc = ctx.createOscillator();
    osc.type = isBlue ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.19);

    const oscSub = ctx.createOscillator();
    oscSub.type = 'sine';
    oscSub.frequency.setValueAtTime(startFreq * 1.5, now);
    oscSub.frequency.exponentialRampToValueAtTime(endFreq * 0.5, now + 0.22);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(isBlue ? 3600 : 2400, now);
    lp.frequency.exponentialRampToValueAtTime(420, now + 0.22);
    lp.Q.value = 4.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

    osc.connect(lp);
    oscSub.connect(lp);
    lp.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    oscSub.start(now);
    osc.stop(now + 0.26);
    oscSub.stop(now + 0.26);

    if (this.whiteNoiseBuf) {
      const pop = ctx.createBufferSource();
      pop.buffer = this.whiteNoiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = isBlue ? 2800 : 1900;
      bp.Q.value = 2.0;
      const popGain = ctx.createGain();
      popGain.gain.setValueAtTime(0.18, now);
      popGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
      pop.connect(bp);
      bp.connect(popGain);
      popGain.connect(this.masterGain);
      pop.start(now);
      pop.stop(now + 0.07);
    }
  }

  /** Muted fizzle when shooting non-portalable surface */
  public playPortalInvalid(): void {
    if (!this.canPlayOneShot()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.linearRampToValueAtTime(110, now + 0.09);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 500;
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  /** High-speed portal transit air whoosh + Doppler warp */
  public playPortalWhoosh(speed: number): void {
    if (!this.canPlayOneShot()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const normSpeed = Math.min(1, Math.max(0.15, speed / 30));

    if (this.pinkNoiseBuf) {
      const src = ctx.createBufferSource();
      src.buffer = this.pinkNoiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.6;
      bp.frequency.setValueAtTime(240 + normSpeed * 320, now);
      bp.frequency.exponentialRampToValueAtTime(1400 + normSpeed * 1600, now + 0.09);
      bp.frequency.exponentialRampToValueAtTime(260, now + 0.28);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.26 + normSpeed * 0.24, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);

      src.connect(bp);
      bp.connect(gain);
      gain.connect(this.masterGain!);
      src.start(now);
      src.stop(now + 0.32);
    }

    const tone = ctx.createOscillator();
    tone.type = 'sine';
    tone.frequency.setValueAtTime(260 + normSpeed * 220, now);
    tone.frequency.exponentialRampToValueAtTime(520 + normSpeed * 420, now + 0.14);
    const tGain = ctx.createGain();
    tGain.gain.setValueAtTime(0.14 + normSpeed * 0.1, now);
    tGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    tone.connect(tGain);
    tGain.connect(this.masterGain!);
    tone.start(now);
    tone.stop(now + 0.2);
  }

  /** Crisp magnetic lock-on / power-throw chirp for Gravity Beam */
  public playGravityAction(isThrow: boolean): void {
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = isThrow ? 'sawtooth' : 'sine';
    if (isThrow) {
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(135, now + 0.14);
      gain.gain.setValueAtTime(0.24, now);
    } else {
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(540, now + 0.09);
      gain.gain.setValueAtTime(0.18, now);
    }
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1600;
    osc.connect(lp);
    lp.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  /** Kinetic Launch Pad crisp metallic spring "咣当" pneumatic catapult sound */
  public playLaunchPadBoing(): void {
    if (!this.canPlayOneShot()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;

    const spring = ctx.createOscillator();
    spring.type = 'triangle';
    spring.frequency.setValueAtTime(145, now);
    spring.frequency.exponentialRampToValueAtTime(520, now + 0.11);
    spring.frequency.exponentialRampToValueAtTime(260, now + 0.28);

    const clack = ctx.createOscillator();
    clack.type = 'sawtooth';
    clack.frequency.setValueAtTime(340, now);
    clack.frequency.exponentialRampToValueAtTime(920, now + 0.08);

    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.36, now);
    sGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

    spring.connect(sGain);
    clack.connect(sGain);
    sGain.connect(this.masterGain!);
    spring.start(now);
    clack.start(now);
    spring.stop(now + 0.36);
    clack.stop(now + 0.14);

    if (this.whiteNoiseBuf) {
      const air = ctx.createBufferSource();
      air.buffer = this.whiteNoiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1800;
      bp.Q.value = 1.0;
      const aGain = ctx.createGain();
      aGain.gain.setValueAtTime(0.24, now);
      aGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      air.connect(bp);
      bp.connect(aGain);
      aGain.connect(this.masterGain!);
      air.start(now);
      air.stop(now + 0.24);
    }
  }

  /** HR Optimization Incinerator blazing combustion roar */
  public playIncineratorBurn(): void {
    if (!this.canPlayOneShot()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;

    if (this.pinkNoiseBuf) {
      const fire = ctx.createBufferSource();
      fire.buffer = this.pinkNoiseBuf;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1100, now);
      lp.frequency.exponentialRampToValueAtTime(260, now + 1.1);
      lp.Q.value = 2.0;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.46, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.25);

      fire.connect(lp);
      lp.connect(gain);
      gain.connect(this.masterGain!);
      fire.start(now);
      fire.stop(now + 1.3);
    }

    const boom = ctx.createOscillator();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(98, now);
    boom.frequency.exponentialRampToValueAtTime(34, now + 0.45);
    const bGain = ctx.createGain();
    bGain.gain.setValueAtTime(0.42, now);
    bGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
    boom.connect(bGain);
    bGain.connect(this.masterGain!);
    boom.start(now);
    boom.stop(now + 0.52);

    const ding = ctx.createOscillator();
    ding.type = 'sine';
    ding.frequency.setValueAtTime(1046.5, now + 0.35);
    const dGain = ctx.createGain();
    dGain.gain.setValueAtTime(0.0001, now + 0.35);
    dGain.gain.linearRampToValueAtTime(0.22, now + 0.37);
    dGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
    ding.connect(dGain);
    dGain.connect(this.masterGain!);
    ding.start(now + 0.35);
    ding.stop(now + 0.95);
  }

  /** Ceiling pneumatic tube "咚" drop when respawning a fresh Boss Dummy */
  public playRespawnPipeDrop(): void {
    if (!this.canPlayOneShot()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;

    const tube = ctx.createOscillator();
    tube.type = 'triangle';
    tube.frequency.setValueAtTime(320, now);
    tube.frequency.exponentialRampToValueAtTime(86, now + 0.24);
    const tGain = ctx.createGain();
    tGain.gain.setValueAtTime(0.36, now);
    tGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
    tube.connect(tGain);
    tGain.connect(this.masterGain!);
    tube.start(now);
    tube.stop(now + 0.34);

    const clang = ctx.createOscillator();
    clang.type = 'sine';
    clang.frequency.setValueAtTime(168, now + 0.04);
    clang.frequency.exponentialRampToValueAtTime(52, now + 0.26);
    const cGain = ctx.createGain();
    cGain.gain.setValueAtTime(0.4, now + 0.04);
    cGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
    clang.connect(cGain);
    cGain.connect(this.masterGain!);
    clang.start(now + 0.04);
    clang.stop(now + 0.32);
  }

  /** Dramatic observation-room glass shatter burst */
  public playGlassBreak(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    if (this.whiteNoiseBuf) {
      const burst = ctx.createBufferSource();
      burst.buffer = this.whiteNoiseBuf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 2600;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.38, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.35);
      burst.connect(hp);
      hp.connect(g);
      g.connect(this.masterGain);
      burst.start(now);
      burst.stop(now + 0.38);
    }

    const shardFreqs = [3400, 4250, 2900, 5100, 3780, 4620];
    shardFreqs.forEach((f, idx) => {
      const t = now + idx * 0.032 + Math.random() * 0.025;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(0.11, t);
      sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
      osc.connect(sg);
      sg.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.09);
    });
  }

  /** Portal gun pickup confirmation jingle */
  public playGunPickup(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 1046.5].forEach((f, idx) => {
      const t = now + idx * 0.065;
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.22, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.26);
    });
  }

  /** Heavy wall slam + CRT glass shatter + electric "滋啦" short-circuit arc */
  public playWallSlam(impactSpeed: number, glitchIntensity = 0.4): void {
    if (!this.canPlayOneShot()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const power = Math.min(1, Math.max(0.25, impactSpeed / 24));

    const thud = ctx.createOscillator();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(145 + power * 45, now);
    thud.frequency.exponentialRampToValueAtTime(32, now + 0.22);
    const thudGain = ctx.createGain();
    thudGain.gain.setValueAtTime(0.32 + power * 0.26, now);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
    thud.connect(thudGain);
    thudGain.connect(this.masterGain!);
    thud.start(now);
    thud.stop(now + 0.28);

    if (this.whiteNoiseBuf) {
      const crack = ctx.createBufferSource();
      crack.buffer = this.whiteNoiseBuf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 2400;
      const cGain = ctx.createGain();
      cGain.gain.setValueAtTime(0.2 + power * 0.2, now);
      cGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      crack.connect(hp);
      hp.connect(cGain);
      cGain.connect(this.masterGain!);
      crack.start(now);
      crack.stop(now + 0.16);
    }

    const zapCount = 3 + Math.floor(glitchIntensity * 3);
    for (let i = 0; i < zapCount; i++) {
      const t = now + 0.03 + i * 0.048;
      const zap = ctx.createOscillator();
      zap.type = 'sawtooth';
      zap.frequency.setValueAtTime(920 + Math.random() * 1400, t);
      zap.frequency.exponentialRampToValueAtTime(180 + Math.random() * 160, t + 0.04);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2600;
      bp.Q.value = 2.8;
      const zGain = ctx.createGain();
      zGain.gain.setValueAtTime((0.1 + glitchIntensity * 0.1) * power, t);
      zGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
      zap.connect(bp);
      bp.connect(zGain);
      zGain.connect(this.masterGain!);
      zap.start(t);
      zap.stop(t + 0.05);
    }
  }

  /** Backward-compatible shove SFX delegating cleanly into wall-slam synth */
  public playImpactShove(glitchIntensity = 0.4): void {
    this.unlock();
    this.playWallSlam(13, glitchIntensity);
  }

  /** Comedic dynamic pitch-shifted boss scream / panicked gibberish (pitch rises with flying speed!) */
  public playBossScream(flightSpeed = 14): void {
    if (!this.canPlayOneShot()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const duration = 0.65 + Math.min(0.65, flightSpeed * 0.025);

    const nowSec = performance.now() / 1000;
    this.speechStartTime = nowSec;
    this.speechEndTime = nowSec + duration;
    this.speechSyllableSeed = Math.floor(Math.random() * 999) + 1;
    this.speechIsScream = true;

    const speedRatio = Math.min(1.6, Math.max(0, flightSpeed / 20));
    const startPitch = 195 + speedRatio * 240;
    const peakPitch = startPitch * (1.28 + Math.random() * 0.25);

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(startPitch, now);
    osc.frequency.exponentialRampToValueAtTime(peakPitch, now + duration * 0.35);
    osc.frequency.exponentialRampToValueAtTime(startPitch * 0.72, now + duration);

    // Frantic comedic vibrato wobble
    const vib = ctx.createOscillator();
    vib.frequency.value = 18 + speedRatio * 10;
    const vibDepth = ctx.createGain();
    vibDepth.gain.value = 26 + speedRatio * 18;
    vib.connect(vibDepth);
    vibDepth.connect(osc.frequency);

    // Moving vocal formant ("WAAAA-EEE-OOO!")
    const formant = ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.Q.value = 4.2;
    formant.frequency.setValueAtTime(920 + speedRatio * 360, now);
    formant.frequency.linearRampToValueAtTime(1780 + speedRatio * 320, now + duration * 0.45);
    formant.frequency.linearRampToValueAtTime(760, now + duration);

    const radio = ctx.createBiquadFilter();
    radio.type = 'bandpass';
    radio.frequency.value = 1350;
    radio.Q.value = 1.1;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.03);
    gain.gain.setValueAtTime(0.25, now + duration * 0.72);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(formant);
    formant.connect(radio);
    radio.connect(gain);
    gain.connect(this.masterGain!);

    osc.start(now);
    vib.start(now);
    osc.stop(now + duration + 0.03);
    vib.stop(now + duration + 0.03);
  }

  /** Synthesize robotic CRT speaker boss lecture syllables & sync jaw animation */
  public playBossSpeechBurst(durationSec = 2.6): void {
    this.unlock();
    const nowSec = performance.now() / 1000;
    this.speechStartTime = nowSec;
    this.speechEndTime = nowSec + durationSec;
    this.speechSyllableSeed = Math.floor(Math.random() * 1000) + 1;
    this.speechIsScream = false;

    if (!this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const start = ctx.currentTime;

    const speakerFilter = ctx.createBiquadFilter();
    speakerFilter.type = 'bandpass';
    speakerFilter.frequency.value = 1180;
    speakerFilter.Q.value = 1.4;

    const speechMaster = ctx.createGain();
    speechMaster.gain.value = 0.27;
    speakerFilter.connect(speechMaster);
    speechMaster.connect(this.masterGain);

    const syllableCount = Math.floor(durationSec * 5.4);
    for (let i = 0; i < syllableCount; i++) {
      const t = start + i * (durationSec / syllableCount) + Math.random() * 0.02;
      const len = 0.09 + Math.random() * 0.07;

      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      const basePitch = 115 + ((i * 23 + this.speechSyllableSeed) % 58);
      osc.frequency.setValueAtTime(basePitch, t);
      osc.frequency.linearRampToValueAtTime(basePitch * (0.86 + Math.random() * 0.28), t + len);

      const formant = ctx.createBiquadFilter();
      formant.type = 'bandpass';
      const vowelFreqs = [640, 900, 1320, 1680, 760];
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

  /** Returns 0..1 jaw openness synchronized to active speech or scream */
  public getSpeechEnvelope(): number {
    const nowSec = performance.now() / 1000;
    if (nowSec >= this.speechEndTime || nowSec < this.speechStartTime) {
      return 0;
    }
    const elapsed = nowSec - this.speechStartTime;
    const remaining = this.speechEndTime - nowSec;
    const fadeOut = Math.min(1, remaining / 0.2);

    if (this.speechIsScream) {
      // Wide frantic chattering jaw while flying & screaming
      const chatter = 0.68 + 0.32 * Math.abs(Math.sin(elapsed * 28));
      return Math.min(1, chatter * fadeOut);
    }

    const waveA = Math.abs(Math.sin(elapsed * 16.5 + this.speechSyllableSeed));
    const waveB = Math.sin(elapsed * 7.2 + this.speechSyllableSeed * 0.3) * 0.5 + 0.5;
    return Math.min(1, Math.max(0, (waveA * 0.72 + waveB * 0.28) * fadeOut));
  }

  private playHeartbeatThump(volume: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const amp = Math.min(0.24, volume);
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
    gain.gain.setValueAtTime(0.065, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.018);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.02);
  }

  /** Crisp cold laboratory tile footsteps (heel thud + subtle ceramic click) */
  public playFootstep(): void {
    if (!this.ctx || !this.masterGain || !this.isUnlocked || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    const heel = this.ctx.createOscillator();
    const hGain = this.ctx.createGain();
    heel.type = 'sine';
    heel.frequency.setValueAtTime(115 + Math.random() * 28, now);
    heel.frequency.exponentialRampToValueAtTime(38, now + 0.05);
    hGain.gain.setValueAtTime(0.095, now);
    hGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
    heel.connect(hGain);
    hGain.connect(this.masterGain);
    heel.start(now);
    heel.stop(now + 0.065);

    if (this.whiteNoiseBuf) {
      const click = this.ctx.createBufferSource();
      click.buffer = this.whiteNoiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1850 + Math.random() * 650;
      bp.Q.value = 2.5;
      const cGain = ctxGain(this.ctx, 0.045, now, 0.025);
      click.connect(bp);
      bp.connect(cGain);
      cGain.connect(this.masterGain);
      click.start(now);
      click.stop(now + 0.03);
    }
  }

  public playJump(isLand = false): void {
    if (!this.ctx || !this.masterGain || !this.isUnlocked || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    if (isLand) {
      osc.frequency.setValueAtTime(125, now);
      osc.frequency.exponentialRampToValueAtTime(32, now + 0.095);
      gain.gain.setValueAtTime(0.17, now);
    } else {
      osc.frequency.setValueAtTime(135, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.06);
      gain.gain.setValueAtTime(0.085, now);
    }
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.105);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }
}

function ctxGain(ctx: AudioContext, amp: number, now: number, decaySec: number): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(amp, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + decaySec);
  return g;
}
