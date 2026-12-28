// 컨셉별 배경. 게임 중 카메라는 앞쪽(+z)에 서므로 앞에는 낮은 것만 둔다.
import * as THREE from 'three'
import { Kit } from './kit.ts'
import { grim, type Grain } from './surface.ts'

export const FLOOR = -1.75
const PI = Math.PI
/** 테이블 위 전등이 달린 높이 */
export const LAMP_Y = 6.6
const WALL_R = 12.6
/** glows는 구석을 물들이는 빛 [색, x, y, z] */
interface Look { sky: [string, string]; fog: string; grain: Grain; floor: string; plank: string; table: string; rim: string; wall: string; tall: number; sun: string; fill: string; glows: [string, number, number, number][] }
export const LOOKS: Look[] = [
  { sky: ['#050304', '#1c0d0a'], fog: '#120907', grain: 'wood', floor: '#7d5a42', plank: '#4a3022', table: '#8f5f40', rim: '#a87448', wall: '#6e4a36', tall: 9, sun: '#ffdcb4', fill: '#8a5a58', glows: [['#ff6a2a', -8, 2.6, -8], ['#ff8a3a', 8, 2.6, -8]] },
  { sky: ['#010308', '#0a1a26'], fog: '#050d14', grain: 'metal', floor: '#66727c', plank: '#39444e', table: '#66788a', rim: '#7fa8a6', wall: '#56646e', tall: 5, sun: '#dcefff', fill: '#4f7a94', glows: [['#2ae0c0', -8, 2, -8], ['#ff3a3a', 8, 2, -8]] },
  { sky: ['#030208', '#1a1430'], fog: '#0b0916', grain: 'stone', floor: '#6a6672', plank: '#3c3448', table: '#5c6e60', rim: '#8a78a8', wall: '#5c5866', tall: 4, sun: '#e6dcff', fill: '#6a5a9c', glows: [['#ff9a3a', -6, 0.5, -8], ['#6affa0', 8, 1, -7]] },
]

/** 가운데를 도는 자리에 놓는다. 0도가 앞(+z)이다. */
function at(k: Kit, deg: number, r: number, build: (k: Kit) => void) {
  const sub = new Kit(), a = (deg * PI) / 180
  sub.grain = k.grain
  build(sub)
  sub.group.position.set(Math.sin(a) * r, FLOOR, Math.cos(a) * r)
  sub.group.rotation.y = a + PI
  k.group.add(sub.group)
}
const barrel = (k: Kit) => { k.tube('#a5683a', [0, 0.6, 0], 0.42, 0.42, 1.2); for (const y of [0.25, 0.95]) k.tube('#5b5560', [0, y, 0], 0.46, 0.46, 0.1) }
const cactus = (k: Kit) => { k.grain = 'dirt'; k.ball('#3f8f4a', [0, 1.4, 0], [0.4, 1.5, 0.4]); for (const s of [-1, 1]) { k.tube('#3f8f4a', [s * 0.5, 1.3, 0], 0.13, 0.13, 0.5, [0, 0, PI / 2]); k.ball('#3f8f4a', [s * 0.75, 1.65, 0], [0.18, 0.5, 0.18]) } }
const shelf = (k: Kit) => {
  k.box('#5a2f22', [0, 1.9, -0.2], [3.4, 3.8, 0.3])
  for (const y of [1, 2, 3]) { k.grain = 'wood'; k.box('#8a4f31', [0, y, 0.1], [3.2, 0.12, 0.5]); k.grain = 'dirt'; ['#4caf50', '#f2a02e', '#d63a34', '#5aa9e6', '#8e5bd0'].forEach((c, i) => { k.tube(c, [-1.2 + i * 0.6, y + 0.32, 0.12], 0.13, 0.15, 0.5); k.tube(c, [-1.2 + i * 0.6, y + 0.67, 0.12], 0.05, 0.06, 0.22) }) }
}
const wagon = (k: Kit) => { for (const s of [-1, 1]) { k.ring('#a5683a', [s * 0.9, 0.9, 0], 0.8, 0.09); for (let i = 0; i < 4; i++) k.box('#a5683a', [s * 0.9, 0.9, 0], [1.6, 0.09, 0.09], [0, 0, i * PI / 4]) } }
const consoleBox = (k: Kit) => { k.box('#3d4a78', [0, 0.7, 0], [1.9, 1.4, 0.8]); k.box('#1d2a44', [0, 1.75, 0], [1.7, 0.9, 0.2], [-0.25, 0, 0]); k.lit(() => { ['#5ef0ff', '#ff5fa2', '#ffd23a', '#7ed957'].forEach((c, i) => { k.box(c, [-0.55 + i * 0.36, 1.6 + (i % 2) * 0.25, 0.14 - (i % 2) * 0.06], [0.24, 0.12, 0.05]); k.ball(c, [-0.6 + i * 0.4, 1, 0.41], 0.07) }) }) }
const capsule = (k: Kit) => { k.tube('#e8f0ff', [0, 1.5, 0], 0.7, 0.7, 2.4); k.ball('#e8f0ff', [0, 2.7, 0], [0.7, 0.45, 0.7]); k.tube('#3d4a78', [0, 0.15, 0], 0.9, 0.9, 0.3); k.lit(() => k.ball('#5ee0d0', [0, 1.8, 0.5], [0.36, 0.5, 0.25])) }
const crate = (k: Kit) => { k.box('#5a6ba0', [0, 0.45, 0], [0.9, 0.9, 0.9]); k.lit(() => k.box('#ffd23a', [0, 0.45, 0.44], [0.5, 0.1, 0.06])) }
const grave = (k: Kit) => { k.box('#8a8798', [0, 0.55, 0], [0.8, 1.1, 0.25], [0, 0, 0.08]); k.tube('#8a8798', [-0.08, 1.1, 0], 0.4, 0.4, 0.25, [PI / 2, 0, 0.08]); k.dash([-0.06, 0.95, 0.14], 0.4); k.dash([-0.06, 0.85, 0.14], 0.5, PI / 2) }
const tree = (k: Kit) => { k.grain = 'dirt'; const c = '#2b2136'; k.tube(c, [0, 1.6, 0], 0.16, 0.4, 3.2, [0, 0, 0.06]); for (const [x, y, r] of [[0.6, 2.6, -0.9], [-0.7, 3, 0.8], [0.35, 3.6, -0.5], [-0.5, 2.1, 1.1]]) k.tube(c, [x, y, 0], 0.03, 0.12, 1.5, [0, 0, r]) }
const candles = (k: Kit) => { k.grain = 'dirt'; for (const [x, h] of [[-0.35, 0.7], [0, 1.1], [0.35, 0.5]]) { k.tube('#efe6d0', [x, h / 2, 0], 0.13, 0.15, h); k.lit(() => k.ball('#ffb23a', [x, h + 0.16, 0], [0.07, 0.15, 0.07])) } }
const bookcase = (k: Kit) => { k.grain = 'wood'; k.box('#3a2338', [0, 1.8, -0.2], [2.6, 3.6, 0.4]); k.grain = 'dirt'; for (const y of [0.7, 1.7, 2.7]) for (let i = 0; i < 7; i++) k.box(['#c9283e', '#5fa86a', '#8d4fd6', '#c9a04a'][(i + Math.round(y)) % 4], [-0.95 + i * 0.32, y, 0.1], [0.24, 0.6 + (i % 3) * 0.08, 0.4]) }

