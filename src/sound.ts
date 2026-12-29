// 효과음은 파일 없이 바로 만들어 낸다.
let ctx: AudioContext | null = null
export const sound = { on: localStorage.getItem('roulette-mute') !== '1' }
export function toggleSound() {
  sound.on = !sound.on
  localStorage.setItem('roulette-mute', sound.on ? '0' : '1')
}
addEventListener('pointerdown', () => { ctx ??= new AudioContext(); void ctx.resume() })

function tone(freq: number, dur: number, type: OscillatorType, vol: number, to = freq, at = 0, out: AudioNode | null = null) {
  if (!ctx || (!sound.on && !out)) return
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(vol, t)
  g.gain.exponentialRampToValueAtTime(0.001, t + dur)
  o.connect(g).connect(out ?? ctx.destination)
  o.start(t)
  o.stop(t + dur)
}
/** 치익 하는 소리. hz를 주면 그 높이 근처만 남긴다. */
function noise(dur: number, vol: number, hz: number, at = 0) {
  if (!ctx || !sound.on) return
  const len = Math.ceil(ctx.sampleRate * dur), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 4
  const s = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter()
  s.buffer = buf
  g.gain.value = vol
  f.type = hz ? 'bandpass' : 'allpass'
  if (hz) f.frequency.value = hz
  s.connect(f).connect(g).connect(ctx.destination)
  s.start(ctx.currentTime + at)
}
export const sfx = {
  tick: () => tone(1100, 0.03, 'square', 0.04),
  card: () => tone(420, 0.12, 'triangle', 0.2, 760),
  click: () => { tone(1800, 0.04, 'square', 0.12); tone(700, 0.05, 'square', 0.12, 500, 0.07) },
  crack: () => { tone(900, 0.06, 'square', 0.14, 300); tone(260, 0.16, 'triangle', 0.25, 90, 0.04) },
  /** 쿵, 쿵. swell(0~1)이 커질수록 크게 들린다. 작은 스피커에서도 들리게 조금 높은 소리를 겹친다. */
  beat: (hard: number, swell: number) => {
    const v = (0.6 + swell * 0.4) * (0.75 + hard * 0.25)
    tone(66, 0.17, 'sine', 0.62 * v, 40); tone(125, 0.1, 'triangle', 0.32 * v, 62)
    tone(56, 0.2, 'sine', 0.5 * v, 34, 0.18); tone(105, 0.1, 'triangle', 0.22 * v, 52, 0.18)
  },
  boing: () => { tone(150, 0.16, 'sine', 0.35, 420); tone(420, 0.3, 'sine', 0.25, 170, 0.14) },
  /** 튕길 때마다 음이 올라간다. */
  ping: (n: number) => { tone(1700 + n * 500, 0.55, 'sine', 0.2, 1500 + n * 500); tone(3300 + n * 700, 0.25, 'triangle', 0.1, 2900); noise(0.05, 0.2, 5000) },
  clink: () => tone(2400 + Math.random() * 1600, 0.07, 'triangle', 0.07, 1800),
  swap: () => { tone(300, 0.5, 'triangle', 0.18, 900, 0.5); tone(900, 0.5, 'triangle', 0.14, 300, 0.5) },
  /** 카드마다 다른 소리 */
  fx: (id: string) => {
    const list: Record<string, () => void> = {
      power: () => { tone(160, 0.35, 'sawtooth', 0.16, 620); tone(90, 0.3, 'square', 0.12, 50, 0.1) },
      soft: () => { tone(260, 0.3, 'sine', 0.3, 110); noise(0.25, 0.18, 500) },
      reflect: () => { tone(1500, 0.4, 'triangle', 0.2, 2300); tone(2600, 0.3, 'sine', 0.1, 2000, 0.05) },
      shield: () => { tone(700, 0.35, 'triangle', 0.22, 1250); tone(1400, 0.25, 'sine', 0.12, 900, 0.06) },
      hit: () => { tone(190, 0.22, 'square', 0.28, 50); tone(80, 0.3, 'sine', 0.45, 35) },
      shard: () => { noise(0.45, 0.45, 1400); tone(130, 0.4, 'sine', 0.45, 38); [1900, 1500, 2300].forEach((f, i) => tone(f, 0.1, 'square', 0.08, f * 0.6, i * 0.05)) },
      buddy: () => tone(330, 1, 'sine', 0.22, 720),
      vampire: () => [0, 0.09, 0.18, 0.27].forEach((t) => tone(1500, 0.05, 'triangle', 0.14, 900, t)),
      magnet: () => [0, 0.14, 0.28].forEach((t) => tone(120, 0.12, 'sawtooth', 0.12, 260, t)),
      beer: () => tone(230, 0.1, 'sine', 0.3, 420),
      dice: () => [0, 0.09, 0.2, 0.34, 0.52, 0.75].forEach((t) => { tone(900 + Math.random() * 500, 0.04, 'square', 0.1, 500, t); noise(0.04, 0.15, 2600, t) }),
      toast: () => [2100, 2650, 3150].forEach((f, i) => tone(f, 0.7, 'sine', 0.13, f * 0.98, i * 0.03)),
      thief: () => { tone(500, 0.3, 'triangle', 0.18, 1300); tone(1200, 0.2, 'sine', 0.12, 1900, 0.42) },
      coin: () => { tone(2300, 0.5, 'sine', 0.16, 2500); tone(3450, 0.4, 'triangle', 0.08, 3600, 0.02) },
      land: () => [0, 0.11, 0.19, 0.25].forEach((t, i) => tone(2600 - i * 120, 0.08, 'triangle', 0.16 - i * 0.03, 2200, t)),
      insure: () => { tone(140, 0.16, 'square', 0.25, 60); noise(0.1, 0.35, 900) },
      extra: () => { tone(1300, 0.05, 'square', 0.14); tone(420, 0.09, 'square', 0.14, 260, 0.05) },
      respin: () => [0, 1, 2, 3, 4, 5, 6, 7].forEach((i) => tone(900 + i * 60, 0.03, 'square', 0.1, 900, i * 0.1)),
      clean: () => tone(2600, 0.16, 'sawtooth', 0.035, 900),
      wanted: () => { tone(880, 0.1, 'square', 0.12); tone(1320, 0.2, 'square', 0.12, 1320, 0.1) },
      peek: () => [0, 0.16, 0.34].forEach((t, i) => tone(700 + i * 260, 0.16, 'sine', 0.18, 900 + i * 300, t)),
      reverse: () => { tone(420, 0.28, 'triangle', 0.22, 1150); tone(1150, 0.32, 'triangle', 0.22, 380, 0.42) },
      pass: () => tone(400, 0.5, 'triangle', 0.2, 1100),
    }
    ;(list[id] ?? sfx.pop)()
  },
  pop: () => tone(520, 0.08, 'sine', 0.14, 980),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.28, 'triangle', 0.2, f, i * 0.13)),
  /** 총성 뒤에는 귀가 먹먹하게 울린다. */
  bang: () => { noise(0.5, 0.4, 0); tone(160, 0.35, 'sine', 0.5, 40); tone(3500, 2, 'sine', 0.035, 3400, 0.25) },
}

