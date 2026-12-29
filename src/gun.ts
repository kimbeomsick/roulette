// assets의 RetroWeaponPack 총을 불러와 이 게임의 재질과 크기로 맞춘다.
import * as THREE from 'three'
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { outline, sealed } from './kit.ts'

/** 방장이 고르는 총. turn은 총구를 +z로 돌리는 각도, size는 총 길이. 파일이 없는 리볼버는 여기서 직접 만든다. */
export const GUNS = [
  { name: '리볼버', file: '', turn: 0, size: 0 },
  { name: '권총', file: 'pistol', turn: -Math.PI / 2, size: 1.6 },
  { name: '기관단총', file: 'smg', turn: -Math.PI / 2, size: 2.2 },
  { name: '산탄총', file: 'shotgun', turn: Math.PI / 2, size: 2.7 },
]
/** 총구 위치 */
export const MUZZLE = new THREE.Vector3(0, 0.1, 1)
/** 효과가 걸리면 이 외곽선이 그 색으로 나타난다. */
export const gunLine = outline('#14101c', 0.03)

/** 리볼버. 돌아가는 탄창은 Drum, 뒤로 젖혀지는 공이치기는 Hammer라는 이름으로 찾는다. */
function revolver() {
  const mat = (color: string, metalness: number, roughness: number) => new THREE.MeshStandardMaterial({ color, metalness, roughness, fog: false })
  const steel = mat('#aeb8c8', 0.5, 0.34), dark = mat('#2c303c', 0.4, 0.5), wood = mat('#8a4a26', 0, 0.6), brass = mat('#e8b23a', 0.5, 0.35)
  const out = new THREE.Group(), drum = new THREE.Group(), hammer = new THREE.Group()
  const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rx = 0, to = out, line = true) => {
    const o = new THREE.Mesh(g, m)
    o.position.set(x, y, z)
    o.rotation.x = rx
    o.castShadow = true
    if (line) o.add(new THREE.Mesh(sealed(g), gunLine))
    to.add(o)
    return o
  }
  const box = (x: number, y: number, z: number) => new RoundedBoxGeometry(x, y, z, 2, Math.min(x, y, z) * 0.25), tube = (r: number, h: number, n = 20) => new THREE.CylinderGeometry(r, r, h, n)
  const flat = Math.PI / 2
  // 총열
  add(tube(0.08, 0.8), steel, 0, 0.1, 0.6, flat)
  add(tube(0.045, 0.02), dark, 0, 0.1, 1, flat, out, false)
  add(box(0.07, 0.06, 0.78), steel, 0, 0.195, 0.6)
  add(box(0.09, 0.11, 0.6), steel, 0, -0.01, 0.52)
  add(box(0.03, 0.08, 0.13), dark, 0, 0.25, 0.88)
  // 탄창을 감싸는 틀
  add(box(0.12, 0.06, 0.56), steel, 0, 0.235, -0.01)
  add(box(0.13, 0.08, 0.56), steel, 0, -0.18, -0.01)
  add(box(0.15, 0.44, 0.07), steel, 0, 0.03, 0.235)
  add(box(0.16, 0.44, 0.17), steel, 0, 0.03, -0.3)
  // 여섯 발짜리 탄창
  drum.name = 'Drum'
  drum.position.set(0, 0.025, -0.01)
  add(tube(0.175, 0.36, 30), steel, 0, 0, 0, flat, drum)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, b = a + Math.PI / 6
    add(new THREE.CapsuleGeometry(0.034, 0.2, 4, 10), dark, Math.sin(b) * 0.17, Math.cos(b) * 0.17, 0.05, flat, drum, false)
    add(tube(0.043, 0.03, 14), brass, Math.sin(a) * 0.105, Math.cos(a) * 0.105, -0.185, flat, drum, false)
  }
  // 공이치기, 방아쇠, 손잡이
  hammer.name = 'Hammer'
  hammer.position.set(0, 0.12, -0.36)
  add(box(0.06, 0.24, 0.07), dark, 0, 0.09, -0.02, 0, hammer)
  add(box(0.08, 0.05, 0.13), dark, 0, 0.19, -0.07, -0.3, hammer)
  add(new THREE.TorusGeometry(0.115, 0.022, 8, 24), steel, 0, -0.29, 0).rotation.y = flat
  add(box(0.035, 0.15, 0.04), dark, 0, -0.27, -0.01, -0.3)
  add(box(0.15, 0.5, 0.23), wood, 0, -0.32, -0.45, 0.42)
  add(box(0.17, 0.12, 0.27), wood, 0, -0.54, -0.55, 0.42)
  out.add(drum, hammer)
  return out
}
async function build(kind: number): Promise<THREE.Group> {
  const { file, turn, size } = GUNS[kind]
  if (!file) return revolver()
  const [src, map] = await Promise.all([
    new FBXLoader().loadAsync(`models/${file}.fbx`),
    new THREE.TextureLoader().loadAsync(`models/${file}.png`),
  ])
  map.colorSpace = THREE.SRGBColorSpace
  map.magFilter = THREE.NearestFilter
  // 원본 그림이 어두워서 밝게 올린다.
  const metal = { metalness: 0.45, roughness: 0.42, fog: false }
  const skin = new THREE.MeshStandardMaterial({ ...metal, map, color: new THREE.Color(2.6, 2.6, 2.7) }), shell = new THREE.MeshStandardMaterial({ ...metal, color: '#d63a34' })
  src.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(src, true), len = box.max.x - box.min.x, s = size / len
  const fit = new THREE.Matrix4().makeRotationY(turn).scale(new THREE.Vector3(s, s, s))
  const end = box.clone().applyMatrix4(fit)
  fit.premultiply(new THREE.Matrix4().makeTranslation(-(end.min.x + end.max.x) / 2, 0.24 - end.max.y, MUZZLE.z - end.max.z))

  const out = new THREE.Group(), p = new THREE.Vector3()
  src.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    // 뼈대가 필요 없으므로 지금 자세 그대로 굳힌다.
    const g = (o.geometry as THREE.BufferGeometry).clone(), pos = g.attributes.position
    for (let i = 0; i < pos.count; i++) {
      o.getVertexPosition(i, p).applyMatrix4(o.matrixWorld).applyMatrix4(fit)
      pos.setXYZ(i, p.x, p.y, p.z)
    }
    g.computeVertexNormals()
    const m = new THREE.Mesh(g, Array.isArray(o.material) ? o.material.map((_, i) => (i ? shell : skin)) : skin)
    m.name = o.name
    m.castShadow = true
    m.add(new THREE.Mesh(sealed(g), gunLine))
    out.add(m)
  })
  return out
}
const made = new Map<number, Promise<THREE.Group>>()
export function loadGun(kind: number) {
  if (!made.has(kind)) made.set(kind, build(kind))
  return made.get(kind)!
}
