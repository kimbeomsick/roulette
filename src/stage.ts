// 3D 무대. View를 받아 자리, 돌림판, 총, 카메라를 움직인다. 규칙은 모른다.
import * as THREE from 'three'
import { Acts, CARD_OUT, IMPACT, STEAL, WIDE, liftDelay, temple } from './acts.ts'
import { CARDS, type CardId, type StepId } from './engine.ts'
import { MUZZLE, gunLine, loadGun } from './gun.ts'
import { Kit, outline, paint, sealed } from './kit.ts'
import { FILTERS, RES, Retro } from './retro.ts'
import type { View } from './room.ts'
import { sfx } from './sound.ts'
import { THEMES } from './themes.ts'
import { clock, later } from './clock.ts'
import { painFace } from './dots.ts'
import { surround } from './surface.ts'
import { FLOOR, LAMP_Y, LOOKS, buildWorld } from './world.ts'

const PI = Math.PI
/** 체력 교환: 하트가 떠오르는 시간, 날아가는 시간(ms). 합이 IMPACT.swap과 같다. */
const LIFT = 650, FLY = 1000
const SEAT_R = 3.95, SEAT_Y = -0.85, WHEEL_R = 2.25
const KIND = { bad: '#ff5a3c', good: '#4fd67a', odd: '#a884ff' }
/** 총성이 가신 뒤 하트가 하나씩 깨진다. */
const BREAK_AT = 700, BREAK_GAP = 380
/** 세로로 든 휴대폰처럼 좁은 화면. style.css의 세로 화면 조건과 같다. */
const narrow = () => innerWidth <= 760 && (innerHeight > 520 || innerWidth < 560)
/** 고른 카드를 크게 보여준 뒤 총에 효과가 붙는 때 */
const CARD_IN = 1250
/** 전등 밝기 */
const LAMP = 190
/** 여러 사람이 나오는 장면에서 가까이 비추기를 멈추는 때와 다시 시작하는 때(ms) */
const CUTS: Partial<Record<StepId, [number, number]>> = { reflect: [1200, 1850], shard: [420, 1150] }
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

/** 테이블 위 전등 하나가 방을 밝히고, 구석에는 희미한 색빛만 남는다. */
function lights(scene: THREE.Scene, theme: number, shadow: boolean) {
  const look = LOOKS[theme], lamp = new THREE.SpotLight(look.sun, LAMP, 0, 1.12, 0.75)
  lamp.position.set(0, LAMP_Y - 0.3, 0)
  if (shadow) {
    lamp.castShadow = true
    lamp.shadow.mapSize.set(2048, 2048)
    lamp.shadow.camera.near = 1
    lamp.shadow.camera.far = 20
    lamp.shadow.normalBias = 0.03
    lamp.shadow.radius = 5
  }
  const glows = look.glows.map(([color, x, y, z]) => { const p = new THREE.PointLight(color, 45, 13); p.position.set(x, y, z); return p })
  const all = [lamp, new THREE.HemisphereLight(look.fill, look.floor, 0.9), ...glows]
  scene.add(...all)
  scene.fog = new THREE.Fog(look.fog, 13, 34)
  return all
}
/** 초상화용 조명 */
function studioLights(scene: THREE.Scene, theme: number) {
  const key = new THREE.DirectionalLight(LOOKS[theme].sun, 2.4), rim = new THREE.DirectionalLight(LOOKS[theme].fill, 3)
  key.position.set(3, 6, 6)
  rim.position.set(-4, 4, -4)
  scene.add(key, rim, new THREE.HemisphereLight('#ffffff', LOOKS[theme].fill, 0.7))
}
/** 캐릭터에 비칠 주변 빛을 장면에 건다. */
function dress(r: THREE.WebGLRenderer, scene: THREE.Scene, theme: number, power: number) {
  const env = surround(r, LOOKS[theme].sun, LOOKS[theme].fill)
  scene.environment = env.texture
  scene.environmentIntensity = power
  return env
}
function makeChar(theme: number, char: number) {
  const k = new Kit(), c = THEMES[theme].chars[char]
  c.build(k, c.color)
  k.faces()
  return k.group
}

/** 위에서 아래로 물드는 하늘 */
function skyOf(theme: number) {
  const c = document.createElement('canvas')
  c.width = 4
  c.height = 256
  const g = c.getContext('2d')!, fill = g.createLinearGradient(0, 0, 0, 256)
  fill.addColorStop(0, LOOKS[theme].sky[0])
  fill.addColorStop(1, LOOKS[theme].sky[1])
  g.fillStyle = fill
  g.fillRect(0, 0, 4, 256)
  const sky = new THREE.CanvasTexture(c)
  sky.colorSpace = THREE.SRGBColorSpace
  return sky
}

// ---------- 맵 사진 ----------
let maps: string[] | null = null
/** 맵 고르기에 쓰는 사진. 실제 맵을 한 번 찍어 두고 계속 쓴다. */
export function mapShots() {
  if (maps) return maps
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }), cam = new THREE.PerspectiveCamera(42, 1.5, 0.1, 120)
  r.setSize(480, 320, false)
  cam.position.set(0, 4.4, 10.5)
  cam.lookAt(0, 0.9, -2)
  maps = THEMES.map((_, theme) => {
    const scene = new THREE.Scene(), sky = skyOf(theme)
    scene.background = sky
    scene.add(buildWorld(theme))
    lights(scene, theme, false)
    r.render(scene, cam)
    sky.dispose()
    return r.domElement.toDataURL('image/jpeg', 0.86)
  })
  r.dispose()
  r.forceContextLoss()
  return maps
}

// ---------- 초상화 ----------
const shots = new Map<string, HTMLCanvasElement>()
let studio: { r: THREE.WebGLRenderer; cam: THREE.PerspectiveCamera } | null = null
function shoot(theme: number, char: number) {
  const key = `${theme}-${char}`
  let out = shots.get(key)
  if (out) return out
  if (!studio) {
    const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
    r.setSize(256, 256, false)
    const cam = new THREE.PerspectiveCamera(26, 1, 0.1, 30)
    cam.position.set(1.1, 1.9, 6)
    cam.lookAt(0, 1.22, 0)
    studio = { r, cam }
  }
  const scene = new THREE.Scene(), env = dress(studio.r, scene, theme, 0.8)
  studioLights(scene, theme)
  scene.add(makeChar(theme, char))
  studio.r.render(scene, studio.cam)
  env.dispose()
  out = document.createElement('canvas')
  out.width = out.height = 256
  out.getContext('2d')!.drawImage(studio.r.domElement, 0, 0)
  shots.set(key, out)
  return out
}
const urls = new Map<string, string>()
/** 대기실과 첫 화면에 쓰는 캐릭터 사진 */
export function portrait(theme: number, char: number) {
  const key = `${theme}-${char}`
  if (!urls.has(key)) urls.set(key, shoot(theme, char).toDataURL())
  return `<img class="face" src="${urls.get(key)}" alt="" draggable="false">`
}
const stickers = new Map<string, THREE.Material>()
function sticker(theme: number, char: number) {
  const key = `${theme}-${char}`
  if (!stickers.has(key)) {
    const map = new THREE.CanvasTexture(shoot(theme, char))
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 8
    stickers.set(key, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }))
  }
  return stickers.get(key)!
}

