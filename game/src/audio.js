// Starfall Survey — every sound is synthesised with the Web Audio API.
// No audio files exist. The context is created and resumed on the
// first user gesture; M mutes everything.

export function createAudio() {
  let ctx = null;
  let master = null;
  let hum = null;
  let humGain = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    } catch (err) {
      return false;
    }
    return true;
  }

  // One short tone: frequency, length, waveform, volume, and an
  // optional slide to a second frequency.
  function tone(freq, seconds, type, volume, slideTo) {
    if (!ensure() || muted) return;
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + seconds);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.05);
  }

  function phrase(notes, step, type, volume) {
    notes.forEach((freq, i) => {
      setTimeout(() => tone(freq, step * 0.9, type, volume), i * step * 1000);
    });
  }

  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      if (!muted) this.setThrust(false);
      return muted;
    },
    isMuted() {
      return muted;
    },
    // A low sawtooth hum through a low-pass filter follows thrusting.
    setThrust(on) {
      if (!ensure() || muted) {
        if (humGain) humGain.gain.value = 0;
        return;
      }
      if (!hum) {
        hum = ctx.createOscillator();
        hum.type = 'sawtooth';
        hum.frequency.value = 62;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 320;
        humGain = ctx.createGain();
        humGain.gain.value = 0;
        hum.connect(filter);
        filter.connect(humGain);
        humGain.connect(master);
        hum.start();
      }
      humGain.gain.setTargetAtTime(on ? 0.055 : 0, ctx.currentTime, 0.08);
    },
    tick() {
      tone(1180, 0.05, 'sine', 0.05);
    },
    surveyed() {
      phrase([523, 659, 784], 0.11, 'sine', 0.14);
    },
    anomaly() {
      tone(440, 0.5, 'sine', 0.12, 880);
    },
    beacon() {
      phrase([392, 523, 659, 784], 0.13, 'triangle', 0.16);
    },
    dock() {
      tone(180, 0.16, 'sine', 0.18, 90);
    },
    hit() {
      tone(110, 0.18, 'square', 0.2, 55);
    },
    alarm() {
      tone(880, 0.09, 'square', 0.07);
      setTimeout(() => tone(880, 0.09, 'square', 0.07), 140);
    },
    win() {
      phrase([523, 659, 784, 1047, 1319], 0.14, 'triangle', 0.16);
    },
    lose() {
      phrase([392, 330, 262, 196], 0.18, 'sine', 0.14);
    },
  };
}
