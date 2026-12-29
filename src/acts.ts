// 카드마다 하나씩 있는 3D 연출. 총에 맞은 뒤의 장면(step)과 카드를 쓰는 순간(card)을 보여준다.
import * as THREE from 'three'
import type { CardId, Step, StepId } from './engine.ts'
import { clock } from './clock.ts'
import { Kit, outline, paint, sealed } from './kit.ts'
import { sfx } from './sound.ts'

const PI = Math.PI
/** 장면이 시작되고 체력이 실제로 바뀌는 때(ms). 하트와 글자가 여기에 맞춰 움직인다. */
export const IMPACT: Partial<Record<StepId, number>> = { hit: 250, shield: 450, shard: 1500, buddy: 1300, vampire: 1500, swap: 1650, beer: 2250, insure: 1100, miss: 900 }
/** 여러 사람이 나와서 넓게 비추는 장면 */
export const WIDE: StepId[] = ['reflect', 'shard', 'buddy', 'vampire', 'swap']
/** 크게 보여준 카드가 사라지고 연출이 시작되는 때(ms) */
export const CARD_OUT = 1350

/** 조준 단계가 시작되고 총을 머리로 들어 올리기까지(ms). 카드 연출이 끝나기를 기다린다. 심장 소리도 이때 시작한다. */
export const liftDelay = (played: CardId | null) => (!played ? 250 : CARD_OUT + (['beer', 'wanted', 'toast', 'thief'].includes(played) ? 1550 : 950))

/** 소매치기의 장갑이 상대에게 닿는 때와 나에게 돌아오는 때(ms) */
export const STEAL = { grab: CARD_OUT + 550, back: CARD_OUT + 1300 }

/** 머리에서 총이 있는 쪽. 화면 오른쪽 관자놀이에서 카메라 쪽으로 조금 나온 방향 */
export const temple = (out: THREE.Vector3) => new THREE.Vector3(-out.z, 0, out.x).multiplyScalar(0.8).addScaledVector(out, -0.6)

/** 무대가 빌려주는 것 */
export interface Host {
  scene: THREE.Scene; cam: THREE.Camera; gun: THREE.Object3D
  head(i: number): THREE.Vector3
  /** 살아 있는 사람들의 자리 */
  alive(): number[]
  /** 테이블 가운데에서 그 사람 쪽을 가리키는 방향 */
  out(i: number): THREE.Vector3
  burst(from: THREE.Vector3, color: string, n: number, speed: number, size: number, life: number, grow?: number, fall?: number): void
  hurt(i: number): void
  kick(n: number): void
  shake(n: number): void
  twirl(turns: number, ms: number): void
}
interface Prop { m: THREE.Object3D; t0: number; dur: number; run: (k: number, m: THREE.Object3D) => void; end?: () => void }

const clamp = (x: number) => Math.min(1, Math.max(0, x))
/** 전체 진행 k에서 a~b 구간만 0~1로 */
const part = (k: number, a: number, b: number) => clamp((k - a) / (b - a))
const smooth = (k: number) => k * k * (3 - 2 * k)
/** 톡 튀어나왔다가 자리 잡고, 끝에서 작아진다. */
const pop = (k: number, a = 0.15, b = 0.88) => Math.max(0.001, k < a ? Math.sin((k / a) * PI * 0.65) / Math.sin(PI * 0.65) : k > b ? 1 - part(k, b, 1) : 1)

