// 카드마다 하나씩 있는 3D 연출. 총에 맞은 뒤의 장면(step)과 카드를 쓰는 순간(card)을 보여준다.
import * as THREE from 'three'
import type { CardId, Step, StepId } from './engine.ts'
import { Kit, outline, paint, sealed } from './kit.ts'
import { sfx } from './sound.ts'

const PI = Math.PI
/** 장면이 시작되고 체력이 실제로 바뀌는 때(ms). 하트와 글자가 여기에 맞춰 움직인다. */
export const IMPACT: Partial<Record<StepId, number>> = { hit: 250, shield: 450, shard: 900, buddy: 1300, vampire: 1500, swap: 1650, beer: 2250 }
/** 여러 사람이 나와서 넓게 비추는 장면 */
export const WIDE: StepId[] = ['reflect', 'shard', 'buddy', 'vampire', 'swap']
/** 크게 보여준 카드가 사라지고 연출이 시작되는 때(ms) */
export const CARD_OUT = 1350

/** 무대가 빌려주는 것 */
export interface Host {
  scene: THREE.Scene; cam: THREE.Camera; gun: THREE.Object3D
  head(i: number): THREE.Vector3
  /** 테이블 가운데에서 그 사람 쪽을 가리키는 방향 */
  out(i: number): THREE.Vector3
  burst(from: THREE.Vector3, color: string, n: number, speed: number, size: number, life: number, grow?: number, fall?: number): void
  hurt(i: number): void
  kick(n: number): void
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
/** 총에 넣을 때 튀어나와 총으로 빨려 들어가는 소품 */
const LOADED: Partial<Record<CardId, () => THREE.Object3D>> = { power: () => star('#ff5a3c'), shard: shardOf, magnet: horseshoe, soft: teddy, reflect: mirror, swap: hearts, buddy: ghost }

export class Acts {
  private props: Prop[] = []
  private ball: { m: THREE.Group; fire: THREE.Group; goal: THREE.Vector3; look: THREE.Vector3; size: number; held: boolean } | null = null
  private h: Host
  constructor(h: Host) { this.h = h }

