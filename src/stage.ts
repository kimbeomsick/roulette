// 3D 무대. View를 받아 자리, 돌림판, 총, 카메라를 움직인다. 규칙은 모른다.
import * as THREE from 'three'
import { CARDS, type CardId } from './engine.ts'
import { MUZZLE, gunLine, loadGun } from './gun.ts'
import { Kit, outline, paint, sealed } from './kit.ts'
import { FILTERS, RES, Retro } from './retro.ts'
import type { View } from './room.ts'
import { sfx } from './sound.ts'
import { THEMES } from './themes.ts'
import { FLOOR, LOOKS, buildWorld } from './world.ts'

const PI = Math.PI
const SEAT_R = 3.95, SEAT_Y = -0.85, WHEEL_R = 2.25
const KIND = { bad: '#ff5a3c', good: '#4fd67a', odd: '#a884ff' }
/** 총성이 가신 뒤 하트가 하나씩 깨진다. */
const BREAK_AT = 700, BREAK_GAP = 380
/** 고른 카드를 크게 보여준 뒤 총에 효과가 붙는 때 */
const CARD_IN = 1250
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

function lights(scene: THREE.Scene, theme: number, shadow: boolean) {
  const look = LOOKS[theme]
  const sun = new THREE.DirectionalLight(look.sun, 2.6)
  sun.position.set(4, 10, 6)
  if (shadow) {
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, far: 30 })
    sun.shadow.normalBias = 0.04
  }
  const all = [sun, new THREE.HemisphereLight('#ffffff', look.fill, 1.5)]
  scene.add(...all)
  return all
}
function makeChar(theme: number, char: number) {
  const k = new Kit(), c = THEMES[theme].chars[char]
  c.build(k, c.color)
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
  const scene = new THREE.Scene()
  lights(scene, theme, false)
  scene.add(makeChar(theme, char))
  studio.r.render(scene, studio.cam)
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

/** 걸린 칸을 두르는 금색 테두리. 화면에서 고른 버튼과 같은 색이다. */
function sliceFrame(from: number, size: number) {
  const path = new THREE.CurvePath<THREE.Vector3>(), n = Math.max(6, Math.ceil(size * 14))
  const at = (r: number, a: number) => new THREE.Vector3(Math.sin(a) * r, 0.2, Math.cos(a) * r)
  const pts = [at(0.46, from + size / 2), ...Array.from({ length: n + 1 }, (_, i) => at(WHEEL_R - 0.02, from + 0.02 + ((size - 0.04) * i) / n)), at(0.46, from + size / 2)]
  for (let i = 1; i < pts.length; i++) path.add(new THREE.LineCurve3(pts[i - 1], pts[i]))
  const tube = (r: number, color: string) => {
    const m = new THREE.Mesh(new THREE.TubeGeometry(path, n * 8, r, 8), paint(color, true))
    m.name = 'slice'
    return m
  }
  const g = new THREE.Group(), ink = tube(0.105, '#14101c')
  ink.position.y = -0.05
  g.add(ink, tube(0.07, '#ffd23a'))
  g.visible = false
  return g
}

// ---------- 무대 ----------
interface Heart { box: THREE.Group; red: THREE.Object3D; breakAt: number; bornAt: number }
interface Actor {
  id: number; seat: THREE.Group; model: THREE.Group; angle: number; hp: number; hurtAt: number; outAt: number
  bubble: THREE.Mesh; shield: boolean; hearts: Heart[]; sweat: THREE.Object3D[]; face: string; winceTill: number
}
interface Badge { id: CardId; n: number; s: THREE.Sprite; bornAt: number }
interface Puff { m: THREE.Object3D; spin?: number; v: THREE.Vector3; life: number; max: number; grow: number; fall: number }

export class Stage {
  private r = new THREE.WebGLRenderer({ antialias: true })
  private retro = new Retro(this.r)
  private scene = new THREE.Scene()
  private cam = new THREE.PerspectiveCamera(38, 1, 0.1, 120)
  private pos = new THREE.Vector3(0, 5, 9)
  private look = new THREE.Vector3()
  private set: THREE.Object3D[] = []
  private theme = -1
  private cast: Actor[] = []
  private castKey = ''
  private wheel = new THREE.Group()
  private wheelKey = ''
  private slices: { from: number; size: number; lift: number; frame: THREE.Object3D; parts: THREE.Object3D[] }[] = []
  private spin: { from: number; end: number; t0: number; dur: number } | null = null
  private notch = 0
  private gun = new THREE.Group()
  private kick = 0
  private pin = makePin()
  private nudge = 0
  private flash = new THREE.PointLight('#ffb23a', 0, 14)
  private puffs: Puff[] = []
  private view: View | null = null
  private last = performance.now()
  private shake = 0
  private aimGun = new THREE.Vector3()
  private badges: Badge[] = []
  private slide: THREE.Object3D | undefined

  constructor() {
    this.r.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.r.shadowMap.enabled = true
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

  /** 첫 화면. 사람 없이 빈 의자와 테이블만 보인다. */
  idle() {
    this.view = null
    this.setTheme(0)
    this.seatAll(0, Array.from({ length: 8 }, (_, i) => ({ id: -100 - i, char: -1, hp: 1 })), 0, 0)
    this.setWheel(Array(8).fill(1))
    this.setBadges([])
  }

  update(v: View, me: number) {
    const before = this.view
    this.view = v
    this.setTheme(v.theme)
    const people = v.phase === 'lobby' ? v.seats.map((s) => ({ ...s, hp: v.hp })) : v.players
    this.seatAll(v.theme, people, Math.max(0, people.findIndex((p) => p.id === me)), v.hp)
    this.setWheel(v.wheel && v.phase !== 'lobby' ? v.wheel.weights : people.map(() => 1))
    if (v.phase === 'spin') {
      const { weights: w, winner, stop } = v.wheel!
      const sum = w.reduce((a, b) => a + b, 0)
      const at = (w.slice(0, winner).reduce((a, b) => a + b, 0) + w[winner] * stop) / sum
      this.spin = { from: 0, end: PI - at * PI * 2 + PI * 12, t0: performance.now(), dur: calm ? 1 : v.ms - 500 }
    } else if (this.spin) {
      // 건너뛰면 멈출 자리로 바로 간다.
      this.wheel.rotation.y = this.spin.end
      this.spin = null
    }
    if (v.phase === 'aim' && v.played && before?.phase !== 'aim') {
      const color = KIND[CARDS[v.played].kind]
      setTimeout(() => this.view === v && this.burst(this.gun.position, color, 20, 2, 0.09, 1), CARD_IN)
    }
    this.setBadges(v.phase === 'lobby' ? [] : v.effects)
    if (v.phase === 'result') this.fire(v)
    if (v.phase === 'over') {
      const a = this.cast[v.players.findIndex((p) => p.hp > 0)]
      if (a) for (const c of ['#ffd23a', '#ff5a8a', '#5ee0d0', '#ffffff']) this.burst(this.headOf(a).add(new THREE.Vector3(0, 0.8, 0)), c, 22, 3.6, 0.075, 3)
    }
  }

  private setTheme(theme: number) {
    if (theme === this.theme) return
    this.theme = theme
    this.scene.remove(...this.set)
    this.set.forEach((o) => o instanceof THREE.DirectionalLight && o.dispose())
    const world = buildWorld(theme)
    this.scene.add(world)
    this.set = [world, ...lights(this.scene, theme, true)]
    ;(this.scene.background as THREE.Texture | null)?.dispose()
    this.scene.background = skyOf(theme)
    this.gun.clear()
    this.gun.scale.setScalar(0.8)
    loadGun(theme).then((g) => {
      if (theme !== this.theme) return
      this.gun.add(g)
      this.slide = g.getObjectByName('Slide_Mesh')
    }, (e) => console.error('총 모델을 못 불러왔다', e))
  }

  private setBadges(fx: CardId[]) {
    const now = performance.now(), old = this.badges
    this.badges = [...new Set(fx)].map((id) => {
      const n = fx.filter((x) => x === id).length, same = old.find((b) => b.id === id && b.n === n)
      if (same) return same
      const s = badge(id, n)
      this.scene.add(s)
      return { id, n, s, bornAt: now + (this.view?.phase === 'aim' ? CARD_IN : 0) }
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
        stool.tube(LOOKS[theme].rim, [0, -0.12, 0], 0.55, 0.5, 0.2)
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
        return { id: p.id, seat, model, angle, hp: full, hurtAt: 0, outAt: 0, bubble, shield: false, hearts, sweat, face: 'open', winceTill: 0 }
      })
    }
    people.forEach((p, i) => {
      const a = this.cast[i]
      a.id = p.id
      if (a.shield && !p.shield) this.burst(this.headOf(a), '#bfeaff', 22, 3.2, 0.08, 0.9)
      a.shield = !!p.shield
      if (p.hp <= 0 && a.hp > 0) a.outAt = performance.now()
      if (p.hp > 0) a.outAt = 0
      a.hearts.forEach((h, n) => {
        if (n >= p.hp && n < a.hp) h.breakAt = performance.now() + BREAK_AT + (a.hp - 1 - n) * BREAK_GAP
        if (n < p.hp) {
          if (!h.red.visible) h.bornAt = performance.now()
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
    k.tube('#ffd23a', [0, 0.16, 0], 0.42, 0.5, 0.22)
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

  private setFace(a: Actor, face: string) {
    if (a.face === face) return
    a.face = face
    a.model.traverse((o) => { if (o.name === 'open' || o.name === 'out' || o.name === 'wince') o.visible = o.name === face })
  }

  private fire(v: View) {
    const shot = v.shot!, now = performance.now()
    this.kick = 1
    const nose = this.gun.localToWorld(MUZZLE.clone())
    this.cast[v.cur].winceTill = now + 450
    if (!shot.hit) return this.burst(nose, '#dfe6f2', 5, 0.5, 0.07, 0.8, 1.5, -0.4)
    this.flash.position.copy(nose)
    this.flash.intensity = 90
    if (!calm) this.shake = 1
    this.burst(nose, '#fff3a8', 10, 3.4, 0.13, 0.35)
    this.burst(nose, '#ff8a3d', 16, 2.6, 0.12, 0.5)
    this.burst(nose, '#f2eee6', 9, 0.9, 0.12, 0.75, 1.6, -0.5)
    for (const i of shot.hurt) {
      const a = this.cast[i]
      a.hurtAt = now
      a.winceTill = now + 1500
      for (const c of ['#ffd23a', '#ffffff']) this.burst(this.headOf(a), c, 10, 3, 0.09, 0.8)
    }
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
      const a = calm ? 0 : Math.sin(now * 0.00015) * 0.5, far = innerWidth > 760 ? Math.max(1, 1.15 / (this.cam.aspect * 0.6)) : 1.75
      return [new THREE.Vector3(Math.sin(a) * 9.6, 6.2, Math.cos(a) * 9.6).multiplyScalar(far), new THREE.Vector3(0, 0.2, 0), innerWidth > 760 ? 0 : 0.24]
    }
    if (v.phase === 'lobby') {
      const a = calm ? 0.4 : now * 0.00012
      return [new THREE.Vector3(Math.sin(a) * 10.5, 4.6, Math.cos(a) * 10.5).multiplyScalar(Math.min(1.5, tall)), new THREE.Vector3(0, 0.3, 0), 0]
    }
    if (v.phase === 'spin') return wide(8.8, 6.6, new THREE.Vector3(0, 0, -0.35))
    // 여럿이 다치면 한 명만 비추지 않고 넓게 잡는다.
    if (v.phase === 'result' && v.shot!.hurt.some((i) => i !== v.cur)) return wide(5.6, 8.6, new THREE.Vector3(0, 0.3, 0))
    const a = this.cast[v.phase === 'over' ? v.players.findIndex((p) => p.hp > 0) : v.cur]
    if (!a) return wide(6, 8, new THREE.Vector3())
    const head = this.headOf(a), out = new THREE.Vector3(Math.sin(a.angle), 0, Math.cos(a.angle)), side = new THREE.Vector3(out.z, 0, -out.x)
    const near = v.phase === 'aim' || v.phase === 'result' ? 4.7 : 5.2
    const lift = v.phase === 'choose' || v.phase === 'over' ? 0.2 : 0.13
    const pos = head.clone().addScaledVector(out, -near * tall ** 0.62).addScaledVector(side, 1.1)
    pos.y = 1.95 + (tall - 1) * 0.6
    return [pos, head.addScaledVector(side, -0.6).addScaledVector(out, -0.5).setY(0.62), lift]
  }

  private frame() {
    const now = performance.now(), dt = Math.min(0.05, (now - this.last) / 1000), t = now / 1000, v = this.view
    this.last = now
    const ease = 1 - Math.exp(-dt * (calm ? 60 : 4.5))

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
    const shown = !v || v.phase === 'spin' || v.phase === 'lobby' ? 0.56 : 0
    this.pin.scale.setScalar(Math.max(0.001, this.pin.scale.x + (shown - this.pin.scale.x) * (1 - Math.exp(-dt * 10))))
    this.pin.visible = this.pin.scale.x > 0.02

    // 화살표가 가리키는 칸이 솟아오른다.
    const full = PI * 2, point = (((PI - this.wheel.rotation.y) % full) + full) % full
    for (const s of this.slices) {
      const up = v?.phase === 'spin' && point >= s.from && point < s.from + s.size ? 0.13 : 0
      s.lift += (up - s.lift) * (1 - Math.exp(-dt * 22))
      s.frame.visible = up > 0
      for (const o of s.parts) o.position.y = o.userData.y + s.lift
    }

    const over = v?.phase === 'over'
    this.cast.forEach((a, i) => {
      const m = a.model, turn = !!v && v.phase !== 'lobby' && v.phase !== 'spin' && v.cur === i
      m.position.set(0, 0, 0)
      m.rotation.set(0, 0, 0)
      if (a.hp <= 0) {
        const k = Math.min(1, Math.max(0, (now - a.outAt - 350) / 500))
        m.rotation.x = -1.15 * k * k
        m.position.set(0, -0.35 * k, -0.45 * k)
      } else if (!calm) {
        m.scale.y = 1 + Math.sin(t * 2.2 + i * 1.7) * 0.012
        if (turn && v!.phase === 'aim') m.position.x = Math.sin(t * 55) * 0.018
        if (over) m.position.y = Math.abs(Math.sin(t * 6)) * 0.4
      }
      // 보호막은 두르고 있는 동안 몸을 감싼다.
      const size = Math.max(0.001, a.bubble.scale.y / 1.32 + ((a.shield && a.hp > 0 ? 1 : 0) - a.bubble.scale.y / 1.32) * (1 - Math.exp(-dt * 9)))
      a.bubble.visible = size > 0.02
      a.bubble.scale.set(size * 0.98, size * 1.32, size * 0.9)
      const scared = a.hp > 0 && turn && v!.phase === 'aim'
      this.setFace(a, a.hp <= 0 ? 'out' : scared || now < a.winceTill ? 'wince' : 'open')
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
    const a = v && ['choose', 'aim', 'result', 'more', 'pass'].includes(v.phase) ? this.cast[v.cur] : null
    if (a) {
      const out = new THREE.Vector3(Math.sin(a.angle), 0, Math.cos(a.angle)), side = new THREE.Vector3(out.z, 0, -out.x)
      this.aimGun.copy(this.headOf(a)).addScaledVector(out, -1.75).addScaledVector(side, -1.15)
      this.aimGun.y = 0.75 + (calm ? 0 : Math.sin(t * 2.5) * 0.05)
      this.gun.position.lerp(this.aimGun, ease)
      const to = this.headOf(a).setY(0.68).sub(this.gun.position)
      this.gun.rotation.set(0, Math.atan2(to.x, to.z), 0, 'YXZ')
      this.gun.rotation.x = -this.kick * (v!.phase === 'result' && v!.shot?.hit ? 0.9 : 0.12)
      this.gun.rotation.z = 0
    } else {
      this.gun.position.lerp(this.aimGun.set(0, 0.42, 0), ease)
      this.gun.rotation.set(0, this.wheel.rotation.y, PI / 2, 'YXZ')
    }
    if (this.slide) this.slide.position.z = v?.phase === 'result' && v.shot?.hit ? -0.3 * this.kick : 0
    // 걸린 효과가 있으면 총 테두리가 그 색으로 번쩍인다. 여러 색이면 돌아가며 바뀐다.
    const lit = this.badges[Math.floor(t * 1.4) % (this.badges.length || 1)]
    gunLine.color.set(lit ? KIND[CARDS[lit.id].kind] : '#14101c')
    if (lit && !calm) gunLine.color.multiplyScalar(1 + Math.sin(t * 9) * 0.25)
    this.kick *= Math.exp(-dt * 6)
    this.flash.intensity *= Math.exp(-dt * 14)

    this.puffs = this.puffs.filter((p) => {
      p.life -= dt
      p.v.y -= p.fall * dt
      p.m.position.addScaledVector(p.v, dt)
      if (p.spin) p.m.rotateZ(p.spin * dt)
      p.m.scale.setScalar(Math.max(0.001, Math.min(1, (p.life / p.max) * 1.6) * (1 + p.grow * (1 - p.life / p.max))))
      if (p.life <= 0) this.scene.remove(p.m)
      return p.life > 0
    })

    const [pos, look, lift] = this.shotFor(now)
    this.pos.lerp(pos, ease)
    this.look.lerp(look, ease)
    this.cam.position.copy(this.pos)
    if (this.shake > 0.01) {
      this.cam.position.add(new THREE.Vector3().randomDirection().multiplyScalar(this.shake * 0.14))
      this.shake *= Math.exp(-dt * 7)
    }
    this.cam.lookAt(this.look)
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
    this.cam.setViewOffset(innerWidth, innerHeight, !v && innerWidth > 760 ? innerWidth * 0.2 : v && v.phase !== 'lobby' && innerWidth > 760 ? innerWidth * -0.045 : 0, innerHeight * lift, innerWidth, innerHeight)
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
        : ((r) => (r ? (innerWidth > 760 ? `translate(${r.right + 8}px,${r.top}px)` : `translate(${Math.min(r.left, innerWidth - 120)}px,${r.top - 44}px)`) : `translate(12px,${(innerHeight * 0.36 + off++ * 46).toFixed(0)}px)`))(beside(el.dataset.id!))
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
      el.style.transform = `translate(-50%,-100%) translate(${x.toFixed(1)}px,${Math.max(innerWidth > 760 ? 60 : 140, ((1 - p.y) / 2) * innerHeight).toFixed(1)}px)`
    }
  }
}