type Spot = [number, number, (k: Kit) => void]
/** 벽에 난 창. 밖의 빛이 창살 사이로 비친다. */
const window = (light: string, frame: string) => (k: Kit) => {
  k.lit(() => k.box(light, [0, 4.2, 0], [1.7, 2.5, 0.06]))
  for (const x of [-0.95, 0, 0.95]) k.box(frame, [x, 4.2, 0.08], [x ? 0.22 : 0.1, 2.9, 0.16])
  for (const y of [2.85, 4.2, 5.55]) k.box(frame, [0, y, 0.1], [2.2, y === 4.2 ? 0.1 : 0.24, 0.18])
}
/** 깜박이는 표시등이 달린 배관 */
const pipes = (k: Kit) => { for (const x of [-0.5, 0, 0.45]) k.tube('#6d5a50', [x, 2.4, 0], 0.14, 0.14, 4.8); k.box('#3a444c', [0, 2.2, 0.15], [1.5, 0.8, 0.3]); k.lit(() => k.box('#ff3a3a', [0.4, 2.3, 0.32], [0.24, 0.14, 0.04])) }
const fence = (k: Kit) => { k.grain = 'dirt'; for (let i = -3; i <= 3; i++) { k.tube('#2a2630', [i * 0.4, 1.1, 0], 0.05, 0.05, 2.2); k.tube('#2a2630', [i * 0.4, 2.35, 0], 0, 0.1, 0.3) } for (const y of [0.5, 1.8]) k.box('#2a2630', [0, y, 0], [2.9, 0.1, 0.08]) }

