export class FlightAudio {
  constructor() { this.ctx = null; this.muted = false; }
  async unlock() {
    try {
      if (!this.ctx) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return;
        this.ctx = new AudioContext();
        this.master = this.ctx.createGain(); this.master.gain.value = 0.28;
        this.master.connect(this.ctx.destination);
        this.engineGain = this.ctx.createGain(); this.engineGain.gain.value = 0;
        const filter = this.ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 310;
        this.osc = this.ctx.createOscillator(); this.osc.type = 'sawtooth';
        this.osc.frequency.value = 70; this.osc.connect(filter); filter.connect(this.engineGain);
        this.engineGain.connect(this.master); this.osc.start();
        this.harmonic = this.ctx.createOscillator(); this.harmonic.type = 'sine';
        this.harmonic.frequency.value = 140; this.harmonic.connect(this.engineGain); this.harmonic.start();
      }
      if (this.ctx.state === 'suspended') await this.ctx.resume();
    } catch { /* Audio is optional on browsers without an audio device. */ }
  }
  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.28, this.ctx.currentTime, 0.06);
    return this.muted;
  }
  update(throttle, speed, running, hasFuel = true) {
    if (!this.ctx || !this.osc) return;
    const t = this.ctx.currentTime;
    this.engineGain.gain.setTargetAtTime(running && hasFuel ? 0.035 + throttle * 0.055 : 0, t, 0.2);
    this.osc.frequency.setTargetAtTime(43 + throttle * 60 + speed * 0.25, t, 0.15);
    this.harmonic.frequency.setTargetAtTime(86 + throttle * 120 + speed * 0.5, t, 0.15);
  }
  tone(freq, delay, length, volume = 0.3, type = 'sine', endFreq) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator(); const gain = this.ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t + length);
    gain.gain.setValueAtTime(0, t); gain.gain.linearRampToValueAtTime(volume, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, t + length);
    osc.connect(gain); gain.connect(this.master); osc.start(t); osc.stop(t + length + 0.03);
    osc.onended = () => { osc.disconnect(); gain.disconnect(); };
  }
  deliver() {
    this.tone(1046.5, 0, 0.4, 0.32, 'sine');
    this.tone(1318.5, 0.12, 0.48, 0.26, 'sine');
    this.tone(1568, 0.26, 0.65, 0.23, 'sine');
  }
  refuel() { this.tone(880, 0, 0.13, 0.2, 'triangle'); this.tone(1174, 0.17, 0.3, 0.2, 'triangle'); }
  fail() { this.tone(150, 0, 1.2, 0.4, 'triangle', 38); this.tone(65, 0.1, 1.5, 0.4); }
  win() { [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, i * 0.16, 0.7, 0.25)); }
}
