// assets의 RetroWeaponPack 총을 불러와 이 게임의 재질과 크기로 맞춘다.
import * as THREE from 'three'
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js'
import { outline, sealed } from './kit.ts'

/** 컨셉별 총. turn은 총구를 +z로 돌리는 각도, size는 총 길이 */
const GUNS = [
  { file: 'pistol', turn: -Math.PI / 2, size: 1.6 },
  { file: 'smg', turn: -Math.PI / 2, size: 2.2 },
  { file: 'shotgun', turn: Math.PI / 2, size: 2.7 },
]
/** 총구 위치 */
export const MUZZLE = new THREE.Vector3(0, 0.1, 1)
/** 효과가 걸리면 이 외곽선이 그 색으로 나타난다. */
export const gunLine = outline('#14101c', 0.03)

async function build(theme: number): Promise<THREE.Group> {
  const { file, turn, size } = GUNS[theme]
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
export function loadGun(theme: number) {
  if (!made.has(theme)) made.set(theme, build(theme))
  return made.get(theme)!
}
