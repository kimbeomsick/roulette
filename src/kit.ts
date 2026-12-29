// 3D 모양을 만드는 도구. 같은 모양과 색은 돌려쓴다.
import * as THREE from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { DOTS, FACES, dots } from './dots.ts'
import { clay, grim, type Grain } from './surface.ts'

const INK = '#14101c'
const mats = new Map<string, THREE.Material>()
const geos = new Map<string, THREE.BufferGeometry>()
/** grain을 주면 배경용 거친 재질 */
export function paint(color: string, glow = false, grain?: Grain, wobble = false): THREE.Material {
  const key = [color, glow, grain, wobble].join()
  if (!mats.has(key)) mats.set(key, glow ? new THREE.MeshBasicMaterial({ color, fog: false }) : grain ? grim(color, grain, wobble) : clay(color))
  return mats.get(key)!
}
/** 모양을 살짝 부풀려 뒷면만 그리는 외곽선 */
export function outline(color: string, thick: number) {
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide })
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position + normalize(normal) * ${thick.toFixed(4)};`)
  }
  m.customProgramCacheKey = () => 'outline' + thick
  return m
}
const hull = outline(INK, 0.028)

/** 하트. 깨질 때 쓰는 왼쪽(-1), 오른쪽(1) 조각도 같은 모양에서 나온다. */
function heartGeo(r: number, part: number) {
  const s = new THREE.Shape(), curve = (x: number) => {
    s.bezierCurveTo(x * 0.5, -0.5, x, -0.1, x, 0.35)
    s.bezierCurveTo(x, 0.95, x * 0.25, 1.05, 0, 0.5)
  }
  s.moveTo(0, -0.95)
  if (part) {
    curve(part)
    for (const [x, y] of [[0.16, 0.2], [-0.14, -0.1], [0.12, -0.45]]) s.lineTo(x, y)
  } else {
    curve(-1)
    s.bezierCurveTo(0.25, 1.05, 1, 0.95, 1, 0.35)
    s.bezierCurveTo(1, -0.1, 0.5, -0.5, 0, -0.95)
  }
  return new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelSize: 0.1, bevelThickness: 0.12, bevelSegments: 2, curveSegments: 10 }).translate(0, 0, -0.15).scale(r, r, r)
}
function geo(key: string, make: () => THREE.BufferGeometry) {
  if (!geos.has(key)) geos.set(key, make())
  return geos.get(key)!
}
/** 점을 합쳐서 모서리에서도 벌어지지 않는 외곽선용 모양 */
export function sealed(g: THREE.BufferGeometry) {
  const bare = new THREE.BufferGeometry().setAttribute('position', g.attributes.position.clone())
  if (g.index) bare.setIndex(g.index.clone())
  const out = mergeVertices(bare, 1e-3)
  out.computeVertexNormals()
  return out
}
type V3 = [number, number, number]

export class Kit {
  group = new THREE.Group()
  glow = false
  /** 하트에 검은 외곽선을 두를지. 하트만은 어디서든 잘 보여야 한다. */
  line = true
  /** 정하면 배경용 거친 재질로, 각을 줄여서 만든다. */
  grain?: Grain
  wobble = true
  private put(g: THREE.BufferGeometry, color: string, p: V3, r: V3 = [0, 0, 0], shell = g) {
    const m = new THREE.Mesh(g, paint(color, this.glow, this.grain, this.wobble))
    m.position.set(...p)
    m.rotation.set(...r)
    m.castShadow = !this.glow
    m.receiveShadow = !this.glow
    if (this.line && shell !== g) m.add(new THREE.Mesh(shell, hull))
    this.group.add(m)
    return m
  }
  /** 공. 크기를 셋 주면 찌그러진 공 */
  ball(color: string, p: V3, r: number | V3, rot?: V3) {
    const s: V3 = typeof r === 'number' ? [r, r, r] : r
    const [w, h] = this.grain ? [10, 7] : [32, 24]
    return this.put(geo(`s${s},${w}`, () => new THREE.SphereGeometry(1, w, h).scale(...s)), color, p, rot)
  }
  box(color: string, p: V3, s: V3, rot?: V3) {
    return this.put(geo('b' + s, () => new RoundedBoxGeometry(...s, 3, Math.min(...s) * 0.22)), color, p, rot)
  }
  /** 원기둥. 위 반지름을 0으로 하면 뿔 */
  tube(color: string, p: V3, top: number, bottom: number, h: number, rot?: V3, sides = this.grain ? 9 : 32) {
    return this.put(geo(`c${top},${bottom},${h},${sides}`, () => new THREE.CylinderGeometry(top, bottom, h, sides)), color, p, rot)
  }
  ring(color: string, p: V3, r: number, thick: number, rot?: V3, arc = Math.PI * 2) {
    return this.put(geo(`t${r},${thick},${arc}`, () => new THREE.TorusGeometry(r, thick, 10, 28, arc)), color, p, rot)
  }
  rock(color: string, p: V3, r: number, rot?: V3) {
    return this.put(geo('r' + r, () => new THREE.DodecahedronGeometry(r)), color, p, rot)
  }
  heart(color: string, p: V3, r: number, part = 0) {
    const g = geo(`h${r},${part}`, () => heartGeo(r, part))
    return this.put(g, color, p, undefined, geo(`hs${r},${part}`, () => sealed(g)))
  }
  /** 외곽선 없이 그린다. */
  plain(work: () => void) { this.line = false; work(); this.line = true }
  lit(work: () => void) { this.glow = true; this.line = false; work(); this.glow = false; this.line = true }

  // ---- 얼굴에 자주 쓰는 것 ----
  body(color: string) {
    this.ball(color, [0, 0.5, 0], [0.58, 0.66, 0.46])
    for (const x of [-1, 1]) this.ball(color, [x * 0.6, 0.86, 0.62], 0.15)
  }
  head(color = '#f3c39b') { this.ball(color, [0, 1.42, 0], 0.5) }
  private face: { x: number; y: number; z: number; px: number; color: string } | null = null
  /** 도트 그림을 얼굴에 붙인다. */
  pixel(name: keyof typeof DOTS, p: V3, px: number, color?: string, flip = false, turn = 0) {
    const m = dots(name, px, color, flip)
    m.position.set(...p)
    m.rotation.y = turn
    this.group.add(m)
    return m
  }
  /** 평소의 동그란 눈. 다른 표정은 faces가 같은 자리에 만든다. */
  eyes(x: number, y: number, z: number, r = 0.075, color = INK) {
    // 픽셀 크기는 얼굴마다 하나로 맞춘다. 두 눈 사이가 넓은 얼굴일수록 크다.
    const px = x * 0.19
    this.face = { x, y, z: z + 0.05, px, color }
    this.base(() => { for (const s of [-1, 1]) this.pixel('open', [s * x, y, z + r * 0.5], Math.max(px * 0.85, r * 0.4), color, false, s * 0.2) })
  }
  /** 평소 얼굴에만 있는 것. 콧수염, 안경, 이빨처럼 다른 표정의 눈과 입을 뚫고 나오는 부품을 여기서 만든다. */
  base(work: () => void) { this.part('open', work) }
  private part(face: string, work: () => void) {
    const home = this.group
    this.group = new THREE.Group()
    this.group.userData.face = face
    this.group.visible = face === 'open'
    home.add(this.group)
    work()
    this.group = home
  }
  mouth(y: number, z: number, w = 0.13, up = true) { this.lips(up ? 'smile' : 'frown', [0, y - w * 0.6 * (up ? 1 : -1), z + 0.02], (w * 2) / 8) }
  lips(name: keyof typeof DOTS, p: V3, px: number) { this.base(() => this.pixel(name, p, px)) }
  /** 평소가 아닌 표정을 모두 만든다. 얼굴을 다 만든 뒤에 불러야 붙일 자리를 찾는다. */
  faces() {
    if (!this.face) return
    const { x, y, z, px, color } = this.face
    this.group.updateMatrixWorld(true)
    const solid: THREE.Object3D[] = this.group.children.filter((o) => !o.userData.face), ray = new THREE.Raycaster()
    /** 앞에서 똑바로 봤을 때 그 자리의 표면 */
    const front = (px: number, py: number) => { ray.set(new THREE.Vector3(px, py, 5), new THREE.Vector3(0, 0, -1)); return ray.intersectObjects(solid, true)[0]?.point.z ?? -1 }
    /** 입이 턱이나 목걸이에 파묻히지 않도록 입 넓이에서 가장 튀어나온 곳에 맞춘다. */
    const lay = (name: keyof typeof DOTS, top: number): V3 => {
      const h = DOTS[name].length * px, spots = [0, 0.25, 0.5, 0.75, 1].flatMap((k) => [-3, 0, 3].map((n) => front(n * px, top - h * k)))
      return [0, top - h / 2, Math.max(z - 0.12, ...spots) + px * 0.6]
    }
    for (const [face, [left, right, mouth]] of Object.entries(FACES)) this.part(face, () => {
      for (const [s, eye] of [[-1, left], [1, right]] as const) {
        // 눈물이 흐르는 그림은 눈이 제자리에 오게 내려 붙인다.
        const drop = eye === 'sob' ? 2 : eye === 'wet' ? 1 : 0
        this.pixel(eye, [s * x, y - drop * px, z], px, color, s > 0, s * 0.2)
      }
      this.pixel(mouth, lay(mouth, y - px * 5.5), px)
    })
    this.part('terror', () => {
      const all = this.group, pupils = new THREE.Group(), jaw = new THREE.Group()
      // 모자챙에 걸리는 얼굴은 눈썹을 뺀다.
      const brim = [4.5, 6.4, 8.5].some((n) => front(x, y + px * n) > z)
      for (const s of [-1, 1]) {
        this.group = all
        this.pixel('stare', [s * x, y, z], px, undefined, s > 0, s * 0.2)
        if (!brim) this.pixel('brow', [s * x, y + px * 6.4, z + px], px, undefined, s > 0, s * 0.2)
        this.group = pupils
        this.pixel('pupil', [s * x, y, z + px * 0.9], px, undefined, false, s * 0.2)
      }
      this.group = jaw
      this.pixel('scream', [0, 0, 0], px)
      pupils.name = 'pupils'
      pupils.userData.px = px
      jaw.name = 'jaw'
      jaw.position.set(...lay('scream', y - px * 4.6))
      all.add(pupils, jaw)
    })
  }
  dash(p: V3, w: number, rot = 0, color = INK) {
    this.plain(() => this.box(color, p, [w, 0.055, 0.055], [0, 0, rot]))
  }
}