// ---------- 소품 ----------
function star(color: string, spikes = 9) {
  const s = new THREE.Shape()
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 ? 0.27 : i % 4 ? 0.44 : 0.56, a = (i / spikes) * PI
    s[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r)
  }
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false }), m = new THREE.Mesh(g, paint(color, true))
  m.add(new THREE.Mesh(sealed(g), outline('#14101c', 0.03)))
  const box = new THREE.Group()
  box.add(m)
  return box
}
const make = (draw: (k: Kit) => void) => () => { const k = new Kit(); draw(k); return k.group }
const round = make((k) => {
  k.tube('#e8b23a', [0, 0, -0.06], 0.1, 0.1, 0.28, [PI / 2, 0, 0])
  k.ball('#ff3b3b', [0, 0, 0.1], [0.1, 0.1, 0.19])
})
const teddy = make((k) => {
  for (const x of [-1, 1]) { k.ball('#c98a5a', [x * 0.2, 0.4, 0], 0.11); k.ball('#c98a5a', [x * 0.27, -0.12, 0.12], 0.11); k.ball('#c98a5a', [x * 0.15, -0.36, 0.14], 0.12) }
  k.ball('#c98a5a', [0, -0.14, 0], 0.27)
  k.ball('#c98a5a', [0, 0.2, 0.02], 0.27)
  k.plain(() => {
    k.ball('#f3d3a8', [0, 0.13, 0.22], [0.13, 0.1, 0.09])
    k.ball('#14101c', [0, 0.17, 0.31], 0.035)
    for (const x of [-1, 1]) k.ball('#14101c', [x * 0.1, 0.26, 0.25], 0.032)
  })
})
const mirror = make((k) => {
  k.tube('#ffd23a', [0, 0, 0], 0.46, 0.46, 0.1, [PI / 2, 0, 0])
  k.tube('#ffd23a', [0, -0.62, 0], 0.06, 0.08, 0.36)
  k.lit(() => { k.tube('#a9e6ff', [0, 0, 0.03], 0.36, 0.36, 0.1, [PI / 2, 0, 0]); k.box('#ffffff', [-0.08, 0.06, 0.09], [0.05, 0.34, 0.01], [0, 0, -0.7]) })
})
const ghost = make((k) => {
  k.ball('#ffffff', [0, 0.08, 0], [0.34, 0.38, 0.3])
  for (const x of [-1, 0, 1]) k.ball('#ffffff', [x * 0.2, -0.26, 0], 0.13)
  k.plain(() => {
    for (const x of [-1, 1]) k.ball('#14101c', [x * 0.12, 0.14, 0.28], [0.045, 0.07, 0.03])
    k.ball('#e0405a', [0, -0.04, 0.29], [0.08, 0.1, 0.03])
  })
})
const horseshoe = make((k) => {
  k.ring('#ff3b4e', [0, 0.1, 0], 0.28, 0.1, [0, 0, 0], PI)
  for (const x of [-1, 1]) { k.tube('#ff3b4e', [x * 0.28, 0, 0], 0.1, 0.1, 0.22); k.tube('#e8eef5', [x * 0.28, -0.17, 0], 0.105, 0.105, 0.14) }
})
const shardOf = make((k) => { k.tube('#ffb03a', [0, 0.1, 0], 0, 0.11, 0.34, [0, 0, 0], 4); k.tube('#ff7a2a', [0, -0.12, 0], 0.11, 0, 0.12, [0, 0, 0], 4) })
const mug = make((k) => {
  k.tube('#ffc22e', [0, 0, 0], 0.22, 0.2, 0.46)
  k.ring('#fff3d8', [0.27, 0, 0], 0.13, 0.04)
  for (const [x, y, z, r] of [[0, 0.25, 0, 0.17], [-0.14, 0.24, 0.06, 0.1], [0.14, 0.24, 0.05, 0.11], [0.03, 0.24, 0.16, 0.1], [0, 0.25, -0.15, 0.1]]) k.ball('#ffffff', [x, y, z], r)
  k.plain(() => { for (const x of [-0.09, 0.02, 0.12]) k.box('#ffe08a', [x, -0.02, 0.2], [0.04, 0.26, 0.03]) })
})
const broom = make((k) => {
  k.tube('#b5713a', [0, 0.45, 0], 0.045, 0.045, 1)
  k.box('#d63a34', [0, -0.08, 0], [0.34, 0.12, 0.16])
  k.box('#ffd76a', [0, -0.3, 0], [0.46, 0.34, 0.18])
})
const bull = make((k) => {
  ;[['#ff3b4e', 0.5], ['#ffffff', 0.38], ['#ff3b4e', 0.26], ['#ffffff', 0.14]].forEach(([c, r], i) => { k.line = !i; k.tube(c as string, [0, 0, i * 0.03], r as number, r as number, 0.08, [PI / 2, 0, 0]) })
  k.line = true
})
const hearts = make((k) => { k.heart('#ff3b4e', [-0.2, 0.1, 0], 0.2); k.heart('#a884ff', [0.2, -0.1, 0.05], 0.2) })
function bat() {
  const k = new Kit()
  k.ball('#3a2a4c', [0, 0, 0], [0.17, 0.19, 0.15])
  for (const x of [-1, 1]) k.tube('#3a2a4c', [x * 0.1, 0.2, 0], 0, 0.06, 0.15)
  k.plain(() => { for (const x of [-1, 1]) { k.ball('#ff4a4a', [x * 0.06, 0.05, 0.13], 0.035); k.tube('#ffffff', [x * 0.04, -0.09, 0.13], 0.02, 0, 0.07) } })
  for (const x of [-1, 1]) {
    const w = new Kit()
    w.tube('#5b3f7a', [x * 0.27, 0, 0], 0.3, 0.3, 0.04, [PI / 2, x < 0 ? PI / 2 : -PI / 2, 0], 3)
    w.group.name = 'wing' + x
    k.group.add(w.group)
  }
  return k.group
}
function flap(m: THREE.Object3D, now: number) {
  for (const x of [-1, 1]) { const w = m.getObjectByName('wing' + x); if (w) w.rotation.y = x * Math.sin(now * 0.028) * 0.75 }
}
/** 여섯 면에 숫자가 적힌 주사위. 앞면(+z)에 나온 눈이 온다. */
function die(value: number) {
  const k = new Kit(), names = ['n0', 'n1', 'n2', 'n3'] as const, sides: [number, number][] = [[0, 0], [0, PI / 2], [0, PI], [0, -PI / 2], [PI / 2, 0], [-PI / 2, 0]]
  k.box('#fff3d8', [0, 0, 0], [0.8, 0.8, 0.8])
  sides.forEach(([x, y], i) => {
    const face = new THREE.Group(), n = (value + i) % 4, m = new Kit()
    m.pixel(names[n], [0, 0, 0.4], 0.11, ['#2f9e58', '#14101c', '#e0702a', '#d6202f'][n])
    face.add(m.group)
    face.rotation.set(x, y, 0)
    k.group.add(face)
  })
  return k.group
}
/** 앞면은 왕관, 뒷면은 해골 */
const coin = make((k) => {
  k.tube('#e8b23a', [0, 0, 0], 0.36, 0.36, 0.08, [PI / 2, 0, 0], 40)
  k.ring('#ffd23a', [0, 0, 0.04], 0.32, 0.03); k.ring('#ffd23a', [0, 0, -0.04], 0.32, 0.03)
  k.pixel('crown', [0, 0, 0.05], 0.058)
  k.pixel('skull', [0, 0, -0.05], 0.06).rotation.y = PI
})
/** 서로 꼬리를 무는 화살표 두 개 */
const turnArrows = make((k) => {
  for (const s of [0, PI]) {
    k.ring('#ffd23a', [0, 0, 0], 0.5, 0.075, [0, 0, s], PI * 0.72)
    const a = s + PI * 0.72
    k.tube('#ffd23a', [Math.cos(a) * 0.5 - Math.sin(a) * 0.1, Math.sin(a) * 0.5 + Math.cos(a) * 0.1, 0], 0, 0.19, 0.3, [0, 0, a], 12)
  }
})
/** 돋보기 */
const lens = make((k) => {
  k.ring('#ffd23a', [0, 0, 0], 0.34, 0.055)
  k.tube('#8a4a26', [0.38, -0.38, 0], 0.055, 0.07, 0.42, [0, 0, PI / 4])
  k.plain(() => { k.box('#ffffff', [-0.1, 0.1, 0], [0.04, 0.2, 0.01], [0, 0, -0.7]) })
})
/** 권투 장갑. 주먹이 +z를 향한다. */
const punch = make((k) => {
  k.ball('#e0323c', [0, 0, 0.1], [0.3, 0.28, 0.32])
  k.ball('#e0323c', [-0.24, 0.06, 0.06], [0.11, 0.11, 0.2])
  k.tube('#ffffff', [0, 0, -0.26], 0.2, 0.22, 0.2, [PI / 2, 0, 0])
  k.tube('#3a3f55', [0, 0, -0.62], 0.07, 0.07, 0.6, [PI / 2, 0, 0])
})
/** 도장 찍힌 보험 증서 */
const deed = make((k) => {
  k.box('#fff3d8', [0, 0, 0], [0.62, 0.8, 0.04])
  k.box('#c9973f', [0, 0.36, 0.01], [0.7, 0.09, 0.07]); k.box('#c9973f', [0, -0.36, 0.01], [0.7, 0.09, 0.07])
  for (const [y, w] of [[0.22, 0.3], [0.11, 0.44], [0.02, 0.44], [-0.07, 0.36]]) k.dash([0, y, 0.02], w)
  k.tube('#d6202f', [0.14, -0.2, 0.03], 0.1, 0.1, 0.05, [PI / 2, 0, 0], 12)
})
/** 살금살금 훔치는 장갑. 손끝이 +y를 향한다. */
const glove = make((k) => {
  k.ball('#3a3f55', [0, 0, 0], [0.2, 0.22, 0.12])
  for (const [x, y, a] of [[-0.14, 0.24, 0.25], [-0.05, 0.3, 0.08], [0.05, 0.3, -0.08], [0.14, 0.24, -0.25]]) k.ball('#3a3f55', [x, y, 0], [0.05, 0.15, 0.055], [0, 0, a])
  k.ball('#3a3f55', [0.22, 0.03, 0.03], [0.14, 0.055, 0.06], [0, 0, 0.6])
  k.tube('#d63a34', [0, -0.22, 0], 0.16, 0.18, 0.14)
})
const badgeShield = make((k) => { k.tube('#7fd0ff', [0, 0, 0], 0.24, 0.24, 0.07, [PI / 2, 0, 0], 6); k.tube('#ffffff', [0, 0, 0.03], 0.14, 0.14, 0.06, [PI / 2, 0, 0], 6) })
/** 총에 넣을 때 튀어나와 총으로 빨려 들어가는 소품 */
const LOADED: Partial<Record<CardId, () => THREE.Object3D>> = { power: () => star('#ff5a3c'), shard: shardOf, magnet: horseshoe, soft: teddy, reflect: mirror, swap: hearts, buddy: ghost, dice: () => { const m = new THREE.Group(), d = die(3); d.scale.setScalar(0.7); m.add(d); return m } }

