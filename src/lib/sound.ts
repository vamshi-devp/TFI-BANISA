/**
 * Zero-asset Web Audio API cinema sound synthesizer.
 * Gracefully no-ops if muted or AudioContext is unavailable.
 */

let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;
    try {
      ctx = new AudioCtor();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

function tone(
  freq: number,
  duration: number,
  type: OscillatorType = 'triangle',
  volume = 0.08,
  delay = 0,
  slideTo?: number
) {
  const c = getCtx();
  if (!c) return;
  const now = c.currentTime + delay;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideTo !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + duration);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export const sound = {
  cardPlay(enabled: boolean) {
    if (!enabled) return;
    // Tactile card snap + golden movie chime
    tone(210, 0.09, 'square', 0.05, 0, 95);
    tone(523.25, 0.18, 'triangle', 0.07, 0.05);
    tone(659.25, 0.22, 'triangle', 0.07, 0.11);
    tone(783.99, 0.3, 'sine', 0.06, 0.17);
  },

  cardDraw(enabled: boolean) {
    if (!enabled) return;
    tone(320, 0.09, 'triangle', 0.05, 0, 520);
  },

  invalid(enabled: boolean) {
    if (!enabled) return;
    tone(190, 0.14, 'sawtooth', 0.05, 0, 130);
    tone(150, 0.18, 'sawtooth', 0.05, 0.11, 105);
  },

  yourTurn(enabled: boolean) {
    if (!enabled) return;
    tone(587.33, 0.16, 'sine', 0.06, 0);
    tone(880, 0.28, 'sine', 0.06, 0.1);
  },

  banisa(enabled: boolean) {
    if (!enabled) return;
    // Mass cinema brass-style double hit
    tone(293.66, 0.18, 'sawtooth', 0.05, 0);
    tone(440, 0.22, 'sawtooth', 0.05, 0.08);
    tone(587.33, 0.42, 'triangle', 0.08, 0.16);
  },

  win(enabled: boolean) {
    if (!enabled) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      tone(n, 0.36, 'triangle', 0.08, idx * 0.11);
    });
    tone(1318.5, 0.65, 'sine', 0.07, 0.48);
  },
};