// ---------- 배경 음악 ----------
/** 숫자는 밑음에서 몇 반음 위인지, 점은 쉼표다. 한 칸이 8분음표. */
const seq = (s: string) => s.trim().split(/\s+/).map((x) => (x === '.' ? null : Number(x)))
const SONGS = [
  { step: 0.3, root: 110, wave: 'triangle' as const, bass: seq('0 . 7 . 0 . 7 . 5 . 12 . 5 . 12 . 3 . 10 . 3 . 10 . 7 . 2 . 7 . 11 .'), lead: seq('12 . . 15 . 19 . . 17 . 15 . 12 . . . 15 . . 19 . 22 . . 19 . 23 . 19 . . .') },
  { step: 0.24, root: 98, wave: 'sine' as const, bass: seq('0 . . . 0 . . . 8 . . . 8 . . . 3 . . . 3 . . . 10 . . . 10 . . .'), lead: seq('12 19 24 19 15 19 24 19 12 20 24 20 15 20 24 20 15 22 27 22 19 22 27 22 14 22 26 22 17 22 26 22') },
  { step: 0.34, root: 103.8, wave: 'triangle' as const, bass: seq('0 . 7 . 7 . 0 . 7 . 7 . 5 . 12 . 12 . 7 . 11 . 11 .'), lead: seq('12 . . . 15 14 12 . . . 11 . 17 . . . 20 19 19 . 23 . 26 .') },
]
export const music = { on: localStorage.getItem('roulette-music') !== '0' }
let bus: GainNode | null = null, muffle: BiquadFilterNode | null = null, song = 0, step = 0, nextAt = 0, quiet = false, tempo = 1
const level = () => (!music.on || document.hidden ? 0 : quiet ? 0.07 : 1)
/** 조용해질 때는 물속에 잠기듯 먹먹해지면서 멀어진다. */
const settle = () => {
  if (!ctx || !bus || !muffle) return
  bus.gain.setTargetAtTime(level(), ctx.currentTime, quiet ? 0.4 : 0.35)
  muffle.frequency.setTargetAtTime(quiet ? 320 : 16000, ctx.currentTime, quiet ? 0.35 : 0.6)
}
export function toggleMusic() {
  music.on = !music.on
  localStorage.setItem('roulette-music', music.on ? '1' : '0')
  settle()
}
/** 컨셉에 맞는 곡을 튼다. 방아쇠 앞에서는(hush) 작아져서 심장 소리가 들린다. 게임 배속(speed)이 오르면 음 높이는 그대로 두고 그 절반만큼 박자를 당긴다. */
export function setMusic(theme: number, hush: boolean, speed: number) {
  tempo = 1 + (speed - 1) / 2
  if (theme !== song) { song = theme; step = 0 }
  quiet = hush
  settle()
}
document.addEventListener('visibilitychange', settle)
setInterval(() => {
  if (!ctx || ctx.state !== 'running') return
  if (!bus) { bus = ctx.createGain(); bus.gain.value = 0; muffle = ctx.createBiquadFilter(); muffle.frequency.value = 16000; bus.connect(muffle).connect(ctx.destination); settle() }
  if (!music.on || document.hidden) return
  if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.05
  while (nextAt < ctx.currentTime + 0.4) {
    const s = SONGS[song], b = s.bass[step % s.bass.length], l = s.lead[step % s.lead.length], at = nextAt - ctx.currentTime, beat = s.step / tempo
    const hz = (n: number) => s.root * 2 ** (n / 12)
    if (b !== null) tone(hz(b), beat * 1.7, 'triangle', 0.09, hz(b), at, bus)
    if (l !== null) tone(hz(l + 12), beat * 1.9, s.wave, 0.04, hz(l + 12), at, bus)
    step++
    nextAt += beat
  }
}, 120)
