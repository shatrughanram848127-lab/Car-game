class SpeedAudio {
  private ctx: AudioContext | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private muted = false;
  private beatTimer = 0;
  private beatStep = 0;

  public unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      const len = this.ctx.sampleRate * 0.5;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

      // Continuous subtle sports car engine hum
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 310;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineOsc.connect(lp).connect(this.engineGain).connect(this.ctx.destination);
      this.engineOsc.start();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.muted && this.engineGain && this.ctx) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
    return this.muted;
  }

  public updateEngine(speedRatio: number, active: boolean, bulletTime: boolean, dt: number) {
    if (!this.ctx || !this.engineOsc || !this.engineGain) return;
    if (this.muted || !active || this.ctx.state !== 'running') {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      return;
    }
    const baseFreq = 58 + speedRatio * 95;
    const freq = bulletTime ? baseFreq * 0.56 : baseFreq;
    this.engineOsc.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.06);
    this.engineGain.gain.setTargetAtTime(bulletTime ? 0.032 : 0.05, this.ctx.currentTime, 0.08);

    // Subtle driving bass/hihat groove synced to speed
    const bpm = bulletTime ? 70 : 124 + speedRatio * 18;
    const stepDur = 60 / bpm / 2;
    this.beatTimer -= dt;
    if (this.beatTimer <= 0) {
      this.beatTimer = stepDur;
      this.playBeatStep(this.beatStep, bulletTime);
      this.beatStep = (this.beatStep + 1) % 8;
    }
  }

  private playBeatStep(step: number, bulletTime: boolean) {
    if (!this.ctx || !this.noiseBuf || this.muted) return;
    const now = this.ctx.currentTime;
    // Kick on 0, 4
    if (step === 0 || step === 4) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(bulletTime ? 86 : 120, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.11);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.055, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.connect(g).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.14);
    } else if (step === 2 || step === 6) {
      // Crisp hi-hat tick
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = bulletTime ? 3000 : 6200;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.018, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      src.connect(hp).connect(g).connect(this.ctx.destination);
      src.start(now);
      src.stop(now + 0.05);
    }
  }

  public playCoin(pan = 0) {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(980, now);
    osc.frequency.setValueAtTime(1480, now + 0.045);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    const panner = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      osc.connect(g).connect(panner).connect(this.ctx.destination);
    } else {
      osc.connect(g).connect(this.ctx.destination);
    }
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playNearMiss(pan = 0) {
    if (!this.ctx || !this.noiseBuf || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1100, now);
    bp.frequency.exponentialRampToValueAtTime(280, now + 0.24);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    const panner = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      src.connect(bp).connect(g).connect(panner).connect(this.ctx.destination);
    } else {
      src.connect(bp).connect(g).connect(this.ctx.destination);
    }
    src.start(now);
    src.stop(now + 0.28);
  }

  public playHorn() {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    // Iconic dual-tone Indian highway horn (Beep-Beep!)
    [0, 0.17].forEach((offset) => {
      [415, 523].forEach((freq) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 1800;
        osc.frequency.setValueAtTime(freq, now + offset);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.075, now + offset);
        g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.12);
        osc.connect(lp).connect(g).connect(this.ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.14);
      });
    });
  }

  public playDimensionShift(activate: boolean) {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(activate ? 640 : 180, now);
    osc.frequency.exponentialRampToValueAtTime(activate ? 110 : 580, now + 0.36);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  public playBoost() {
    if (!this.ctx || !this.noiseBuf || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(420, now);
    lp.frequency.exponentialRampToValueAtTime(1600, now + 0.28);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    src.connect(lp).connect(g).connect(this.ctx.destination);
    src.start(now);
    src.stop(now + 0.38);
  }

  public playJump() {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(490, now + 0.16);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playCrash() {
    if (!this.ctx || !this.noiseBuf || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(900, now);
    lp.frequency.exponentialRampToValueAtTime(90, now + 0.38);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    src.connect(lp).connect(g).connect(this.ctx.destination);
    src.start(now);
    src.stop(now + 0.44);

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.28);
    const og = this.ctx.createGain();
    og.gain.setValueAtTime(0.28, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc.connect(og).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.34);
  }

  public playPickup() {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [523, 659, 784].forEach((f, i) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + i * 0.055);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.11, now + i * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.22);
      osc.connect(g).connect(this.ctx.destination);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.24);
    });
  }
}

export const speedAudio = new SpeedAudio();
