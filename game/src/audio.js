// Emberfall Vale — sound: every blip is synthesized with WebAudio,
// no audio files at all. Chop, pickup, craft, wolf growl, dawn chime.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.unlocked = false;
  }

  /** Create the AudioContext on the first user gesture (browsers demand it). */
  unlock() {
    if (this.unlocked) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.unlocked = true;
    } catch {
      this.ctx = null;
    }
  }

  /** One short oscillator note: frequency slide, gain envelope, done. */
  blip(freqStart, freqEnd, duration, type = 'sine', volume = 0.12) {
    if (!this.ctx || this.muted) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), now + duration);
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Sound never blocks the game.
    }
  }

  chop() { this.blip(180, 90, 0.09, 'square', 0.08); }
  pickup() { this.blip(520, 880, 0.12, 'sine', 0.1); }
  craft() { this.blip(330, 660, 0.18, 'triangle', 0.1); this.blip(660, 990, 0.18, 'sine', 0.07); }
  eat() { this.blip(300, 420, 0.1, 'sine', 0.09); }
  hurt() { this.blip(220, 70, 0.25, 'sawtooth', 0.12); }
  wolfGrowl() { this.blip(90, 55, 0.5, 'sawtooth', 0.09); }
  spearHit() { this.blip(700, 180, 0.12, 'square', 0.1); }
  dawn() { this.blip(392, 392, 0.3, 'sine', 0.08); this.blip(523, 523, 0.4, 'sine', 0.07); }
  gameOver() { this.blip(330, 110, 0.8, 'triangle', 0.12); }
}
