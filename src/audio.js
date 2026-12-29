const MUTE_KEY = 'helios-grid-muted';

export function createAudio() {
  let ctx = null;
  let muted = false;

  try {
    muted = globalThis.localStorage?.getItem(MUTE_KEY) === '1';
  } catch {
    muted = false;
  }

  function ensureContext() {
    if (muted) return null;
    if (!ctx) {
      const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playTone({ freq, endFreq = freq, duration = 0.12, type = 'triangle', gain = 0.08, delay = 0 }) {
    const audio = ensureContext();
    if (!audio) return;

    const now = audio.currentTime + delay;
    const osc = audio.createOscillator();
    const env = audio.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    }

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gain, now + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(env);
    env.connect(audio.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  return {
    isMuted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      try {
        globalThis.localStorage?.setItem(MUTE_KEY, muted ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      if (!muted) {
        playTone({ freq: 523.25, duration: 0.08, type: 'sine', gain: 0.06 });
      }
      return muted;
    },
    playBuild() {
      playTone({ freq: 220, endFreq: 330, duration: 0.11, type: 'triangle', gain: 0.09 });
      playTone({ freq: 440, duration: 0.14, type: 'sine', gain: 0.06, delay: 0.05 });
    },
    playDemolish() {
      playTone({ freq: 210, endFreq: 110, duration: 0.16, type: 'sawtooth', gain: 0.06 });
    },
    playInspire() {
      playTone({ freq: 587.33, endFreq: 783.99, duration: 0.1, type: 'sine', gain: 0.07 });
    },
    playWonderStage() {
      const notes = [392.0, 493.88, 587.33, 783.99];
      notes.forEach((n, idx) => {
        playTone({ freq: n, duration: 0.24, type: 'triangle', gain: 0.09, delay: idx * 0.08 });
      });
    },
    playVictory() {
      const notes = [392.0, 493.88, 587.33, 783.99, 987.77, 1174.66];
      notes.forEach((n, idx) => {
        playTone({ freq: n, duration: 0.34, type: 'triangle', gain: 0.09, delay: idx * 0.09 });
      });
    },
  };
}