export class Acts {
  private props: Prop[] = []
  private ball: { m: THREE.Group; fire: THREE.Group; goal: THREE.Vector3; look: THREE.Vector3; size: number; held: boolean } | null = null
  private h: Host
  constructor(h: Host) { this.h = h }

  private prop(m: THREE.Object3D, delay: number, dur: number, run: Prop['run'], end?: () => void) {
    m.visible = false
    this.h.scene.add(m)
    this.props.push({ m, t0: clock() + delay, dur, run, end })
  }
  /** 정해진 때에 한 번 하는 일 */
  private at(ms: number, work: () => void) { this.prop(new THREE.Group(), 0, Math.max(1, ms), () => {}, work) }
  private face(m: THREE.Object3D) { m.quaternion.copy(this.h.cam.quaternion) }
  /** 총알이 멈춰 있는 곳. 총구와 머리 사이 */
  private hover(i: number) { return this.h.head(i).addScaledVector(temple(this.h.out(i)), 1.15).setY(0.66) }
  private boom(p: THREE.Vector3, color: string, size: number, delay = 0) {
    const m = star(color)
    m.position.copy(p)
    this.prop(m, delay, 420, (k) => { this.face(m); m.rotateZ(k * 0.5); m.scale.setScalar(size * pop(k, 0.3, 0.55)) })
  }
  private wave(at: () => THREE.Vector3, color: string, from: number, to: number, delay: number, dur = 600) {
    const k = new Kit()
    k.lit(() => k.ring(color, [0, 0, 0], 1, 0.025))
    this.prop(k.group, delay, dur, (p) => { this.face(k.group); k.group.position.copy(at()); k.group.scale.setScalar(Math.max(0.001, from + (to - from) * smooth(p))) })
  }
  /** 여러 조각이 사방으로 튀었다가 바닥에 한 번 튕긴다. */
  private scatter(make: () => THREE.Object3D, from: THREE.Vector3, n: number, reach: number, floor: number, size: number, delay: number) {
    for (let i = 0; i < n; i++) {
      const m = make(), a = i * 2.4, far = reach * (0.45 + ((i * 37) % 60) / 100), end = from.clone().add(new THREE.Vector3(Math.sin(a) * far, 0, Math.cos(a) * far)).setY(floor)
      const rest = end.clone().lerp(from, -0.25).setY(floor), high = 0.5 + (i % 4) * 0.3
      this.prop(m, delay, 1000 + (i % 5) * 90, (k) => {
        const fly = part(k, 0, 0.6), hop = part(k, 0.6, 1)
        m.position.copy(hop ? this.along(end, rest, hop, 0.3) : this.along(from, end, 1 - (1 - fly) ** 1.6, high))
        m.rotation.set(k * 14 + i, k * 11, i)
        m.scale.setScalar(size * (1 - part(k, 0.85, 1)) + 0.001)
      })
      if (i % 3 === 0) this.at(delay + 600 + (i % 5) * 55, () => sfx.clink())
    }
  }
  private along(a: THREE.Vector3, b: THREE.Vector3, k: number, high: number) {
    const p = a.clone().lerp(b, k)
    p.y += Math.sin(k * PI) * high
    return p
  }

  clear() {
    this.props.forEach((p) => this.h.scene.remove(p.m))
    this.props = []
  }
  dropBullet() {
    if (this.ball) this.h.scene.remove(this.ball.m)
    this.ball = null
  }
  /** 총알이 나와 얼굴 앞에 느리게 멈춘다. 이어지는 장면이 이 총알을 바꾼다. */
  shoot(i: number, from: THREE.Vector3) {
    this.dropBullet()
    const m = round(), fire = new THREE.Group(), k = new Kit()
    k.lit(() => { for (let n = 0; n < 7; n++) { const a = (n / 7) * PI * 2; k.tube(n % 2 ? '#ffd23a' : '#ff5a3c', [Math.sin(a) * 0.1, Math.cos(a) * 0.1, -0.3], 0.07, 0, 0.38, [PI / 2, 0, 0], 8) } })
    fire.add(k.group)
    fire.visible = false
    m.add(fire)
    m.position.copy(from)
    this.h.scene.add(m)
    this.ball = { m, fire, goal: this.hover(i), look: this.h.head(i), size: 1.15, held: false }
  }

