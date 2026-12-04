let audioCtx = null;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}

function playTone(freq, duration, type = 'sine', startOffset = 0, gainValue = 0.08) {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(gainValue, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playSuccessSound(isMuted) {
  if (isMuted) return;
  playTone(523.25, 0.14, 'triangle', 0, 0.1);
  playTone(659.25, 0.14, 'triangle', 0.1, 0.1);
  playTone(783.99, 0.24, 'triangle', 0.2, 0.12);
}

export function playWrongSound(isMuted) {
  if (isMuted) return;
  playTone(220, 0.15, 'sine', 0, 0.07);
  playTone(185, 0.18, 'sine', 0.1, 0.06);
}

export function playTapSound(isMuted) {
  if (isMuted) return;
  playTone(440, 0.045, 'sine', 0, 0.03);
}