/** 총 위에 떠 있는 효과 표. 같은 효과가 겹치면 ×2처럼 적는다. */
function badge(id: CardId, n: number) {
  const c = document.createElement('canvas'), g = c.getContext('2d')!
  c.width = c.height = 256
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.lineWidth = 10
  g.strokeStyle = '#14101c'
  g.fillStyle = KIND[CARDS[id].kind]
  g.beginPath()
  g.arc(128, 98, 84, 0, PI * 2)
  g.fill()
  g.stroke()
  g.fillStyle = '#fff3d8'
  g.beginPath()
  g.arc(128, 98, 64, 0, PI * 2)
  g.fill()
  g.fillStyle = '#14101c'
  g.font = '76px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'
  g.fillText(CARDS[id].icon, 128, 104)
  g.font = '900 44px "Apple SD Gothic Neo","Malgun Gothic",sans-serif'
  g.beginPath()
  g.roundRect(8, 178, 240, 66, 20)
  g.fill()
  g.fillStyle = '#ffffff'
  g.fillText(CARDS[id].name + (n > 1 ? ` ×${n}` : ''), 128, 213, 224)
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true }))
  s.renderOrder = 10
  return s
}

/** 돌림판 칸을 가리키는 화살표. 빨강, 흰 테, 검은 테를 겹쳐 어떤 칸 색 위에서도 보인다. */
function makePin() {
  const flat = (grow: number, color: string, y: number) => {
    const s = new THREE.Shape(), w = 0.62 + grow * 1.5, n = 0.25 + grow
    s.moveTo(0, -0.75 - grow * 1.7)
    for (const [x, z] of [[w, 0.1 + grow], [n, 0.1 + grow], [n, 0.62 + grow], [-n, 0.62 + grow], [-n, 0.1 + grow], [-w, 0.1 + grow]]) s.lineTo(x, z)
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: false }), paint(color, true))
    m.rotation.x = -PI / 2
    m.position.y = y
    return m
  }
  const pin = new THREE.Group(), base = flat(0.09, '#ffffff', 0)
  base.castShadow = true
  base.add(new THREE.Mesh(sealed(base.geometry), outline('#14101c', 0.075)))
  pin.add(base, flat(0, '#ff2f3f', 0.06))
  // 맞은편 사람과 하트를 가리지 않게 돌림판과 하트 사이 테두리에 낮게 놓는다.
  pin.position.set(0, 0.34, -WHEEL_R - 0.1)
  return pin
}

/** 걸린 칸을 두르는 금색 테두리와 솟아오른 옆면. 화면에서 고른 버튼과 같은 색이다. */
function sliceFrame(from: number, size: number) {
  // 칸 모양을 사방으로 t만큼 줄인 부채꼴. t가 음수면 커진다.
  const fan = (t: number) => {
    const r = WHEEL_R - t, cut = Math.asin(t / r), tip = t / Math.sin(size / 2), n = Math.ceil(size * 24)
    const at = (d: number, a: number) => new THREE.Vector2(Math.sin(a) * d, Math.cos(a) * d)
    // 한 사람만 남은 돌림판은 칸이 원 하나다.
    if (size > PI * 1.99) return Array.from({ length: 96 }, (_, i) => at(r, (i / 96) * PI * 2))
    return [at(tip, from + size / 2), ...Array.from({ length: n + 1 }, (_, i) => at(r, from + cut + ((size - cut * 2) * i) / n))]
  }
  const slab = (shape: THREE.Shape, top: number, depth: number, color: string) => {
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }), paint(color, true))
    m.name = 'slice'
    m.rotation.x = PI / 2
    m.position.y = top
    return m
  }
  const gold = new THREE.Shape(fan(0))
  gold.holes.push(new THREE.Path(fan(0.1)))
  const g = new THREE.Group()
  g.add(slab(new THREE.Shape(fan(-0.045)), 0.16, 0.3, '#14101c'), slab(gold, 0.2, 0.05, '#ffd23a'))
  g.visible = false
  return g
}

// ---------- 무대 ----------
interface Heart { box: THREE.Group; red: THREE.Object3D; breakAt: number; bornAt: number }
interface Actor {
  id: number; seat: THREE.Group; model: THREE.Group; angle: number; hp: number; hurtAt: number; outAt: number
  bubble: THREE.Mesh; shield: boolean; shieldAt: number; hearts: Heart[]; sweat: THREE.Object3D[]; face: string; winceTill: number
  /** 맞고 나서 다음 돌림판까지 짓는 아픈 표정과 시작하는 때. 없으면 빈 글자 */
  pain: string; painAt: number
  /** 티배깅을 시작한 때 */
  bagAt: number
}
/** 상대에게 날아가는 하트 */
interface Flyer { m: THREE.Group; from: Heart; to: Heart; t0: number }
interface Badge { id: CardId; n: number; s: THREE.Sprite; bornAt: number }
interface Puff { m: THREE.Object3D; spin?: number; v: THREE.Vector3; life: number; max: number; grow: number; fall: number }

export class Stage {
  private r = new THREE.WebGLRenderer({ antialias: true })
  private retro = new Retro(this.r)
  private scene = new THREE.Scene()
  private cam = new THREE.PerspectiveCamera(38, 1, 0.1, 120)
  private gun = new THREE.Group()
  private pos = new THREE.Vector3(0, 5, 9)
  private look = new THREE.Vector3()
  private set: THREE.Object3D[] = []
  private theme = -1
  private env: THREE.WebGLRenderTarget | null = null
  private lamp: THREE.SpotLight | undefined
  private dust: THREE.Object3D | undefined
  private cast: Actor[] = []
  private castKey = ''
  private wheel = new THREE.Group()
  private wheelKey = ''
  private since = 0
  private turning = { t0: 0, ms: 1, turns: 0 }
  private acts = new Acts({
    scene: this.scene, cam: this.cam, gun: this.gun,
    head: (i) => this.headOf(this.cast[i]),
    alive: () => this.cast.flatMap((a, i) => (a.hp > 0 ? [i] : [])),
    out: (i) => new THREE.Vector3(Math.sin(this.cast[i].angle), 0, Math.cos(this.cast[i].angle)),
    burst: (...a) => this.burst(...a),
    hurt: (i) => this.hurt(i),
    kick: (n) => { this.kick = n },
    shake: (n) => { if (!calm) this.shake = Math.max(this.shake, n) },
    twirl: (turns, ms) => { this.turning = { t0: clock(), ms, turns }; this.drumTo += turns * PI * 2 },
  })
  private flyers: Flyer[] = []
  private slices: { from: number; size: number; lift: number; frame: THREE.Object3D; parts: THREE.Object3D[] }[] = []
  private spin: { from: number; end: number; t0: number; dur: number } | null = null
  private notch = 0
  private kick = 0
  private pin = makePin()
  private nudge = 0
  private flash = new THREE.PointLight('#ffb23a', 0, 14)
  private puffs: Puff[] = []
  private view: View | null = null
  private last = clock()
  private shake = 0
  /** 총을 머리로 들어 올리기 시작하는 때 */
  private liftAt = 0
  /** 총이 머리를 겨눈 정도. 0~1로 서서히 바뀌며 카메라, 전등, 떨림을 움직인다. */
  private dread = 0
  private pulse = 0
  private aimGun = new THREE.Vector3()
  private badges: Badge[] = []
  private slide: THREE.Object3D | undefined
  /** 리볼버에만 있다. 한 발마다 탄창이 한 칸 돌고, 겨누는 동안 공이치기가 젖혀진다. */
  private drum: THREE.Object3D | undefined
  private hammer: THREE.Object3D | undefined
  private drumTo = 0
  private gunKind = -1

