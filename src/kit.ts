// 3D 모양을 만드는 도구. 같은 모양과 색은 돌려쓴다.
import * as THREE from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { EYE, clay, grim, type Grain } from './surface.ts'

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
  private face: { x: number; y: number; z: number; r: number } | null = null
  /** 평소엔 동그란 눈, 방아쇠를 당길 때는 > <, 탈락하면 X. 안경처럼 눈을 가리는 게 있으면 mark에 그 위에 그릴 색을 준다. */
  eyes(x: number, y: number, z: number, r = 0.075, color = INK, mark = '') {
    this.face = { x, y, z: mark ? z + 0.08 : z, r }
    const open = new THREE.Group(), out = new THREE.Group(), wince = new THREE.Group(), home = this.group
    open.name = 'open'
    out.name = 'out'
    wince.name = 'wince'
    out.visible = wince.visible = false
    const ink = mark || color, front = z + (mark ? 0.11 : 0.03)
    this.line = false
    for (const s of [-1, 1]) {
      this.group = open
      this.glow = color !== INK
      this.ball(color, [s * x, y, z], [r, r * 1.25, r * 0.7])
      this.glow = true
      this.ball('#ffffff', [s * x + r * 0.3, y + r * 0.45, z + r * 0.6], r * 0.32)
      this.group = out
      for (const t of [-1, 1]) this.box(ink, [s * x, y, front], [0.24, 0.06, 0.06], [0, 0, (t * Math.PI) / 4])
      this.group = wince
      for (const t of [-1, 1]) this.box(ink, [s * x, y + t * 0.058, front + 0.01], [0.25, 0.065, 0.065], [0, 0, s * t * 0.55])
    }
    this.glow = false
    this.line = true
    this.group = home
    home.add(open, out, wince)
  }
  mouth(y: number, z: number, w = 0.13, up = true) {
    this.plain(() => { this.ring(INK, [0, y, z], w, 0.025, [0, 0, up ? Math.PI : 0], Math.PI).name = 'smile' })
  }
  /** 겁에 질린 얼굴. 눈을 부릅뜨고 비명을 지른다. 얼굴을 다 만든 뒤에 불러야 입을 붙일 자리를 찾는다. */
  terror() {
    if (!this.face) return
    const { x, y, z, r } = this.face, home = this.group, all = new THREE.Group(), pupils = new THREE.Group(), jaw = new THREE.Group()
    const R = Math.min(x * 0.94, Math.max(0.155, r * 1.9)), my = y - R - 0.15
    // 앞에서 똑바로 봤을 때 입이 놓일 표면
    home.updateMatrixWorld(true)
    const hit = new THREE.Raycaster(new THREE.Vector3(0, my, 5), new THREE.Vector3(0, 0, -1)).intersectObject(home, true)[0]
    this.group = all
    for (const s of [-1, 1]) {
      this.ball('#4a2f4f', [s * x, y - R * 0.16, z - 0.035], [R * 1.12, R * 1.22, R * 0.5]) // 퀭한 눈가
      this.ball(EYE, [s * x, y, z], [R, R * 1.15, R * 0.62])
      for (const [a, b] of [[0.62, 0.35], [0.68, -0.3], [0.5, -0.62]]) this.box('#e0404a', [s * (x + R * a), y + R * b, z + R * 0.42], [R * 0.4, 0.012, 0.02], [0, s * 0.7, s * b * 0.9]) // 핏발
      this.box(INK, [s * x, y + R + 0.03, z + 0.06], [R * 1.5, 0.055, 0.055], [0, 0, s * -0.42])
      this.group = pupils
      this.ball(INK, [s * x, y, z + R * 0.6], [0.036, 0.042, 0.02])
      this.group = all
    }
    this.group = jaw
    this.ball(INK, [0, 0, 0], [0.155, 0.2, 0.07])
    this.ball('#8a1226', [0, -0.03, 0.025], [0.115, 0.145, 0.06])
    this.ball('#ff7f8e', [0, -0.11, 0.05], [0.075, 0.045, 0.045])
    this.box('#ffffff', [0, 0.115, 0.06], [0.17, 0.045, 0.03])
    this.group = home
    all.name = 'terror'
    pupils.name = 'pupils'
    jaw.name = 'jaw'
    jaw.position.set(0, my, Math.max(z - 0.12, hit?.point.z ?? z))
    all.visible = false
    all.add(pupils, jaw)
    home.add(all)
  }
  dash(p: V3, w: number, rot = 0, color = INK) {
    this.plain(() => this.box(color, p, [w, 0.055, 0.055], [0, 0, rot]))
  }
}
