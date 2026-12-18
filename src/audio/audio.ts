// Âm thanh tổng hợp bằng WebAudio (không cần file): tiếng động cơ theo tốc độ,
// tiếng rít lốp khi drift, tiếng "bụp" khi va chạm. Khởi động sau cử chỉ đầu.
export class AudioSystem {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private skidSrc: AudioBufferSourceNode | null = null;
  private skidGain: GainNode | null = null;
  enabled = true;
  private started = false;

  async start() {
    if (this.started) return;
    try {
      const AC: typeof AudioContext = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      if (this.ctx.state === "suspended") await this.ctx.resume();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? 0.55 : 0;
      this.master.connect(this.ctx.destination);

      // động cơ: 2 oscillator + lowpass
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = "lowpass";
      this.engineFilter.frequency.value = 420;
      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0.0;
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = "sawtooth";
      this.engineOsc.frequency.value = 62;
      this.engineOsc2 = this.ctx.createOscillator();
      this.engineOsc2.type = "square";
      this.engineOsc2.frequency.value = 31;
      const g2 = this.ctx.createGain();
      g2.gain.value = 0.4;
      this.engineOsc.connect(this.engineGain);
      this.engineOsc2.connect(g2);
      g2.connect(this.engineGain);
      this.engineGain.connect(this.engineFilter);
      this.engineFilter.connect(this.master);
      this.engineOsc.start();
      this.engineOsc2.start();

      // skid: white noise loop -> bandpass
      const len = this.ctx.sampleRate * 1.2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
      this.skidSrc = this.ctx.createBufferSource();
      this.skidSrc.buffer = buf;
      this.skidSrc.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 880;
      bp.Q.value = 1.4;
      this.skidGain = this.ctx.createGain();
      this.skidGain.gain.value = 0;
      this.skidSrc.connect(bp);
      bp.connect(this.skidGain);
      this.skidGain.connect(this.master);
      this.skidSrc.start();
      this.started = true;
    } catch {
      this.started = false;
    }
  }

  update(speedNorm: number, throttle: number, skid: number, paused: boolean) {
    if (!this.started || !this.ctx || !this.engineGain || !this.engineOsc || !this.engineOsc2 || !this.engineFilter || !this.skidGain) return;
    const t = this.ctx.currentTime;
    const rpm = 0.16 + speedNorm * 0.84;
    const f = 55 + rpm * 150 + throttle * 22;
    this.engineOsc.frequency.setTargetAtTime(f, t, 0.08);
    this.engineOsc2.frequency.setTargetAtTime(f / 2, t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(320 + speedNorm * 900 + throttle * 260, t, 0.12);
    const vol = paused ? 0 : (0.16 + speedNorm * 0.5 + throttle * 0.22) * 0.5;
    this.engineGain.gain.setTargetAtTime(vol, t, 0.1);
    this.skidGain.gain.setTargetAtTime(paused ? 0 : skid * 0.34, t, 0.06);
  }

  crash(impact: number) {
    if (!this.started || !this.ctx || !this.master || !this.enabled) return;
    const t = this.ctx.currentTime;
    const dur = 0.18;
    const buf = this.ctx.createBuffer(1, this.ctx.sampleRate * dur, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) {
      ch[i] = (Math.random() * 2 - 1) * (1 - i / ch.length) ** 2;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const g = this.ctx.createGain();
    g.gain.value = Math.min(0.85, 0.25 + impact * 0.06);
    const lp = this.ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 700;
    src.connect(lp); lp.connect(g); g.connect(this.master);
    src.start();
    void t;
  }

  setEnabled(on: boolean) {
    this.enabled = on;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(on ? 0.55 : 0, this.ctx.currentTime, 0.05);
    }
  }
}