  constructor() {
    this.r.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.r.shadowMap.enabled = true
    this.r.toneMapping = THREE.NeutralToneMapping
    this.r.domElement.id = 'stage'
    document.body.prepend(this.r.domElement)
    this.scene.add(this.wheel, this.gun, this.pin, this.flash)
    const fit = () => {
      this.r.setSize(innerWidth, innerHeight)
      this.retro.resize()
      this.cam.aspect = innerWidth / innerHeight
      this.cam.updateProjectionMatrix()
    }
    addEventListener('resize', fit)
    fit()
    this.r.setAnimationLoop(() => this.frame())
  }

  /** 해상도와 화면 필터. 글자와 카드는 그대로 두고 3D 화면에만 씌운다. */
  setLook(res: number, filter: number) {
    this.retro.res = RES[res] ? res : 0
    this.retro.filter = FILTERS[filter] ? filter : 0
    this.retro.resize()
  }

  /** 그 사람이 앉았다 일어났다 하며 놀린다. */
  teabag(id: number) { const a = this.cast.find((c) => c.id === id); if (a) a.bagAt = clock() }
  /** 심장이 뛸 때마다 화면이 살짝 조인다. */
  thump(n: number) { if (!calm) this.pulse = n }
  /** 지금 총이 머리를 겨누고 있는지. 카드 연출이 끝난 뒤에 든다. */
  private aiming(now: number) {
    const v = this.view
    return !!v && (v.phase === 'pull' || (v.phase === 'result' && !this.recoiled()) || (v.phase === 'aim' && now >= this.liftAt))
  }
  /** 걸린 효과가 있는 총알이 나가서, 총이 물러나 총알 자리를 비켜 준 상태인지 */
  private recoiled() {
    const s = this.view?.shot
    return !!s?.hit && !(s.steps.length === 1 && s.steps[0].id === 'hit')
  }
  /** 관자놀이를 겨누는 총의 자리와 방향. back만큼 뒤로 물러난다. 보호막이 있으면 그 겉면에 댄다. */
  private poseAt(a: Actor, back: number) {
    const d = temple(new THREE.Vector3(Math.sin(a.angle), 0, Math.cos(a.angle)))
    this.gun.rotation.set(0, Math.atan2(-d.x, -d.z), 0, 'YXZ')
    return this.aimGun.copy(this.headOf(a)).addScaledVector(d, 0.8 + (a.shield ? 1.02 : 0.6) + back).setY(0.55)
  }

  /** 첫 화면. 사람 없이 빈 의자와 테이블만 보인다. */
  idle() {
    this.view = null
    this.setTheme(0)
    this.setGun(0)
    this.seatAll(0, Array.from({ length: 8 }, (_, i) => ({ id: -100 - i, char: -1, hp: 1 })), 0, 0)
    this.setWheel(Array(8).fill(1))
    this.setBadges([])
  }

  update(v: View, me: number) {
    const before = this.view
    this.view = v
    const step = v.phase === 'fx' ? v.shot!.steps[v.step] : null
    if (step?.id !== 'swap') this.landAll()
    if (before?.phase !== v.phase || before.step !== v.step) {
      this.since = clock()
      this.acts.clear()
      if (!step) this.acts.dropBullet()
    }
    this.setTheme(v.theme)
    this.setGun(v.gun)
    const people = v.phase === 'lobby' ? v.seats.map((s) => ({ ...s, hp: v.hp })) : v.players
    this.seatAll(v.theme, people, Math.max(0, people.findIndex((p) => p.id === me)), v.hp)
    this.setWheel(v.wheel && v.phase !== 'lobby' ? v.wheel.weights : people.map(() => 1))
    // 순서대로일 때 돌림판은 돌지 않고, 칸마다 그 사람 앞에 놓인다.
    if (v.mode === 'order' && v.phase !== 'lobby') this.wheel.rotation.y = (-(Math.max(0, people.findIndex((p) => p.id === me)) + 0.5) / people.length) * PI * 2
    if (v.phase === 'spin' && v.wheel) {
      const { weights: w, winner, stop } = v.wheel
      const sum = w.reduce((a, b) => a + b, 0)
      const at = (w.slice(0, winner).reduce((a, b) => a + b, 0) + w[winner] * stop) / sum
      this.spin = { from: 0, end: PI - at * PI * 2 + PI * 12, t0: clock(), dur: calm ? 1 : v.ms - 500 }
    } else if (this.spin) {
      // 건너뛰면 멈출 자리로 바로 간다.
      this.wheel.rotation.y = this.spin.end
      this.spin = null
    }
    if (v.phase === 'aim' && before?.phase !== 'aim') {
      this.liftAt = clock() + liftDelay(v.played)
    }
    if (v.phase === 'aim' && v.played && before?.phase !== 'aim') {
      const color = KIND[CARDS[v.played].kind]
      later(() => this.view === v && this.burst(this.gun.position, color, 20, 2, 0.09, 1), CARD_IN + 850)
    }
    this.setBadges(v.phase === 'lobby' ? [] : v.effects)
    if (v.phase === 'result') this.fire(v)
    if (step && (before?.phase !== 'fx' || before.step !== v.step)) step.id === 'swap' ? this.trade(v) : this.acts.step(step)
    if (v.phase === 'draw' && (v.draw === 'heads' || v.draw === 'tails') && before?.phase !== 'draw') this.acts.flip(v.cur, v.draw === 'heads')
    if ((v.phase === 'aim' || v.phase === 'pass') && v.played && before?.phase !== v.phase) {
      const lost = (k: 'shield' | 'vampire') => v.players.findIndex((p, i) => i !== v.cur && !p[k] && before?.players[i]?.[k]), fangs = lost('shield') < 0
      this.acts.card(v.played, v.cur, v.played === 'thief' ? lost(fangs ? 'vampire' : 'shield') : v.players.findIndex((p) => p.magnet === 3), fangs)
    }
    if (v.phase === 'over') {
      const a = this.cast[v.players.findIndex((p) => p.hp > 0)]
      if (a) for (const c of ['#ffd23a', '#ff5a8a', '#5ee0d0', '#ffffff']) this.burst(this.headOf(a).add(new THREE.Vector3(0, 0.8, 0)), c, 22, 3.6, 0.075, 3)
    }
  }

  private setTheme(theme: number) {
    if (theme === this.theme) return
    this.theme = theme
    this.scene.remove(...this.set)
    this.set.forEach((o) => o instanceof THREE.Light && o.dispose())
    const world = buildWorld(theme)
    this.scene.add(world)
    this.set = [world, ...lights(this.scene, theme, true)]
    this.lamp = this.set[1] as THREE.SpotLight
    this.dust = world.getObjectByName('dust')
    this.env?.dispose()
    this.env = dress(this.r, this.scene, theme, 1.15)
    ;(this.scene.background as THREE.Texture | null)?.dispose()
    this.scene.background = skyOf(theme)
  }
  private setGun(kind: number) {
    if (kind === this.gunKind) return
    this.gunKind = kind
    this.gun.clear()
    this.gun.scale.setScalar(0.8)
    loadGun(kind).then((g) => {
      if (kind !== this.gunKind) return
      this.gun.add(g)
      this.slide = g.getObjectByName('Slide_Mesh')
      this.drum = g.getObjectByName('Drum')
      this.hammer = g.getObjectByName('Hammer')
    }, (e) => console.error('총 모델을 못 불러왔다', e))
  }

