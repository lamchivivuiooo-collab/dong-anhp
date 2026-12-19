// Âm thanh tổng hợp cho Destruction Sandbox (WebAudio — không dùng file ngoài):
// tiếng bom rít khi rơi (whistle), tiếng chạm đất (thud), tiếng nổ trầm + vang,
// sóng xung kích, đổ vỡ/rít lốp chất liệu, lửa rào rào. Âm lượng suy hao theo
// khoảng cách tới camera; pan nhẹ theo hướng lệch trái/phải màn hình.
// Chỉ tạo AudioContext sau cử chỉ đầu tiên (yêu cầu của iOS Safari).

export class EffectsAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  enabled = true;

  // Gọi sau cử chỉ người dùng (PLAY / nút thả bom) để đảm bảo autoplay policy
  start() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC: typeof AudioContext =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? 0.9 : 0;
      this.master.connect(this.ctx.destination);
      // buffer noise dùng chung cho mọi hiệu ứng
      const len = this.ctx.sampleRate * 2;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    } catch {
      this.ctx = null;
    }
  }

  private ok(): boolean {
    return !!(this.ctx && this.master && this.noiseBuf && this.enabled);
  }

  private out(vol: number, pan: number): GainNode | null {
    if (!this.ok() || !this.ctx || !this.master) return null;
    const g = this.ctx.createGain();
    g.gain.value = Math.max(0, Math.min(1, vol));
    if (this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      g.connect(p);
      p.connect(this.master);
    } else {
      g.connect(this.master);
    }
    return g;
  }

  private playNoise(dur: number, vol: number, pan: number,
                     type: BiquadFilterType, f0: number, f1: number, q = 0.8,
                     delay = 0) {
    if (!this.ok() || !this.ctx) return;
    const g = this.out(vol, pan);
    if (!g) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf!;
    src.loop = true;
    const flt = this.ctx.createBiquadFilter();
    flt.type = type;
    flt.Q.value = q;
    const t = this.ctx.currentTime + delay;
    flt.frequency.setValueAtTime(f0, t);
    flt.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    src.connect(flt);
    flt.connect(g);
    src.start(t);
    src.stop(t + dur);
    g.gain.setValueAtTime(g.gain.value, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }

  private playTone(type: OscillatorType, f0: number, f1: number, dur: number,
                   vol: number, pan: number, delay = 0) {
    if (!this.ok() || !this.ctx) return;
    const g = this.out(vol, pan);
    if (!g) return;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    const t = this.ctx.currentTime + delay;
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    osc.connect(g);
    osc.start(t);
    osc.stop(t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + Math.min(0.08, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }

  // bom bắt đầu rơi: tiếng rít vút (cao -> thấp dần trong fallTime giây)
  // f0 = cao độ gốc (mỗi loại bom một tiếng khác nhau)
  whistle(fallTime: number, distNorm: number, pan = 0, f0 = 1500) {
    const vol = (1 - distNorm * 0.8) * 0.34;
    this.playTone("sine", f0, f0 * 0.28, fallTime, vol, pan);
    this.playTone("triangle", f0 * 1.53, f0 * 0.42, fallTime, vol * 0.5, pan);
    this.playNoise(fallTime, vol * 0.25, pan, "bandpass", f0 * 1.2, f0 * 0.33, 2.5);
  }

  // chạm đất / nổ: boom trầm + sóng xung kích + vang
  boom(size: number, distNorm: number, pan = 0) {
    const near = 1 - Math.min(1, distNorm);
    const vol = (0.32 + near * 0.68) * (0.55 + size * 0.45);
    // lõi nổ
    this.playNoise(0.5 + size * 0.7, vol, pan, "lowpass", 2600, 90);
    // sub trầm
    this.playTone("sine", 62 - size * 8, 26, 0.9 + size * 0.6, vol * 0.9, pan);
    // sóng xung kích lan xa
    this.playNoise(1.1 + size * 0.9, vol * 0.4, pan, "lowpass", 320, 45, 0.5);
    // vang nổ (một nhịp muộn hơn, mỏng hơn)
    this.playNoise(0.6 + size * 0.5, vol * 0.28, pan * 0.6, "lowpass", 900, 60, 0.6);
  }

  // chạm đất trước khi nổ (bom lớn) — tiếng thình thịch ngắn
  thud(distNorm: number, pan = 0) {
    this.playNoise(0.22, (1 - distNorm) * 0.5, pan, "lowpass", 380, 80);
  }

  // đổ vỡ / mảnh vỡ rơi lạch cạch sau nổ — mỗi tiếng một nhịp trễ riêng
  crumble(size: number, distNorm: number, pan = 0) {
    const vol = (1 - distNorm * 0.85) * (0.25 + size * 0.3);
    const ticks = 5 + Math.round(size * 5);
    for (let i = 0; i < ticks; i++) {
      const delay = 0.1 + Math.random() * (0.9 + size * 0.7);
      this.playNoise(0.06 + Math.random() * 0.05, vol * (0.4 + Math.random() * 0.6),
                     pan + (Math.random() - 0.5) * 0.4, "bandpass", 900 + Math.random() * 2200, 500, 3,
                     delay);
    }
  }

  // lửa cháy rào rào sau nổ lớn / hạt nhân
  fire(size: number, distNorm: number, pan = 0) {
    const vol = (1 - distNorm * 0.8) * (0.12 + size * 0.16);
    this.playNoise(2.6 + size * 2.2, vol, pan, "lowpass", 1400, 300, 0.4);
    this.playNoise(2.2 + size * 1.8, vol * 0.5, pan, "bandpass", 2600, 900, 1.2);
  }

  // click UI nhẹ khi mở panel / chọn bom
  uiTick() {
    this.playTone("square", 660, 440, 0.07, 0.1, 0);
  }
}
