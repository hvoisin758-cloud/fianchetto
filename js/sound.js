// Sons synthétisés sur place (WebAudio) : aucun fichier audio.
import { settings } from './util.js';

let ctx;
function knock(freq, duration, gain, delay = 0) {
  const t = ctx.currentTime + delay;
  const length = Math.ceil(ctx.sampleRate * duration);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * Math.exp((-6 * i) / length);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  filter.Q.value = 2.5;
  const volume = ctx.createGain();
  volume.gain.value = gain;
  source.connect(filter).connect(volume).connect(ctx.destination);
  source.start(t);
}

export function playSound(kind) {
  if (!settings().sound) return;
  try {
    ctx ||= new AudioContext();
    if (ctx.state === 'suspended') ctx.resume();
    if (kind === 'capture') { knock(1400, 0.09, 0.9); knock(500, 0.12, 0.8, 0.015); }
    else if (kind === 'check') { knock(900, 0.08, 0.8); knock(1900, 0.1, 0.7, 0.07); }
    else if (kind === 'wrong') { knock(180, 0.25, 1.2); }
    else knock(750, 0.08, 0.9);
  } catch { /* son indisponible */ }
}

export const soundFor = (move) => playSound(
  /[+#]/.test(move.san) ? 'check' : move.captured ? 'capture' : 'move',
);