  private setBadges(fx: CardId[]) {
    const now = clock(), old = this.badges
    this.badges = [...new Set(fx)].map((id) => {
      const n = fx.filter((x) => x === id).length, same = old.find((b) => b.id === id && b.n === n)
      if (same) return same
      const s = badge(id, n)
      this.scene.add(s)
      return { id, n, s, bornAt: now + (this.view?.phase === 'aim' ? CARD_IN + 850 : 0) }
    })
    for (const b of old) if (!this.badges.includes(b)) {
      if (!fx.includes(b.id)) this.burst(b.s.position, KIND[CARDS[b.id].kind], 8, 2, 0.07, 0.7)
      this.scene.remove(b.s)
      b.s.material.map?.dispose()
      b.s.material.dispose()
    }
  }

  private seatAll(theme: number, people: { id: number; char: number; hp: number; shield?: boolean }[], me: number, full: number) {
    const key = theme + '|' + me + '|' + people.map((p) => p.char).join() + '|' + full
    if (key !== this.castKey) {
      this.castKey = key
      this.wheelKey = ''
      this.cast.forEach((a) => this.scene.remove(a.seat))
      this.cast = people.map((p, i) => {
        const angle = ((i - me) / people.length) * PI * 2, seat = new THREE.Group(), stool = new Kit()
        stool.grain = LOOKS[theme].grain
        stool.wobble = false
        stool.tube(LOOKS[theme].rim, [0, -0.12, 0], 0.55, 0.5, 0.2, undefined, 20)
        stool.tube(LOOKS[theme].plank, [0, (FLOOR - SEAT_Y) / 2 - 0.1, 0], 0.13, 0.3, SEAT_Y - FLOOR - 0.15)
        const model = p.char < 0 ? new THREE.Group() : makeChar(theme, p.char)
        const hearts = Array.from({ length: full }, (_, h): Heart => {
          const k = new Kit(), red = k.heart('#ff3b4e', [0, 0, 0], 0.17)
          k.plain(() => k.heart('#4a3f52', [0, 0, -0.01], 0.13))
          k.group.position.set((h - (full - 1) / 2) * (full > 3 ? -0.4 : -0.44), 1.08, 1)
          return { box: k.group, red, breakAt: 0, bornAt: 0 }
        })
        const sweat = Array.from({ length: 5 }, () => {
          const k = new Kit()
          k.ball('#7fd8ff', [0, 0, 0], 0.075)
          k.tube('#7fd8ff', [0, 0.09, 0], 0, 0.062, 0.13)
          k.group.visible = false
          return k.group
        })
        const bubble = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.MeshBasicMaterial({ color: '#7fd0ff', transparent: true, opacity: 0.2, depthWrite: false }))
        bubble.add(new THREE.Mesh(bubble.geometry, new THREE.MeshBasicMaterial({ color: '#d8f3ff', transparent: true, opacity: 0.32, side: THREE.BackSide, depthWrite: false })))
        bubble.children[0].scale.setScalar(1.035)
        bubble.position.set(0, 1.15, 0)
        bubble.scale.setScalar(0.001)
        seat.add(bubble, stool.group, model, ...hearts.map((h) => h.box))
        model.add(...sweat)
        seat.position.set(Math.sin(angle) * SEAT_R, SEAT_Y, Math.cos(angle) * SEAT_R)
        seat.rotation.y = angle + PI
        this.scene.add(seat)
        return { id: p.id, seat, model, angle, hp: full, hurtAt: 0, outAt: 0, bubble, shield: false, shieldAt: 0, hearts, sweat, face: 'open', winceTill: 0, pain: '', painAt: 0, bagAt: -1e9 }
      })
    }
    const v = this.view, step = v?.phase === 'fx' ? v.shot!.steps[v.step] : null
    const at = clock() + (step ? IMPACT[step.id] ?? 0 : v?.phase === 'aim' ? IMPACT.beer! : BREAK_AT)
    const stolen = v?.phase === 'aim' && v.played === 'thief', loseAt = stolen ? clock() + STEAL.grab : at
    people.forEach((p, i) => {
      const a = this.cast[i]
      a.id = p.id
      // 보호막은 카드가 사라진 뒤에 생기고, 막을 때는 총알이 닿는 순간에 터진다.
      if (a.shield && !p.shield) later(() => this.burst(this.headOf(a), '#bfeaff', 22, 3.2, 0.08, 0.9), loseAt - clock())
      if (a.shield !== !!p.shield) a.shieldAt = p.shield ? clock() + (stolen ? STEAL.back : v?.phase === 'aim' ? CARD_OUT : 0) : loseAt
      // 카드 연출이 끝나기 전에 방아쇠를 당겨도 보호막은 총보다 먼저 둘러져 있어야 한다.
      if (p.shield && v?.phase === 'pull') a.shieldAt = Math.min(a.shieldAt, clock())
      a.shield = !!p.shield
      if (p.hp <= 0 && a.hp > 0) a.outAt = at
      if (p.hp > 0) a.outAt = 0
      if (v?.phase === 'spin' || v?.phase === 'lobby' || v?.phase === 'over') a.pain = ''
      else if (p.hp < a.hp && p.hp > 0 && step?.id !== 'swap') { a.pain = painFace(p.hp); a.painAt = at }
      // 맞바꾸는 하트는 날아가서 바뀌므로 여기서 깨뜨리지 않는다.
      if (step?.id !== 'swap') a.hearts.forEach((h, n) => {
        if (n >= p.hp && n < a.hp) h.breakAt = at + (a.hp - 1 - n) * BREAK_GAP
        if (n < p.hp) {
          if (!h.red.visible) h.bornAt = v?.phase === 'aim' || v?.phase === 'fx' ? at : clock()
          h.red.visible = true
          h.breakAt = 0
        }
      })
      a.hp = p.hp
    })
  }

  private setWheel(w: number[]) {
    const key = w.join()
    if (key === this.wheelKey) return
    this.wheelKey = key
    this.wheel.traverse((o) => { if (o.name === 'slice') (o as THREE.Mesh).geometry.dispose() })
    this.wheel.clear()
    this.slices = []
    this.wheel.rotation.y = 0
    const sum = w.reduce((a, b) => a + b, 0), chars = this.castKey.split('|')[2].split(',').map(Number)
    let from = 0
    w.forEach((x, i) => {
      if (!x) return
      const size = (x / sum) * PI * 2
      const slice = new THREE.Mesh(new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, 0.16, Math.ceil(size * 24), 1, false, from, size), paint(THEMES[this.theme].chars[chars[i] < 0 ? i : chars[i]].color))
      slice.name = 'slice'
      slice.position.y = 0.09
      slice.receiveShadow = true
      const arm = new THREE.Group(), edge = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.19, WHEEL_R), paint('#14101c'))
      edge.name = 'slice'
      edge.position.set(0, 0.09, WHEEL_R / 2)
      arm.rotation.y = from
      arm.add(edge)
      this.wheel.add(slice, arm)
      const frame = sliceFrame(from, size), parts: THREE.Object3D[] = [slice, frame]
      frame.userData.y = 0
      this.wheel.add(frame)
      slice.userData.y = slice.position.y
      this.slices.push({ from, size, lift: 0, frame, parts })
      const at = from
      from += size
      if (chars[i] < 0) return
      const face = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), sticker(this.theme, chars[i]))
      face.name = 'slice'
      const s = Math.min(1.25, 0.5 + size * 0.6)
      face.scale.set(s, s, 1)
      face.rotation.set(-PI / 2, 0, PI)
      face.position.set(0, 0.19, 1.5)
      const mid = new THREE.Group()
      mid.rotation.y = at + size / 2
      mid.add(face)
      this.wheel.add(mid)
      mid.userData.y = 0
      parts.push(mid)
    })
    const k = new Kit()
    k.ring('#14101c', [0, 0.1, 0], WHEEL_R, 0.07, [PI / 2, 0, 0])
    k.tube('#ffd23a', [0, 0.2, 0], 0.42, 0.5, 0.3)
    this.wheel.add(k.group)
  }

  private headOf(a: Actor) { return new THREE.Vector3(Math.sin(a.angle) * SEAT_R, SEAT_Y + 1.42, Math.cos(a.angle) * SEAT_R) }

  /** 하트 하나가 두 쪽으로 갈라져 테이블 위로 떨어진다. */
  private breakHeart(h: Heart) {
    h.breakAt = 0
    h.red.visible = false
    const at = h.box.getWorldPosition(new THREE.Vector3()), turn = h.box.getWorldQuaternion(new THREE.Quaternion())
    for (const part of [-1, 1]) {
      const k = new Kit()
      k.heart('#ff3b4e', [0, 0, 0], 0.17, part)
      k.group.position.copy(at)
      k.group.quaternion.copy(turn)
      this.scene.add(k.group)
      const v = new THREE.Vector3(part * 0.75, 2.1, 0.5).applyQuaternion(turn)
      this.puffs.push({ m: k.group, spin: part * -3.5, v, life: 1.3, max: 1.3, grow: 0, fall: 5 })
    }
    this.burst(at, '#ff3b4e', 9, 2.2, 0.055, 0.8)
    this.burst(at, '#ffffff', 4, 1.6, 0.045, 0.5)
    sfx.crack()
  }

  /** 두 사람의 하트가 떠올라 서로 자리를 바꾼다. */
  private trade(v: View) {
    const { from: a, to: b } = v.shot!.steps[v.step], now = clock()
    this.cast.forEach((c) => c.seat.updateMatrixWorld(true))
    for (const [from, to] of [[a, b], [b, a]]) {
      const mine = this.cast[from].hearts, theirs = this.cast[to].hearts
      // 체력은 이미 바뀌었으므로 상대의 지금 체력이 내가 보내는 하트 수다.
      mine.forEach((h, n) => {
        h.red.visible = false
        h.breakAt = 0
        if (n >= v.players[to].hp) return
        const k = new Kit()
        k.heart('#ff3b4e', [0, 0, 0], 0.17)
        this.scene.add(k.group)
        this.flyers.push({ m: k.group, from: h, to: theirs[n], t0: now + n * 110 })
      })
    }
  }
  private land(f: Flyer) {
    this.scene.remove(f.m)
    f.to.red.visible = true
    f.to.bornAt = clock() - 200
  }
  private landAll() {
    this.flyers.forEach((f) => this.land(f))
    this.flyers = []
  }
  private fly(now: number) {
    const start = new THREE.Vector3(), end = new THREE.Vector3(), turn = new THREE.Quaternion(), goal = new THREE.Quaternion()
    this.flyers = this.flyers.filter((f) => {
      const up = Math.min(1, Math.max(0, (now - f.t0) / LIFT)), k = Math.min(1, Math.max(0, (now - f.t0 - LIFT) / FLY)), s = k * k * (3 - 2 * k)
      f.from.box.getWorldPosition(start)
      f.to.box.getWorldPosition(end)
      f.from.box.getWorldQuaternion(turn)
      f.to.box.getWorldQuaternion(goal)
      // 서로 반대편으로 휘어 날아가서 가운데서 겹치지 않는다.
      const side = end.clone().sub(start).setY(0).normalize().cross(new THREE.Vector3(0, 1, 0)), rise = (1 - (1 - up) ** 3) * 0.55, arc = calm ? 0 : Math.sin(s * PI)
      f.m.position.lerpVectors(start, end, s).addScaledVector(side, arc * 0.9)
      f.m.position.y += rise * (1 - s) + arc * 1.1
      f.m.quaternion.copy(turn).slerp(this.cam.quaternion, Math.min(1, up * 1.2) * Math.min(1, (1 - s) * 3)).normalize()
      if (s > 0.67) f.m.quaternion.copy(this.cam.quaternion).slerp(goal, (s - 0.67) / 0.33)
      f.m.scale.setScalar(1 + up * 0.7 * (1 - s) + arc * 0.5)
      if (k < 1) return true
      this.land(f)
      this.burst(end, '#b58cff', 7, 1.8, 0.055, 0.6)
      sfx.pop()
      return false
    })
  }

  /** 총구나 총알이 아직 노리고 있는 사람인지. 총알이 닿거나 튕겨 나가면 풀린다. */
  private doomed(i: number, now: number) {
    const v = this.view, gone = now - this.since
    if (!v) return false
    if (v.phase === 'aim' || v.phase === 'pull') return i === v.mark && this.aiming(now)
    if (v.phase === 'result') return i === v.mark && this.recoiled()
    if (v.phase !== 'fx') return false
    const s = v.shot!.steps[v.step]
    if (s.id === 'reflect') return gone < 1200 ? i === s.from : gone > 1600 && i === s.to
    if (s.id === 'soft' && !s.n) return i === s.to && gone < 850
    if (s.id === 'insure') return i === s.to && v.shot!.hit && gone < IMPACT.insure!
    if (s.id === 'dice') return i === s.to && (s.n > 0 || gone < 1500)
    if (s.id === 'power' || s.id === 'soft') return i === s.to
    if (s.id === 'shard' || s.id === 'buddy') return i === s.to && gone > 600 && gone < IMPACT[s.id]!
    return (s.id === 'hit' || s.id === 'shield' || s.id === 'miss') && i === s.to && gone < IMPACT[s.id]!
  }

  private setFace(a: Actor, face: string) {
    if (a.face === face) return
    a.face = face
    a.model.traverse((o) => { if (o.userData.face) o.visible = o.userData.face === face })
  }

  private fire(v: View) {
    const shot = v.shot!, now = clock()
    this.kick = 1
    this.drumTo += PI / 3
    // 소리와 불꽃이 관자놀이에서 나도록 자리를 딱 맞춘다.
    this.gun.position.copy(this.poseAt(this.cast[v.mark], 0))
    this.gun.updateMatrixWorld(true)
    const nose = this.gun.localToWorld(MUZZLE.clone())
    this.cast[v.mark].winceTill = now + 450
    if (!shot.hit) return this.burst(nose, '#dfe6f2', 5, 0.5, 0.07, 0.8, 1.5, -0.4)
    this.flash.position.copy(nose)
    this.flash.intensity = 90
    if (!calm) this.shake = 1
    this.burst(nose, '#fff3a8', 10, 3.4, 0.13, 0.35)
    this.burst(nose, '#ff8a3d', 16, 2.6, 0.12, 0.5)
    this.burst(nose, '#f2eee6', 9, 0.9, 0.12, 0.75, 1.6, -0.5)
    // 걸린 효과가 있으면 총알이 얼굴 앞에 멈추고, 효과를 하나씩 보여준 다음에 맞는다.
    if (shot.steps.length === 1 && shot.steps[0].id === 'hit') this.hurt(v.mark)
    else this.acts.shoot(v.mark, nose)
  }
  private hurt(i: number) {
    const a = this.cast[i], now = clock()
    a.hurtAt = now
    a.winceTill = now + 1500
    if (!calm) this.shake = Math.max(this.shake, 0.6)
    for (const c of ['#ffd23a', '#ffffff']) this.burst(this.headOf(a), c, 10, 3, 0.09, 0.8)
  }

  private burst(from: THREE.Vector3, color: string, n: number, speed: number, size: number, life: number, grow = 0, fall = 4) {
    for (let i = 0; i < n; i++) {
      const k = new Kit()
      let m!: THREE.Mesh
      k.lit(() => { m = k.ball(color, [0, 0, 0], size) })
      m.position.copy(from)
      this.scene.add(m)
      const v = new THREE.Vector3().randomDirection().multiplyScalar(speed * (0.4 + Math.random() * 0.6))
      this.puffs.push({ m, v, life: life * (0.6 + Math.random() * 0.4), max: life, grow, fall })
    }
  }

  /** 지금 장면에 맞는 카메라 자리와 보는 곳 */
  private shotFor(now: number): [THREE.Vector3, THREE.Vector3, number] {
    const v = this.view, tall = Math.max(1, 1.45 / this.cam.aspect)
    const wide = (y: number, z: number, look: THREE.Vector3): [THREE.Vector3, THREE.Vector3, number] =>
      [new THREE.Vector3(0, y, z).sub(look).multiplyScalar(1.3 * tall ** 0.72).add(look), look, 0.13]
    if (!v) {
      // 첫 화면은 메뉴를 뺀 나머지 자리에 맞춘다.
      const a = calm ? 0 : Math.sin(now * 0.00015) * 0.5, far = !narrow() ? Math.max(1, 1.15 / (this.cam.aspect * 0.6)) : 1.75
      return [new THREE.Vector3(Math.sin(a) * 9.6, 6.2, Math.cos(a) * 9.6).multiplyScalar(far), new THREE.Vector3(0, 0.2, 0), !narrow() ? 0 : 0.24]
    }
    if (v.phase === 'lobby') {
      const a = calm ? 0.4 : now * 0.00012
      return [new THREE.Vector3(Math.sin(a) * 10.5, 4.6, Math.cos(a) * 10.5).multiplyScalar(Math.min(1.5, tall)), new THREE.Vector3(0, 0.3, 0), 0]
    }
    if (v.phase === 'spin') return wide(8.8, 6.6, new THREE.Vector3(0, 0, -0.35))
    // 여러 사람이 나오는 장면은 넓게, 나머지는 주인공만 가까이 비춘다.
    const step = v.phase === 'fx' ? v.shot!.steps[v.step] : null
    // 반사탄과 파편탄은 터지는 사람 → 날아가는 모습 → 맞는 사람 순서로 따라간다.
    const cuts = step && !calm ? CUTS[step.id] : undefined, gone = now - this.since
    const focus = !step ? v.mark : !cuts ? step.to : gone < cuts[0] ? step.from : gone > cuts[1] ? step.to : -1
    if (focus < 0 || (step && !cuts && WIDE.includes(step.id)) || this.gunAway()) return wide(7, 7.8, new THREE.Vector3(0, 0.2, -0.2))
    const a = this.cast[v.phase === 'over' ? v.players.findIndex((p) => p.hp > 0) : focus]
    if (!a) return wide(6, 8, new THREE.Vector3())
    const head = this.headOf(a), out = new THREE.Vector3(Math.sin(a.angle), 0, Math.cos(a.angle)), side = new THREE.Vector3(out.z, 0, -out.x)
    // 총이 머리에 닿으면 천천히 얼굴로 다가간다.
    const close = this.aiming(now) && !step ? 1 : 0, near = close || (step && this.doomed(focus, now)) ? 3.7 : v.phase === 'aim' || v.phase === 'result' || step ? 4.7 : 5.2
    const lift = v.phase === 'choose' || v.phase === 'over' ? 0.2 : 0.13
    const pos = head.clone().addScaledVector(out, -near * tall ** 0.62).addScaledVector(side, close ? 0.55 : 1.1)
    pos.y = (close ? 2.05 : 1.95) + (tall - 1) * 0.6
    return [pos, head.addScaledVector(side, -0.6).addScaledVector(out, -0.5).setY(0.62), lift]
  }

  /** 카드를 보여준 뒤 넘기거나 남을 겨누는 카드라서 넓게 비추는 중인지 */
  private gunAway() {
    const v = this.view
    return !!v && (v.phase === 'pass' || (v.phase === 'aim' && ['wanted', 'toast', 'thief'].includes(v.played ?? '') && clock() < this.since + CARD_OUT + 1500)) && clock() > this.since + CARD_OUT - 150
  }

  private frame() {
    const now = clock(), dt = Math.min(0.05, (now - this.last) / 1000), t = now / 1000, v = this.view
    this.last = now
    const ease = 1 - Math.exp(-dt * (calm ? 60 : 4.5)), aiming = this.aiming(now)
    this.dread += ((aiming && v!.phase !== 'result' ? 1 : 0) - this.dread) * (1 - Math.exp(-dt * (aiming ? 1.8 : 6)))
    this.pulse *= Math.exp(-dt * 7)

    if (this.spin) {
      const k = Math.min(1, (now - this.spin.t0) / this.spin.dur)
      const y = this.spin.end * (1 - (1 - k) ** 3.2)
      this.wheel.rotation.y = y
      const notch = Math.floor(y / (PI / 12))
      if (notch !== this.notch) { this.notch = notch; this.nudge = 1; sfx.tick() }
    }

    // 화살표는 칸이 지나갈 때마다 튕기고, 사람을 가까이 비출 때는 가리지 않게 사라진다.
    this.nudge *= Math.exp(-dt * 16)
    this.pin.rotation.x = this.nudge * 0.3
    const shown = !v || (v.phase === 'spin' && v.wheel) || v.phase === 'lobby' ? 0.56 : 0
    this.pin.scale.setScalar(Math.max(0.001, this.pin.scale.x + (shown - this.pin.scale.x) * (1 - Math.exp(-dt * 10))))
    this.pin.visible = this.pin.scale.x > 0.02

    // 화살표가 가리키는 칸이 솟아오른다.
    const full = PI * 2, point = (((PI - this.wheel.rotation.y) % full) + full) % full
    for (const [i, s] of this.slices.entries()) {
      const up = v?.phase === 'spin' && (v.wheel ? point >= s.from && point < s.from + s.size : i === v.cur) ? 0.13 : 0
      s.lift += (up - s.lift) * (1 - Math.exp(-dt * 22))
      s.frame.visible = up > 0
      for (const o of s.parts) o.position.y = o.userData.y + s.lift
    }

    const over = v?.phase === 'over'
    this.cast.forEach((a, i) => {
      const m = a.model, turn = !!v && v.phase !== 'lobby' && v.phase !== 'spin' && v.mark === i
      m.position.set(0, 0, 0)
      m.rotation.set(0, 0, 0)
      if (a.hp <= 0) {
        const k = Math.min(1, Math.max(0, (now - a.outAt - 350) / 500))
        m.rotation.x = -1.15 * k * k
        m.position.set(0, -0.35 * k, -0.45 * k)
      } else if (!calm) {
        m.scale.y = 1 + Math.sin(t * 2.2 + i * 1.7) * 0.012
        if (turn && this.dread > 0.02) {
          // 총을 피해 몸이 기울고, 갈수록 심하게 떤다. 방아쇠가 당겨지면 숨을 멈춘다.
          m.rotation.z = this.dread * 0.07
          if (v!.phase === 'aim') m.position.x = Math.sin(t * 55) * 0.022 * this.dread
        }
        // 아플수록 고개를 숙이고 부들부들 떤다.
        if (a.pain && now >= a.painAt) { const bad = Math.max(1, 4 - a.hp); m.rotation.x = 0.04 * bad; m.position.x += Math.sin(t * 40) * 0.004 * bad }
        const bag = (now - a.bagAt) / 1800
        if (bag < 1) m.position.y = -Math.abs(Math.sin(bag * PI * 6)) * 0.5
        if (over) m.position.y = Math.abs(Math.sin(t * 6)) * 0.4
      }
      // 보호막은 두르고 있는 동안 몸을 감싼다.
      const size = Math.max(0.001, a.bubble.scale.y / 1.32 + ((a.shield === now >= a.shieldAt && a.hp > 0 ? 1 : 0) - a.bubble.scale.y / 1.32) * (1 - Math.exp(-dt * 9)))
      a.bubble.visible = size > 0.02
      a.bubble.scale.set(size * 0.98, size * 1.32, size * 0.9)
      const scared = this.doomed(i, now)
      this.setFace(a, now < a.winceTill && a.hp > 0 ? 'wince' : scared ? 'terror' : a.hp <= 0 ? 'out' : a.pain && now >= a.painAt ? a.pain : 'open')
      if (a.face === 'terror' && !calm) {
        // 눈동자가 총 쪽으로 쏠린 채 떨리고, 턱이 덜덜거린다. 도트답게 한 칸씩 끊어서 움직인다.
        const pupils = m.getObjectByName('pupils'), jaw = m.getObjectByName('jaw')
        const px = pupils?.userData.px ?? 0, tick = Math.floor(t * 14)
        pupils?.position.set(px * (1.5 + (tick % 3 === 0 ? 0.5 : 0)), px * (tick % 4 === 1 ? 0.5 : 0), 0)
        jaw?.scale.set(1, tick % 2 ? 1.12 : 1, 1)
        if (v!.phase !== 'aim') m.position.x += Math.sin(t * 60) * 0.014
      }
      a.sweat.forEach((d, n) => {
        d.visible = scared || (a.hp > 0 && now < a.winceTill)
        if (!d.visible) return
        // 하나는 이마에서 흘러내리고 나머지는 양옆으로 튄다.
        const p = calm ? 0.4 : (t * (n ? 1.5 : 0.8) + n * 0.27) % 1, s = n % 2 ? 1 : -1, high = n > 2 ? 0.3 : 0
        if (n) d.position.set(s * (0.62 + p * 0.45), 1.5 + high + p * 0.45 - p * p * 0.6, 0.4)
        else d.position.set(0.36, 1.66 - p * 0.42, 0.52)
        d.rotation.z = n ? s * (0.9 - p * 0.5) : 0
        d.scale.setScalar(Math.max(0.01, Math.sin(p * PI)) * (n ? 1.15 : 1.4))
      })
      a.hearts.forEach((h, n) => {
        const soon = h.breakAt - now, born = Math.min(1, (now - h.bornAt) / 350)
        h.box.rotation.z = h.breakAt && soon < 450 && !calm ? Math.sin(now * 0.07) * 0.22 : 0
        h.box.position.y = 1.08 + (calm ? 0 : Math.sin(t * 2 + n * 0.8 + i) * 0.02)
        h.red.scale.setScalar(Math.max(0.01, born) * (h.breakAt && soon < 450 ? 1.25 : 1))
        if (h.breakAt && soon <= 0) this.breakHeart(h)
      })
      const h = (now - a.hurtAt) / 1000
      if (h < 0.6) { m.rotation.z += Math.sin(h * 38) * 0.3 * (1 - h / 0.6); m.position.z -= Math.sin((h / 0.6) * PI) * 0.35 }
    })

    // 총은 평소 돌림판 가운데 누워 있다가 걸린 사람 앞으로 떠오른다.
    const step = v?.phase === 'fx' ? v.shot!.steps[v.step] : null
    const held = v && (['choose', 'draw', 'aim', 'pull', 'result', 'more'].includes(v.phase) || (v.phase === 'pass' && !this.gunAway()) || (step && step.to === v.mark && !WIDE.includes(step.id)))
    const a = held ? this.cast[v.mark] : null
    if (a && (aiming || v!.phase === 'result' || step)) {
      // 관자놀이에 총구를 댄다. 효과를 보여주는 동안은 총알이 보이게 뒤로 물러난다.
      const hit = v!.phase === 'result' && v!.shot?.hit, back = v!.phase === 'result' || step ? (this.recoiled() ? 1.1 : hit ? 0.35 : 0) : 0
      const crossing = v!.phase === 'pull' && v!.mark !== v!.cur && !calm, turn = this.gun.quaternion.clone()
      this.gun.position.lerp(this.poseAt(a, back), 1 - Math.exp(-dt * (calm ? 60 : v!.phase === 'aim' ? 3 : crossing ? 5 : 9)))
      if (!calm && v!.phase === 'aim') this.gun.position.add(new THREE.Vector3(Math.sin(t * 31), Math.sin(t * 37), Math.sin(t * 27)).multiplyScalar(0.0035 * this.dread))
      this.gun.rotation.x = -this.kick * (hit ? 0.7 : 0.1)
      // 옆 사람에게 건너갈 때는 총구가 부드럽게 돌아간다.
      if (crossing) this.gun.quaternion.copy(turn.slerp(this.gun.quaternion.clone(), 1 - Math.exp(-dt * 6)))
    } else if (a) {
      const out = new THREE.Vector3(Math.sin(a.angle), 0, Math.cos(a.angle)), side = new THREE.Vector3(out.z, 0, -out.x)
      this.aimGun.copy(this.headOf(a)).addScaledVector(out, -1.75).addScaledVector(side, -1.15)
      this.aimGun.y = 0.75 + (calm ? 0 : Math.sin(t * 2.5) * 0.05)
      this.gun.position.lerp(this.aimGun, ease)
      const to = this.headOf(a).setY(0.68).sub(this.gun.position)
      this.gun.rotation.set(0, Math.atan2(to.x, to.z), 0, 'YXZ')
      this.gun.rotation.x = -this.kick * 0.12
      this.gun.rotation.z = 0
    } else if (v?.phase === 'spin' && !v.wheel && this.cast[v.cur]) {
      // 총이 테이블 위를 빙글 돌며 다음 사람 앞으로 미끄러져 간다.
      const to = this.cast[v.cur].angle, gone = Math.min(1, (now - this.since) / 900)
      this.gun.position.lerp(this.aimGun.set(Math.sin(to) * 1.75, 0.5, Math.cos(to) * 1.75), 1 - Math.exp(-dt * 6))
      this.gun.rotation.set(0, to + PI / 2 + (calm ? 0 : (1 - gone) ** 2 * PI * 4), PI / 2, 'YXZ')
    } else {
      this.gun.position.lerp(this.aimGun.set(0, 0.42, 0), ease)
      this.gun.rotation.set(0, this.wheel.rotation.y, PI / 2, 'YXZ')
    }
    const twirl = Math.min(1, (now - this.turning.t0) / this.turning.ms)
    if (twirl < 1) this.gun.rotateX(this.turning.turns * PI * 2 * twirl * (2 - twirl))
    if (this.slide) this.slide.position.z = v?.phase === 'result' && v.shot?.hit ? -0.3 * this.kick : 0
    if (this.drum) this.drum.rotation.z += (this.drumTo - this.drum.rotation.z) * (1 - Math.exp(-dt * (calm ? 60 : 9)))
    if (this.hammer) this.hammer.rotation.x = v?.phase === 'result' ? 0 : -0.75 * this.dread
    // 걸린 효과가 있으면 총 테두리가 그 색으로 번쩍인다. 여러 색이면 돌아가며 바뀐다.
    const lit = this.badges[Math.floor(t * 1.4) % (this.badges.length || 1)]
    gunLine.visible = !!lit
    if (lit) gunLine.color.set(KIND[CARDS[lit.id].kind])
    if (lit && !calm) gunLine.color.multiplyScalar(1 + Math.sin(t * 9) * 0.25)
    this.kick *= Math.exp(-dt * 6)
    this.flash.intensity *= Math.exp(-dt * 14)
    // 낡은 전등이 은은하게 흔들리다가 가끔 깜박인다.
    if (this.lamp && !calm) this.lamp.intensity = LAMP * (1 - this.dread * 0.5) * (0.97 + Math.sin(t * 7.3) * Math.sin(t * 3.1) * 0.03 - (Math.sin(t * 0.9) > 0.985 && Math.sin(t * 60) > 0 ? 0.3 : 0))
    if (this.dust && !calm) { this.dust.rotation.y = t * 0.02; this.dust.position.y = Math.sin(t * 0.15) * 0.4 }

    this.puffs = this.puffs.filter((p) => {
      p.life -= dt
      p.v.y -= p.fall * dt
      p.m.position.addScaledVector(p.v, dt)
      if (p.spin) p.m.rotateZ(p.spin * dt)
      p.m.scale.setScalar(Math.max(0.001, Math.min(1, (p.life / p.max) * 1.6) * (1 + p.grow * (1 - p.life / p.max))))
      if (p.life <= 0) this.scene.remove(p.m)
      return p.life > 0
    })

    this.fly(now)
    this.acts.frame(now, dt)
    const [pos, look, lift] = this.shotFor(now)
    this.pos.lerp(pos, ease)
    this.look.lerp(look, ease)
    this.cam.position.copy(this.pos)
    if (this.shake > 0.01) {
      this.cam.position.add(new THREE.Vector3().randomDirection().multiplyScalar(this.shake * 0.14))
      this.shake *= Math.exp(-dt * 7)
    }
    this.cam.lookAt(this.look)
    if (!calm) this.cam.rotateZ(this.dread * 0.05)
    this.cam.zoom = 1 + this.pulse * 0.022
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.cam.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.cam.quaternion)
    const big = this.cam.position.distanceTo(this.gun.position) * (!a ? 0.075 : this.badges.length > 2 ? 0.088 : 0.115) * Math.min(1, Math.max(0.55, this.cam.aspect))
    this.badges.forEach((b, i) => {
      const row = Math.floor(i / 3), inRow = Math.min(3, this.badges.length - row * 3)
      b.s.position.copy(this.gun.position)
        .addScaledVector(right, ((i % 3) - (inRow - 1) / 2 - (a ? 0.35 : 0)) * big * 1.02)
        .addScaledVector(up, (a ? 1 : -1) * (0.4 + big * (0.6 + row)) + (calm ? 0 : Math.sin(t * 3 + i) * 0.03))
      const k = Math.min(1, Math.max(0.001, (now - b.bornAt) / 300))
      b.s.scale.setScalar(big * (k + Math.sin(k * PI) * 0.6))
    })
    // 아래쪽 카드 칸에 가리지 않게 장면을 위로 올린다.
    this.cam.setViewOffset(innerWidth, innerHeight, !v && !narrow() ? innerWidth * 0.2 : v && v.phase !== 'lobby' && !narrow() ? innerWidth * -0.045 : 0, innerHeight * lift, innerWidth, innerHeight)
    this.retro.render(this.scene, this.cam)
    this.placeLabels()
  }

  private placeLabels() {
    const p = new THREE.Vector3(), left = new THREE.Vector3(-0.95, 0, 0).applyQuaternion(this.cam.quaternion)
    // 반응은 머리 옆에 띄우고, 그 사람이 화면에 없으면 참가자 목록의 그 사람 옆에 띄운다.
    let off = 0
    const beside = (id: string) => document.querySelector(`.who[data-id="${id}"]`)?.getBoundingClientRect()
    for (const el of document.querySelectorAll<HTMLElement>('.emote')) {
      const a = this.cast.find((c) => c.id === Number(el.dataset.id))
      if (a) p.copy(this.headOf(a)).add(left).setY(this.headOf(a).y + 0.75).project(this.cam)
      const on = !!a && p.z < 1 && Math.abs(p.x) < 0.95 && Math.abs(p.y) < 0.9
      el.classList.toggle('off', !on)
      el.style.transform = on
        ? `translate(-50%,-50%) translate(${(((p.x + 1) / 2) * innerWidth).toFixed(1)}px,${(((1 - p.y) / 2) * innerHeight).toFixed(1)}px)`
        : ((r) => (r ? (!narrow() ? `translate(${r.right + 8}px,${r.top}px)` : `translate(${Math.min(r.left, innerWidth - 120)}px,${r.top - 44}px)`) : `translate(12px,${(innerHeight * 0.36 + off++ * 46).toFixed(0)}px)`))(beside(el.dataset.id!))
    }
    for (const el of document.querySelectorAll<HTMLElement>('.seat')) {
      const a = this.cast[Number(el.dataset.i)]
      if (!a) continue
      p.copy(this.headOf(a))
      p.y += a.hp > 0 ? 1.2 : 0.5
      p.project(this.cam)
      const on = p.z < 1 && Math.abs(p.x) < 1.05 && p.y > -0.6 && p.y < 1.3
      el.style.visibility = on ? '' : 'hidden'
      if (!on) continue
      const half = el.offsetWidth / 2 + 4, x = Math.min(innerWidth - half, Math.max(half, ((p.x + 1) / 2) * innerWidth))
      el.style.transform = `translate(-50%,-100%) translate(${x.toFixed(1)}px,${Math.max(narrow() ? 140 : innerHeight > 520 ? 60 : 44, ((1 - p.y) / 2) * innerHeight).toFixed(1)}px)`
    }
  }
}