  private prop(m: THREE.Object3D, delay: number, dur: number, run: Prop['run'], end?: () => void) {
    m.visible = false
    this.h.scene.add(m)
    this.props.push({ m, t0: performance.now() + delay, dur, run, end })
  }
  /** 정해진 때에 한 번 하는 일 */
  private at(ms: number, work: () => void) { this.prop(new THREE.Group(), 0, Math.max(1, ms), () => {}, work) }
  private face(m: THREE.Object3D) { m.quaternion.copy(this.h.cam.quaternion) }
  private hover(i: number) {
    const out = this.h.out(i)
    return this.h.head(i).addScaledVector(out, -1).addScaledVector(new THREE.Vector3(out.z, 0, -out.x), -0.62).setY(0.72)
  }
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
      const m = mirror(), a = this.hover(s.from), hit = near(s.from, 0.75, 0.15), b = this.hover(s.to)
      this.prop(m, 0, 1300, (k) => {
        m.position.copy(near(s.from, 0.62, 0.15))
        m.lookAt(a.clone().setY(m.position.y).lerp(h.cam.position, 0.3))
        m.scale.setScalar(1.9 * pop(k, 0.2, 0.8))
        m.rotateX(-Math.max(0, Math.sin(part(k, 0.38, 0.6) * PI)) * 0.5)
      })
      if (ball) {
        ball.held = true
        ball.size = 2.4
        this.prop(new THREE.Group(), 0, 1700, (k) => {
          const fly = part(k, 0.32, 0.85)
          ball.look.copy(fly > 0 ? to : hit)
          ball.m.position.copy(fly > 0 ? this.along(hit, b, smooth(fly), 1.6) : this.along(a, hit, part(k, 0.2, 0.32) ** 2, 0))
        }, () => { ball.held = false; ball.goal.copy(b); ball.size = 1.15 })
      }
      sound(545, () => { sfx.fx('reflect'); h.burst(hit, '#d8f3ff', 16, 3, 0.09, 0.7); this.boom(hit, '#ffffff', 1.5) })
    } else if (s.id === 'power') {
      for (let i = 0; i < Math.min(5, s.n - 1); i++) sound(250 + i * 300, () => {
        sfx.fx('power')
        if (!ball) return
        ball.fire.visible = true
        ball.size += 0.45
        ball.fire.scale.setScalar(1 + i * 0.12)
        this.boom(ball.goal, i % 2 ? '#ffd23a' : '#ff5a3c', 1.5 + i * 0.25)
        this.wave(() => ball.goal, '#ff8a3d', 0.2, 1.1 + i * 0.2, 0)
        h.burst(ball.goal, '#ff8a3d', 9, 2.2, 0.07, 0.6)
      })
    } else if (s.id === 'soft') {
      const m = teddy(), end = this.hover(s.to).lerp(to, 0.18)
      this.prop(m, 0, 1750, (k) => {
        this.face(m)
        const land = part(k, 0.05, 0.27), squash = Math.sin(part(k, 0.27, 0.5) * PI) * 0.3
        m.position.copy(end).setY(end.y + (1 - land * land) * 2.2 - (s.n ? 0 : part(k, 0.55, 1) * 0.1))
        m.scale.set(1 + squash, 1 - squash, 1 + squash).multiplyScalar(1.15 * pop(k, 0.06, 0.88))
        m.rotateZ(Math.sin(k * 30) * 0.06)
      })
      sound(470, () => {
        sfx.fx('soft')
        for (const c of ['#ffffff', '#ffc9dd']) h.burst(end, c, 9, 1.5, 0.12, 0.8, 0.6, 0.4)
        if (!ball) return
        ball.size *= 0.6
        if (s.n < 2) ball.fire.visible = false
      })
      // 피해가 0이면 총알이 힘없이 떨어진다.
      if (!s.n) sound(1000, () => { if (ball) { ball.goal.y -= 2.2; ball.size = 0 } })
    } else if (s.id === 'shield') {
      const wall = near(s.to, 1.02, 0.12), back = wall.clone().addScaledVector(h.out(s.to), -1.2).setY(-0.6)
      if (ball) {
        ball.held = true
        const a = ball.m.position.clone()
        this.prop(new THREE.Group(), 100, 1100, (k) => {
          const off = part(k, 0.32, 1)
          ball.m.position.copy(off ? this.along(wall, back, off, 1.3) : a.clone().lerp(wall, part(k, 0, 0.32) ** 2))
          if (off) { ball.look.copy(ball.m.position).add(new THREE.Vector3(Math.sin(off * 14), Math.cos(off * 14), 0.2)); ball.size = 1.2 * (1 - off * off) }
        }, () => this.dropBullet())
      }
      sound(450, () => { sfx.fx('shield'); this.boom(wall, '#bfeaff', 1.1); this.wave(() => near(s.to, 0.6, 0.1), '#7fd0ff', 0.5, 1.7, 0, 500) })
    } else if (s.id === 'hit') {
      if (ball) {
        ball.held = true
        const a = ball.m.position.clone(), b = near(s.to, 0.4, 0.05)
        this.prop(new THREE.Group(), 0, 190, (k) => ball.m.position.copy(a).lerp(b, k * k), () => this.dropBullet())
      }
      sound(200, () => { sfx.fx('hit'); h.hurt(s.to); h.kick(0); this.boom(near(s.to, 0.75, 0.1), '#ffd23a', 1.6 + s.n * 0.35); this.boom(near(s.to, 0.8, 0.1), '#ff3b4e', 1 + s.n * 0.2, 60) })
    } else if (s.id === 'shard') {
      const a = near(s.from, 0.4, 0.3), b = near(s.to, 0.45, 0.1), m = shardOf()
      this.boom(a, '#ffb03a', 1.9, 120)
      this.prop(m, 200, 700, (k) => { m.position.copy(this.along(a, b, k, 1.5)); m.scale.setScalar(2.1); m.rotation.set(k * 15, k * 9, 0); h.burst(m.position, '#ffd98a', 1, 0.3, 0.06, 0.4) })
      for (let i = 0; i < 6; i++) {
        const p = shardOf(), dir = new THREE.Vector3(Math.sin(i * 1.05), 0, Math.cos(i * 1.05)).multiplyScalar(1.7), end = a.clone().add(dir).setY(-0.9)
        this.prop(p, 200, 800, (k) => { p.position.copy(this.along(a, end, k, 1.2)); p.scale.setScalar(1.1 * (1 - k * k) + 0.001); p.rotation.set(k * 12 + i, k * 8, i) })
      }
      sound(200, () => sfx.fx('shard'))
      sound(900, () => { h.hurt(s.to); this.boom(b, '#ff7a2a', 1.8) })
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
        flap(m, performance.now())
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

  // ---------- 카드를 쓰는 순간 ----------
  /** who가 카드를 썼다. aimed는 지명수배처럼 겨누는 사람. */
  card(id: CardId, who: number, aimed: number) {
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
        flap(m, performance.now())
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
