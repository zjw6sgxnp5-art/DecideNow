window.ChoiceCalc = window.ChoiceCalc || {};

(function () {
  let ctx = null;
  let lastTick = 0;

  function ensureCtx() {
    if (!window.ChoiceCalc.Store.getState().soundEnabled) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      try { ctx = new AudioCtx(); } catch (_) { return null; }
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, duration, type, volume, endFreq, delay) {
    const ac = ensureCtx();
    if (!ac) return;
    const t0 = ac.currentTime + (delay || 0);
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + duration);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(volume || 0.08, t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  window.ChoiceCalc.Sound = {
    click() { tone(680, 0.045, 'square', 0.032, 320); },
    shutter() {
      tone(980, 0.05, 'triangle', 0.08, 220);
      tone(420, 0.07, 'square', 0.04, 140, 0.03);
    },
    coin() {
      tone(1420, 0.16, 'sine', 0.075, 1980);
      tone(2240, 0.24, 'triangle', 0.045, 2560, 0.03);
    },
    coinLand() {
      tone(520, 0.06, 'triangle', 0.07, 190);
      tone(860, 0.05, 'sine', 0.045, 420, 0.12);
      tone(640, 0.04, 'sine', 0.028, 360, 0.22);
    },
    rattle() {
      for (let i = 0; i < 6; i++) {
        tone(340 + Math.random() * 260, 0.035, 'triangle', 0.055, 160, i * 0.095);
      }
    },
    tick() {
      const now = performance.now();
      if (now - lastTick < 38) return;
      lastTick = now;
      tone(820, 0.024, 'square', 0.025, 420);
    },
    dice() {
      tone(280 + Math.random() * 140, 0.055, 'triangle', 0.06, 160);
    },
    reveal() {
      tone(523.25, 0.18, 'triangle', 0.065);
      tone(659.25, 0.24, 'triangle', 0.06, null, 0.08);
    },
    chime() {
      tone(587.33, 0.28, 'sine', 0.08);
      tone(880, 0.42, 'sine', 0.075, null, 0.14);
      tone(1174.66, 0.55, 'sine', 0.06, null, 0.28);
    }
  };
})();