  // ---------- 총에 맞은 뒤 ----------
  step(s: Step) {
    this.clear()
    const h = this.h, ball = this.ball, to = h.head(s.to), sound = (ms: number, work: () => void) => this.at(ms, work)
    const near = (i: number, d: number, y = 0) => { const p = h.head(i).addScaledVector(h.out(i), -d); p.y += y; return p }
    if (s.id === 'reflect') {
      // 거울이 막아서고 → 총알이 파고들며 버티다가 → 튕겨서 테이블에 한 번 더 맞고 상대에게 간다.
      const m = mirror(), a = this.hover(s.from), d = temple(h.out(s.from)), stand = h.head(s.from).addScaledVector(d, 0.72).setY(0.66), hit = stand.clone().addScaledVector(d, 0.2), b = this.hover(s.to)
      const mid = hit.clone().lerp(b, 0.5).setY(0.4)
      this.prop(m, 0, 1150, (k) => {
        const land = part(k, 0, 0.22), press = part(k, 0.42, 0.98)
        m.position.copy(stand).addScaledVector(d, -press * 0.14).setY(stand.y + (1 - land) ** 2 * 1.6)
        m.lookAt(a.clone().setY(m.position.y))
        m.rotateY((1 - land) * PI * 3)
        m.rotateX(-press * 0.25 + Math.sin(press * 70) * 0.05 * press)
        m.scale.setScalar(1.7 * Math.min(1, 0.2 + land))
      })
      this.boom(stand.clone().addScaledVector(d, 0.25).setY(1.05), '#ffffff', 0.7, 260)
      if (ball) {
        ball.held = true
        this.prop(new THREE.Group(), 0, 2350, (k) => {
          const go = part(k, 0.13, 0.205), one = part(k, 0.49, 0.69), two = part(k, 0.69, 0.93)
          ball.size = one > 0 ? 2.1 : 1.3
          ball.look.copy(two ? to : one ? mid : stand)
          ball.m.position.copy(two ? this.along(mid, b, two, 0.9) : one ? hit.clone().lerp(mid, one) : a.clone().lerp(hit, go * go))
          if (go === 1 && !one) { ball.m.position.addScaledVector(d, Math.sin(k * 400) * 0.02); h.burst(hit, '#ffe9a8', 1, 2.2, 0.05, 0.35) }
          if (one) h.burst(ball.m.position, '#a9e6ff', 1, 0.2, 0.09, 0.45, 0, 0)
        }, () => { ball.held = false; ball.goal.copy(b); ball.size = 1.15 })
      }
      sound(480, () => { sfx.ping(0); for (let n = 0; n < 3; n++) this.wave(() => hit, n % 2 ? '#ffffff' : '#7fd0ff', 0.2, 1.1, n * 190, 420) })
      // 버티던 거울이 깨지면서 총알을 튕겨 낸다.
      sound(1150, () => {
        sfx.fx('reflect'); h.shake(0.7)
        this.boom(hit, '#ffffff', 2)
        h.burst(hit, '#d8f3ff', 18, 3.4, 0.08, 0.7)
        this.scatter(make((k) => k.lit(() => k.tube('#bfeeff', [0, 0, 0], 0, 0.12, 0.26, [0, 0, 0], 3))), hit, 9, 1.8, 0.1, 1, 0)
      })
      sound(1620, () => { sfx.ping(1); h.shake(0.4); this.boom(mid, '#ffd23a', 1.3); h.burst(mid, '#ffd23a', 14, 3, 0.06, 0.6) })
      sound(2190, () => { sfx.ping(2); this.boom(b, '#ff3b4e', 1.1) })
    } else if (s.id === 'insure') {
      const d = temple(h.out(s.to)), m = deed(), stand = to.clone().addScaledVector(d, 0.72).setY(0.66), gold = make((k) => k.tube('#ffd23a', [0, 0, 0], 0.11, 0.11, 0.04, [PI / 2, 0, 0], 16))
      if (ball) {
        // 증서가 막아서서 총알을 받아 내고 보험금이 쏟아진다.
        const a = this.hover(s.to), hit = stand.clone().addScaledVector(d, 0.12), end = a.clone().setY(0.1)
        this.prop(m, 0, 2250, (k) => {
          const land = part(k, 0, 0.16), jolt = Math.sin(part(k, 0.45, 0.6) * PI) * 0.12
          m.position.copy(stand).addScaledVector(d, -jolt).setY(stand.y + (1 - land) ** 2 * 1.5)
          m.lookAt(a.x, m.position.y, a.z)
          m.scale.setScalar(1.6 * pop(k, 0.08, 0.92))
        })
        ball.held = true
        this.prop(new THREE.Group(), 0, 2000, (k) => {
          const go = part(k, 0.4, 0.52), out = part(k, 0.52, 0.85)
          ball.m.position.copy(out ? this.along(hit, end, out, 0.5) : a.clone().lerp(hit, go * go))
          if (out) { ball.fire.visible = false; ball.size = 1 - out * 0.9 }
        }, () => this.dropBullet())
        sound(1040, () => { sfx.fx('insure'); h.shake(0.5); this.boom(hit, '#ffd23a', 1.6); this.scatter(gold, hit, 14, 2, 0.12, 1.2, 0) })
      } else {
        // 안 터졌으니 증서가 나타나 보험료를 걷어 간다.
        const front = near(s.to, 1.25, 0.3)
        this.prop(m, 0, 2250, (k) => {
          this.face(m)
          m.position.copy(front)
          m.position.y += Math.sin(part(k, 0.36, 0.5) * PI) * -0.25 + part(k, 0.75, 1) * 1.2
          m.rotateZ(Math.sin(k * 12) * 0.06)
          m.scale.setScalar(1.05 * pop(k, 0.12, 0.85))
        })
        sound(1100, () => { sfx.fx('insure'); h.shake(0.4); this.boom(front.clone().addScaledVector(h.out(s.to), 0.3), '#ff3b4e', 1.7); this.scatter(gold, front, 7, 1.3, 0.12, 1, 0) })
      }
    } else if (s.id === 'dice') {
      // 주사위가 총알 위에서 구르다가 멈추고, 나온 눈만큼 총알이 커지거나 쪼그라든다.
      const m = die(s.n), top = this.hover(s.to).setY(1.1), color = ['#4fd67a', '#ffd23a', '#ff8a3d', '#ff3b4e'][s.n]
      this.prop(m, 0, 2600, (k) => {
        const roll = part(k, 0, 0.56), left = (1 - roll) ** 2, tada = Math.sin(part(k, 0.56, 0.7) * PI) * 0.35
        this.face(m)
        m.rotateX(-0.12)
        m.rotateY(0.18)
        m.rotateX(left * PI * 9)
        m.rotateY(left * PI * 7)
        m.position.copy(top).setY(top.y + Math.abs(Math.cos(roll * PI * 3.5)) * (1 - roll) * 0.45)
        m.scale.setScalar((0.62 + tada) * pop(k, 0.06, 0.92))
      })
      sound(60, () => sfx.fx('dice'))
      sound(1480, () => {
        if (s.n) { sfx.ping(s.n - 1); h.shake(s.n * 0.3) } else sfx.boing()
        this.boom(top, color, 1.2 + s.n * 0.4)
        h.burst(top, color, 8 + s.n * 6, 2 + s.n * 0.5, 0.07, 0.8)
        if (!ball) return
        ball.size = 0.6 + s.n * 0.45
        ball.fire.visible = s.n > 1
        ball.fire.scale.setScalar(0.7 + s.n * 0.15)
      })
    } else if (s.id === 'power') {
      for (let i = 0; i < Math.min(5, s.n - 1); i++) sound(250 + i * 300, () => {
        sfx.fx('power')
        h.shake(0.35 + i * 0.12)
        if (!ball) return
        ball.fire.visible = true
        ball.size += 0.45
        ball.fire.scale.setScalar(1 + i * 0.12)
        this.boom(ball.goal, i % 2 ? '#ffd23a' : '#ff5a3c', 1.5 + i * 0.25)
        this.wave(() => ball.goal, '#ff8a3d', 0.2, 1.1 + i * 0.2, 0)
        h.burst(ball.goal, '#ff8a3d', 9, 2.2, 0.07, 0.6)
      })
    } else if (s.id === 'soft') {
      // 곰인형이 뛰어들어 배로 받아 내고 → 솜이 터지고 → 총알이 솜에 싸여 힘없이 튕겨 나온다.
      const m = teddy(), d = temple(h.out(s.to)), stand = to.clone().addScaledVector(d, 0.66).setY(0.62), belly = stand.clone().addScaledVector(d, 0.22), a = this.hover(s.to), gone = !s.n
      this.prop(m, 0, 2450, (k) => {
        const land = part(k, 0, 0.13), dent = part(k, 0.235, 0.33), back = part(k, 0.33, 0.6), joy = gone ? part(k, 0.66, 0.9) : 0
        // 푹 들어갔다가 출렁이며 돌아온다.
        const push = back ? Math.cos(back * PI * 5) * (1 - back) ** 2 : smooth(dent)
        m.position.copy(stand).addScaledVector(d, -push * 0.16)
        m.position.y += (1 - land * land) * 2 + Math.abs(Math.sin(joy * PI * 2)) * 0.25
        m.lookAt(a.x, m.position.y, a.z)
        m.rotateZ(Math.sin(joy * PI * 4) * 0.2)
        const plop = Math.sin(part(k, 0.12, 0.22) * PI) * 0.25
        m.scale.set(1 + push * 0.4 + plop, 1 + push * 0.12 - plop, Math.max(0.3, 1 - push * 0.62 + plop)).multiplyScalar(1.35 * pop(k, 0.05, 0.92))
      })
      sound(320, () => sfx.fx('soft'))
      sound(800, () => {
        sfx.boing()
        for (const [c, n] of [['#ffffff', 16], ['#ffe6ef', 9], ['#fff3d8', 7]] as const) h.burst(belly, c, n, 2, 0.13, 1.5, 0.5, 0.7)
        if (!ball) return
        ball.fire.visible = ball.fire.visible && s.n > 1
        // 총알에 솜이 엉겨 붙는다.
        const fluff = new Kit()
        for (let i = 0; i < 7; i++) fluff.ball('#ffffff', [Math.sin(i * 2.4) * 0.09, Math.cos(i * 2.4) * 0.09, 0.2 - i * 0.05], 0.075)
        ball.m.add(fluff.group)
      })
      if (ball) {
        ball.held = true
        const size = ball.size, end = a.clone().addScaledVector(d, 0.35).setY(0.32)
        this.prop(new THREE.Group(), 0, 2350, (k) => {
          const go = part(k, 0.2, 0.33), out = part(k, 0.36, gone ? 0.68 : 0.56)
          ball.size = size * (out ? 1 - out * (gone ? 0.35 : 0.3) : 1)
          ball.m.position.copy(out ? this.along(belly, gone ? end : a, out, gone ? 0.75 : 0.2) : a.clone().lerp(belly, go ** 3))
          if (gone && out === 1) { ball.m.position.y += Math.abs(Math.sin(part(k, 0.68, 0.86) * PI * 2)) * 0.12 * (1 - part(k, 0.68, 0.86)); if (k > 0.9) ball.size = 0 }
        }, () => { if (gone) this.dropBullet(); else ball.held = false })
      }
      if (gone) sound(1600, () => sfx.clink())
    } else if (s.id === 'shield') {
      // 몸을 감싼 보호막의 총 쪽 겉면에서 막힌다.
      const d = temple(h.out(s.to)), wall = to.clone().addScaledVector(d, 0.98).setY(0.66), back = wall.clone().addScaledVector(d, 0.7).setY(-0.6)
      if (ball) {
        ball.held = true
        const a = ball.m.position.clone()
        this.prop(new THREE.Group(), 100, 1100, (k) => {
          const off = part(k, 0.32, 1)
          ball.m.position.copy(off ? this.along(wall, back, off, 1.3) : a.clone().lerp(wall, part(k, 0, 0.32) ** 2))
          if (off) { ball.look.copy(ball.m.position).add(new THREE.Vector3(Math.sin(off * 14), Math.cos(off * 14), 0.2)); ball.size = 1.2 * (1 - off * off) }
        }, () => this.dropBullet())
      }
      sound(450, () => { sfx.fx('shield'); this.boom(wall, '#bfeaff', 1.1); this.wave(() => wall, '#7fd0ff', 0.5, 1.7, 0, 500) })
    } else if (s.id === 'hit') {
      if (ball) {
        ball.held = true
        const a = ball.m.position.clone(), b = near(s.to, 0.4, 0.05)
        this.prop(new THREE.Group(), 0, 190, (k) => ball.m.position.copy(a).lerp(b, k * k), () => this.dropBullet())
      }
      sound(200, () => { sfx.fx('hit'); h.hurt(s.to); h.kick(0); this.boom(near(s.to, 0.75, 0.1), '#ffd23a', 1.6 + s.n * 0.35); this.boom(near(s.to, 0.8, 0.1), '#ff3b4e', 1 + s.n * 0.2, 60) })
    } else if (s.id === 'miss') {
      // 테이블 쪽에서 권투 장갑이 튀어나와 쏜 사람을 때린다.
      const m = punch(), a = near(s.to, 1.9, -0.25), b = near(s.to, 0.62, 0.02)
      this.prop(m, 0, 1900, (k) => {
        const back = Math.sin(part(k, 0.1, 0.42) * PI * 0.5) * 0.35, go = part(k, 0.42, 0.474), off = smooth(part(k, 0.55, 0.9))
        m.position.copy(a).addScaledVector(h.out(s.to), -back * (1 - go)).lerp(b, go * (1 - off))
        m.lookAt(to)
        m.scale.setScalar((1 + go * (1 - off) * 0.35) * pop(k, 0.1, 0.9))
      })
      sound(900, () => { sfx.fx('hit'); h.hurt(s.to); this.boom(b, '#ffd23a', 2); this.boom(b, '#ff3b4e', 1.3, 60) })
    } else if (s.id === 'shard') {
      // 총알이 터져 조각이 사방으로 튀고, 큰 조각 하나가 느리게 돌다가 갑자기 꽂힌다.
      const a = near(s.from, 0.7, 0.3), b = near(s.to, 0.45, 0.1), m = shardOf(), aim = b.clone().sub(a).normalize()
      this.boom(a, '#ffffff', 1.2, 180)
      this.boom(a, '#ff7a2a', 1.7, 240)
      this.boom(a, '#ffd23a', 1.1, 300)
      sound(220, () => {
        sfx.fx('shard'); h.shake(1)
        h.burst(a, '#ffd98a', 22, 4.5, 0.06, 0.7)
        h.burst(a, '#8d8580', 10, 1.2, 0.15, 1.1, 1.2, -0.4)
        this.wave(() => a, '#ffb03a', 0.2, 2.4, 0, 450)
      })
      this.scatter(shardOf, a, 16, 2.9, 0.12, 0.95, 220)
      this.prop(m, 220, 1280, (k) => {
        const slow = part(k, 0.2, 0.8), last = part(k, 0.8, 1), go = part(k, 0, 0.2) * 0.35 + slow * 0.15 + last * last * 0.5
        m.position.copy(this.along(a, b, go, 1))
        // 느린 동안에는 천천히 돌고, 끝에는 뾰족한 쪽이 상대를 향한다.
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), aim)
        m.rotateX((1 - part(k, 0.55, 0.8)) * (k * 9 + 1.5))
        m.rotateY(k * 9)
        m.scale.setScalar(2.2 + Math.sin(slow * PI) * 1)
        h.burst(m.position, last ? '#ff5a3c' : '#ffd98a', 1, 0.3, 0.06, 0.4)
      })
      sound(1230, () => sfx.pop())
      sound(1500, () => { h.hurt(s.to); h.shake(0.8); sfx.fx('hit'); this.boom(b, '#ff7a2a', 2.1); this.boom(b, '#ffd23a', 1.3, 60); this.scatter(shardOf, b, 5, 1.1, 0.12, 0.7, 0) })
    } else if (s.id === 'buddy') {
      const m = ghost(), a = near(s.from, 0.5, 0.9), b = near(s.to, 0.85, 0.5)
      this.prop(m, 0, 2200, (k) => {
        this.face(m)
        const boo = Math.sin(part(k, 0.55, 0.75) * PI)
        m.position.copy(this.along(a, b, smooth(part(k, 0.16, 0.55)), 0.9))
        m.position.y += Math.sin(k * 24) * 0.07 + part(k, 0.8, 1) * 1.4
        m.rotateZ(Math.sin(k * 20) * 0.16)
        m.scale.setScalar((1.6 + boo * 1.3) * pop(k, 0.12, 0.84))
      })
      sound(200, () => sfx.fx('buddy'))
      sound(1300, () => { h.hurt(s.to); h.burst(b, '#ffffff', 12, 1.8, 0.1, 0.8, 0.5, 0) })
    } else if (s.id === 'vampire') {
      const m = bat(), heart = make((k) => k.heart('#ff3b4e', [0, -0.42, 0.05], 0.17))(), a = near(s.to, 0.4, 1), b = near(s.from, 0.55, 0.3), c = near(s.to, 1, 0.5)
      m.add(heart)
      this.prop(m, 0, 1700, (k) => {
        this.face(m)
        flap(m, clock())
        const go = smooth(part(k, 0.05, 0.36)), back = smooth(part(k, 0.46, 0.88))
        m.position.copy(back ? this.along(b, c, back, 1) : this.along(a, b, go, 0.8))
        heart.visible = k > 0.42
        m.scale.setScalar(2 * pop(k, 0.08, 0.9))
      })
      sound(150, () => sfx.fx('vampire'))
      sound(690, () => h.burst(b, '#ff3b4e', 12, 1.8, 0.08, 0.7))
      sound(1500, () => { sfx.pop(); h.burst(c, '#7df0a0', 12, 1.8, 0.07, 0.8) })
    } else if (s.id === 'magnet') this.stick(s.to, 0)
  }
  /** 머리 위에 자석이 떨어져 붙고, 힘이 몸으로 모여든다. */
  private stick(i: number, delay: number) {
    const m = horseshoe(), h = this.h, top = h.head(i).addScaledVector(h.out(i), -0.35)
    top.y += 0.85
    this.prop(m, delay, 1900, (k) => {
      this.face(m)
      const land = part(k, 0, 0.2)
      m.position.copy(top).setY(top.y + (1 - land * land) * 2)
      m.scale.setScalar(1.35 * pop(k, 0.05, 0.9))
      m.rotateZ(Math.sin(part(k, 0.2, 0.55) * PI * 5) * 0.25 * (1 - part(k, 0.2, 0.55)))
    })
    this.at(delay + 380, () => { sfx.fx('magnet'); h.burst(top, '#ff8a9a', 10, 2, 0.07, 0.6) })
    for (let n = 0; n < 4; n++) this.wave(() => h.head(i).addScaledVector(h.out(i), -0.5), n % 2 ? '#ffffff' : '#ff3b4e', 1.7, 0.25, delay + 450 + n * 260, 620)
  }

  /** 동전이 높이 떴다가 떨어져 결과를 보여준다. */
  flip(who: number, heads: boolean) {
    const h = this.h, m = coin(), o = h.out(who), at = h.head(who).addScaledVector(o, -1.1).addScaledVector(new THREE.Vector3(o.z, 0, -o.x), 0.3).setY(0.75), color = heads ? '#4fd67a' : '#ff5a3c'
    this.prop(m, 0, 2650, (k) => {
      const air = part(k, 0.08, 0.62), tada = Math.sin(part(k, 0.62, 0.74) * PI) * 0.4
      this.face(m)
      m.position.copy(at)
      m.position.y += Math.sin(air * PI) * 1.05 + Math.abs(Math.sin(part(k, 0.62, 0.74) * PI)) * 0.12
      // 정해진 면이 카메라를 보고 멈춘다.
      m.rotateX((1 - air) * PI * 14 + (heads ? 0 : PI))
      if (!heads) m.rotateZ(PI)
      m.scale.setScalar((1.25 + tada) * pop(k, 0.06, 0.95))
    })
    this.at(210, () => sfx.fx('coin'))
    this.at(1640, () => { sfx.fx('land'); this.boom(at.clone().addScaledVector(o, 0.3), color, 2); h.burst(at, color, 16, 2.4, 0.07, 0.8); if (!heads) h.shake(0.5) })
  }

  // ---------- 카드를 쓰는 순간 ----------
  /** who가 카드를 썼다. aimed는 지명수배나 소매치기처럼 겨누는 사람, fangs는 훔친 것이 흡혈인지. */
  card(id: CardId, who: number, aimed: number, fangs = false) {
    const h = this.h, gun = h.gun, D = CARD_OUT, side = () => { const o = h.out(who); return new THREE.Vector3(o.z, 0, -o.x) }
    const loaded = LOADED[id]?.()
    if (loaded) {
      this.prop(loaded, D, 850, (k) => {
        this.face(loaded)
        const p = gun.position.clone().addScaledVector(side(), 0.2)
        loaded.position.copy(p).setY(p.y + 0.95 * (1 - part(k, 0.55, 1) ** 2))
        loaded.rotateZ(Math.sin(k * 16) * 0.15 + part(k, 0.55, 1) * 5)
        loaded.scale.setScalar(Math.max(0.001, pop(k, 0.25, 2) * (1 - part(k, 0.6, 1) * 0.92)))
      }, () => { sfx.pop(); h.kick(0.6); h.burst(gun.position, '#ffffff', 9, 1.8, 0.06, 0.5) })
      this.at(D, () => sfx.fx(id))
    } else if (id === 'beer') {
      const m = mug(), at = () => h.head(who).addScaledVector(h.out(who), -0.85).addScaledVector(side(), -0.36)
      this.prop(m, D - 100, 1500, (k) => {
        this.face(m)
        const drink = smooth(part(k, 0.22, 0.4)) * (1 - smooth(part(k, 0.78, 0.9)))
        m.position.copy(at())
        m.position.y += -0.25 + drink * 0.3 + Math.sin(part(k, 0.4, 0.75) * PI * 6) * 0.025
        m.position.addScaledVector(side(), drink * 0.1)
        m.rotateZ(drink * 1.15)
        m.scale.setScalar(1.25 * pop(k, 0.14, 0.9))
      })
      for (const t of [380, 560, 740]) this.at(D + t, () => { sfx.fx('beer'); h.burst(at(), '#ffffff', 4, 0.9, 0.07, 0.6) })
      this.at(IMPACT.beer!, () => { sfx.card(); h.burst(h.head(who).addScaledVector(h.out(who), -1), '#7df0a0', 16, 2, 0.08, 0.9) })
    } else if (id === 'insure') {
      const m = deed(), at = h.head(who).addScaledVector(h.out(who), -1.2).setY(0.95)
      this.prop(m, D, 900, (k) => { this.face(m); m.position.copy(at); m.rotateZ((1 - part(k, 0, 0.3)) * 0.8); m.scale.setScalar((1.2 + Math.sin(part(k, 0.35, 0.5) * PI) * 0.25) * pop(k, 0.18, 0.88)) })
      this.at(D + 380, () => { sfx.fx('insure'); this.boom(at.clone().addScaledVector(h.out(who), 0.25), '#ff3b4e', 1.5) })
    } else if (id === 'toast') {
      // 저마다 잔을 들어 가운데서 부딪친 뒤 돌아가 마신다.
      const mid = new THREE.Vector3(0, 1.35, 0)
      for (const i of h.alive()) {
        const m = mug(), o = h.out(i), home = h.head(i).addScaledVector(o, -0.8).addScaledVector(temple(o), 0.25), meet = mid.clone().addScaledVector(o, 0.42)
        this.prop(m, D - 100, 1550, (k) => {
          const go = smooth(part(k, 0.12, 0.42)), back = smooth(part(k, 0.5, 0.68)), drink = smooth(part(k, 0.68, 0.76)) * (1 - smooth(part(k, 0.9, 0.97)))
          m.position.copy(this.along(home, meet, go - back, 0.25))
          m.position.y += drink * 0.22
          this.face(m)
          m.rotateZ(Math.sin(part(k, 0.36, 0.5) * PI) * 0.35 + drink * 1.1)
          m.scale.setScalar(1.35 * pop(k, 0.1, 0.94))
        })
        this.at(IMPACT.beer!, () => h.burst(h.head(i).addScaledVector(o, -0.8), '#7df0a0', 9, 1.8, 0.08, 0.9))
      }
      this.at(D + 540, () => { sfx.fx('toast'); h.shake(0.25); this.boom(mid, '#ffd23a', 1.7); h.burst(mid, '#ffffff', 16, 2.6, 0.09, 0.9); h.burst(mid, '#ffe08a', 12, 2.2, 0.07, 0.8) })
      for (const t of [980, 1140]) this.at(D + t, () => sfx.fx('beer'))
    } else if (id === 'thief' && aimed >= 0) {
      const m = glove(), prize = fangs ? bat() : badgeShield(), a = h.head(who).addScaledVector(h.out(who), -0.8), b = h.head(aimed).addScaledVector(h.out(aimed), -0.7), start = D + 50, whole = STEAL.back - start
      prize.position.set(0, 0.42, 0.05)
      prize.visible = false
      m.add(prize)
      this.prop(m, start, whole + 150, (k) => {
        const ms = k * (whole + 150), reach = STEAL.grab - start, go = smooth(part(ms, 0, reach - 60)), back = smooth(part(ms, reach + 120, whole))
        prize.visible = ms > reach
        this.face(m)
        m.position.copy(this.along(a, b, go - back, 0.9))
        // 갈 때는 살금살금, 잡을 때는 움찔한다.
        m.rotateZ(Math.sin(go * PI * 5) * 0.25 * (1 - back) + back * PI * 2)
        m.scale.setScalar((1.7 + Math.sin(part(ms, reach - 80, reach + 120) * PI) * 0.6) * pop(k, 0.12, 0.92))
      })
      this.at(D, () => sfx.fx('thief'))
      this.at(STEAL.grab, () => { sfx.pop(); this.boom(b, '#ffffff', 1.4) })
      this.at(STEAL.back, () => { sfx.fx(fangs ? 'vampire' : 'shield'); h.burst(a, fangs ? '#b58cff' : '#bfeaff', 14, 2.2, 0.08, 0.8) })
    } else if (id === 'extra') {
      const m = round()
      this.prop(m, D, 750, (k) => { m.position.copy(gun.position); m.position.y += 1.5 * (1 - k * k); m.rotation.set(PI / 2, 0, k * 12); m.scale.setScalar(1.5 * pop(k, 0.2, 0.85)) }, () => { sfx.fx('extra'); h.kick(1); h.burst(gun.position, '#ff5a3c', 14, 2.2, 0.08, 0.6) })
    } else if (id === 'respin') {
      this.at(D, () => { sfx.fx('respin'); h.twirl(3, 900) })
      for (let n = 0; n < 6; n++) {
        const m = round()
        this.prop(m, D, 950, (k) => {
          this.face(m)
          const a = (n / 6) * PI * 2 + k * 11, r = 0.62 * (1 - part(k, 0.5, 1) ** 2)
          m.position.copy(gun.position).add(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0.2).applyQuaternion(h.cam.quaternion))
          m.rotateX(-PI / 2)
          m.scale.setScalar(0.85 * pop(k, 0.2, 0.85))
        })
      }
      this.at(D + 950, () => { h.kick(0.8); h.burst(gun.position, '#ffd23a', 12, 2, 0.07, 0.6) })
    } else if (id === 'clean') {
      const m = broom()
      this.prop(m, D, 1050, (k) => {
        this.face(m)
        const x = Math.sin(k * PI * 4)
        m.position.copy(gun.position).add(new THREE.Vector3(x * 0.55, 0.35, 0.45).applyQuaternion(h.cam.quaternion))
        m.rotateZ(x * 0.45)
        m.scale.setScalar(1.15 * pop(k, 0.12, 0.88))
      })
      for (const t of [130, 390, 650, 900]) this.at(D + t, () => { sfx.fx('clean'); h.burst(gun.position, '#efe4cf', 8, 1.6, 0.1, 0.7, 0.8, 0.2) })
    } else if (id === 'shield') {
      const at = () => h.head(who).setY(h.head(who).y - 0.15)
      for (let n = 0; n < 3; n++) this.wave(at, n % 2 ? '#ffffff' : '#7fd0ff', 1.9, 0.95, D + n * 160, 450)
      this.at(D, () => { sfx.fx('shield'); h.burst(at(), '#bfeaff', 14, 2.4, 0.07, 0.8) })
    } else if (id === 'vampire') {
      const m = bat()
      this.prop(m, D, 1200, (k) => {
        this.face(m)
        flap(m, clock())
        const a = k * PI * 3, r = 1.05 * (1 - part(k, 0.7, 1))
        m.position.copy(h.head(who)).addScaledVector(side(), Math.cos(a) * r).addScaledVector(h.out(who), Math.sin(a) * r * 0.4 - 0.45)
        m.position.y += 0.35 + k * 0.25
        m.scale.setScalar(1.1 * pop(k, 0.12, 0.88))
      }, () => h.burst(h.head(who), '#b58cff', 12, 1.8, 0.08, 0.8))
      this.at(D, () => sfx.fx('vampire'))
    } else if (id === 'wanted' && aimed >= 0) {
      const m = bull(), a = h.head(who).setY(1.6), b = h.head(aimed).addScaledVector(h.out(aimed), -0.8)
      b.y += 0.15
      this.prop(m, D, 1400, (k) => {
        this.face(m)
        m.position.copy(this.along(a, b, smooth(part(k, 0.12, 0.5)), 1.1))
        m.rotateZ(part(k, 0.12, 0.5) * PI * 4)
        m.scale.setScalar((1.5 + Math.sin(part(k, 0.5, 0.65) * PI) * 0.7) * pop(k, 0.12, 0.9))
      })
      this.at(D + 700, () => { sfx.fx('wanted'); this.boom(b, '#ff3b4e', 2); h.burst(b, '#ffd23a', 12, 2.2, 0.08, 0.7) })
    } else if (id === 'peek') {
      const m = lens()
      this.prop(m, D, 950, (k) => {
        this.face(m)
        m.position.copy(gun.position).add(new THREE.Vector3(Math.sin(k * PI * 2) * 0.35, 0.12 + Math.sin(k * PI * 4) * 0.05, 0.5).applyQuaternion(h.cam.quaternion))
        m.scale.setScalar(1.05 * pop(k, 0.15, 0.88))
      })
      this.at(D, () => sfx.fx('peek'))
    } else if (id === 'reverse') {
      // 한쪽으로 돌던 화살표가 멈칫했다가 뒤집혀서 거꾸로 돈다.
      const m = turnArrows()
      this.prop(m, D, 950, (k) => {
        this.face(m)
        m.position.copy(gun.position).add(new THREE.Vector3(0, 0.1, 0.5).applyQuaternion(h.cam.quaternion))
        m.rotateY(smooth(part(k, 0.36, 0.56)) * PI)
        m.rotateZ((k < 0.45 ? smooth(part(k, 0, 0.45)) : 1 + part(k, 0.45, 1) * 1.4) * PI * 1.4)
        m.scale.setScalar(0.95 * pop(k, 0.16, 0.88))
      })
      this.at(D, () => sfx.fx('reverse'))
      this.at(D + 430, () => { h.kick(0.5); h.burst(gun.position, '#ffd23a', 14, 2.2, 0.08, 0.7) })
    } else if (id === 'pass') {
      this.at(D, () => { sfx.fx('pass'); h.twirl(4, 1000) })
      for (let n = 0; n < 9; n++) this.at(D + n * 80, () => h.burst(gun.position, '#bff5cf', 3, 0.5, 0.08, 0.6, 0.5, 0))
    }
  }

  frame(now: number, dt: number) {
    for (const p of [...this.props]) {
      if (now < p.t0) continue
      const k = clamp((now - p.t0) / p.dur)
      p.m.visible = true
      p.run(k, p.m)
      if (k < 1) continue
      this.h.scene.remove(p.m)
      this.props = this.props.filter((x) => x !== p)
      p.end?.()
    }
    const b = this.ball
    if (!b) return
    if (!b.held) b.m.position.lerp(b.goal, 1 - Math.exp(-dt * 8))
    b.m.lookAt(b.look)
    b.m.rotateZ(now * 0.006)
    b.m.scale.setScalar(Math.max(0.001, b.m.scale.x + (b.size - b.m.scale.x) * (1 - Math.exp(-dt * 12))))
    b.fire.scale.z = b.fire.scale.x * (1 + Math.sin(now * 0.05) * 0.18)
  }
}