/** 전등과 그 아래로 퍼지는 빛줄기, 떠다니는 먼지 */
function lamp(group: THREE.Group, look: Look) {
  const k = new Kit()
  k.grain = 'metal'
  k.tube('#2a2624', [0, LAMP_Y + 2.6, 0], 0.03, 0.03, 4.6)
  k.tube('#4a5048', [0, LAMP_Y + 0.15, 0], 0.16, 0.85, 0.5, undefined, 12)
  k.lit(() => k.ball(look.sun, [0, LAMP_Y - 0.12, 0], 0.24))
  k.group.children.forEach((o) => { o.castShadow = false })
  const tall = LAMP_Y - 0.1, beam = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 5, tall, 40, 1, true), new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(look.sun) } },
    vertexShader: 'varying float vUp; varying vec3 vN; varying vec3 vE; void main() { vUp = uv.y; vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vE = -p.xyz; gl_Position = projectionMatrix * p; }',
    // 원뿔 가장자리는 옅게 해서 빛줄기의 테두리가 보이지 않는다.
    fragmentShader: 'uniform vec3 color; varying float vUp; varying vec3 vN; varying vec3 vE; void main() { float e = abs(dot(normalize(vN), normalize(vE))); gl_FragColor = vec4(color, 0.13 * vUp * vUp * e * e); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide,
  }))
  beam.position.y = tall / 2
  const spots = Array.from({ length: 160 }, (_, i) => { const a = i * 2.4, r = 1 + ((i * 53) % 90) / 11; return [Math.sin(a) * r, -1 + ((i * 29) % 70) / 10, Math.cos(a) * r] }).flat()
  const dust = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(spots, 3)), new THREE.PointsMaterial({ color: look.sun, size: 0.035, transparent: true, opacity: 0.4, depthWrite: false }))
  dust.name = 'dust'
  group.add(k.group, beam, dust)
}

export function buildWorld(theme: number): THREE.Group {
  const k = new Kit(), look = LOOKS[theme]
  k.grain = look.grain
  k.tube(look.floor, [0, FLOOR - 0.2, 0], 13, 13.4, 0.4, undefined, 64)
  k.group.children[0].castShadow = false
  if (theme === 1) for (const r of [5.4, 9.2]) k.ring(look.plank, [0, FLOOR, 0], r, 0.07, [PI / 2, 0, 0])
  else for (let i = -8; i <= 8; i++) k.box(look.plank, [i * 1.4, FLOOR, 0], [0.07, 0.03, 2 * Math.sqrt(Math.max(1, 160 - (i * 1.4) ** 2))])
  // 카메라 앞을 막지 않게 안쪽 면만 보이는 벽
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(WALL_R, WALL_R, look.tall, 16, 1, true), grim(look.wall, look.grain, true, THREE.BackSide))
  wall.position.y = FLOOR + look.tall / 2
  k.group.add(wall)
  lamp(k.group, look)
  // 테이블은 위에 놓인 돌림판과 어긋나 보이지 않게 떨지 않는다.
  k.wobble = false
  k.tube(look.rim, [0, -0.17, 0], 3.05, 3.05, 0.26, undefined, 64)
  k.tube(look.table, [0, -0.1, 0], 2.86, 2.86, 0.2, undefined, 64)
  k.tube(look.plank, [0, -0.95, 0], 0.5, 0.95, 1.5)
  k.wobble = true
  const sets: Spot[][] = [
    [[180, 9, shelf], [155, 9.4, barrel], [205, 9.4, barrel], [135, 9.5, wagon], [228, 9.5, cactus], [100, 9.8, cactus], [262, 9.6, barrel], ...[150, 210, 118, 242].map((d): Spot => [d, 12.3, window('#c8481c', '#3a241a')]), [20, 10.5, barrel], [335, 10.5, barrel]],
    [[180, 9.2, consoleBox], [150, 9.4, capsule], [210, 9.4, capsule], [165, 9.6, crate], [125, 9.6, consoleBox], [235, 9.6, consoleBox], [95, 9.8, crate], [265, 9.8, capsule], ...[140, 172, 196, 222, 255].map((d): Spot => [d, 12, pipes]), [20, 10.5, crate], [335, 10.5, crate]],
    [[180, 9.2, bookcase], [158, 9, candles], [202, 9, candles], [135, 9.7, tree], [225, 9.7, tree], [110, 9.5, grave], [250, 9.5, grave], [90, 10, candles], [272, 9.8, grave], ...[122, 147, 213, 238].map((d): Spot => [d, 11.4, fence]), [18, 10.5, grave], [338, 10.5, candles]],
  ]
  for (const [deg, r, build] of sets[theme]) at(k, deg, r, build)
  k.lit(() => {
    // 고리 행성, 달
    if (theme === 1) { k.ball('#8a3a2a', [-13, 9, -34], 4.6); k.ring('#a08a70', [-13, 9, -34], 7, 0.35, [1.25, 0.3, 0]) }
    if (theme === 2) k.ball('#d8d0b0', [11, 11, -34], 4)
    if (theme > 0) for (let i = 0; i < 90; i++) { const a = i * 2.4, y = 2 + ((i * 37) % 60) / 2; k.ball('#ffffff', [Math.sin(a) * 42, y, Math.cos(a) * 42], i % 5 ? 0.1 : 0.2) }
  })
  return k.group
}
