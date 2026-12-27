// 효과음은 파일 없이 바로 만들어 낸다.
let ctx: AudioContext | null = null
export const sound = { on: localStorage.getItem('roulette-mute') !== '1' }
export function toggleSound() {
  sound.on = !sound.on
  localStorage.setItem('roulette-mute', sound.on ? '0' : '1')
}
addEventListener('pointerdown', () => { ctx ??= new AudioContext(); void ctx.resume() })

function tone(freq: number, dur: number, type: OscillatorType, vol: number, to = freq, at = 0) {
  if (!ctx || !sound.on) return
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(vol, t)
  g.gain.exponentialRampToValueAtTime(0.001, t + dur)
  o.connect(g).connect(ctx.destination)
  o.start(t)
  o.stop(t + dur)
}
export const sfx = {
  tick: () => tone(1100, 0.03, 'square', 0.04),
  card: () => tone(420, 0.12, 'triangle', 0.2, 760),
  click: () => { tone(1800, 0.04, 'square', 0.12); tone(700, 0.05, 'square', 0.12, 500, 0.07) },
  crack: () => { tone(900, 0.06, 'square', 0.14, 300); tone(260, 0.16, 'triangle', 0.25, 90, 0.04) },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.28, 'triangle', 0.2, f, i * 0.13)),
  bang: () => {
    if (!ctx || !sound.on) return
    const len = ctx.sampleRate * 0.5, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0)
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 4
    const s = ctx.createBufferSource(), g = ctx.createGain()
    s.buffer = buf
    g.gain.value = 0.4
    s.connect(g).connect(ctx.destination)
    s.start()
    tone(160, 0.35, 'sine', 0.5, 40)
  },
}
