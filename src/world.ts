// 컨셉별 배경. 게임 중 카메라는 앞쪽(+z)에 서므로 앞에는 낮은 것만 둔다.
import * as THREE from 'three'
import { Kit } from './kit.ts'

export const FLOOR = -1.75
const PI = Math.PI
interface Look { sky: [string, string]; floor: string; plank: string; table: string; rim: string; sun: string; fill: string }
export const LOOKS: Look[] = [
  { sky: ['#3a1830', '#f08a45'], floor: '#8a4f31', plank: '#6f3c26', table: '#9a5534', rim: '#d99a55', sun: '#ffd9a8', fill: '#b06a90' },
  { sky: ['#070b22', '#23568a'], floor: '#4a5a86', plank: '#33406a', table: '#33437a', rim: '#5ee0d0', sun: '#dfeaff', fill: '#5a7ad8' },
  { sky: ['#0d0920', '#5b3480'], floor: '#4a3b52', plank: '#382c42', table: '#3c6250', rim: '#a07de0', sun: '#d8ccff', fill: '#6f50b8' },
]

/** 가운데를 도는 자리에 놓는다. 0도가 앞(+z)이다. */
function at(k: Kit, deg: number, r: number, build: (k: Kit) => void) {
  const sub = new Kit(), a = (deg * PI) / 180
  build(sub)
  sub.group.position.set(Math.sin(a) * r, FLOOR, Math.cos(a) * r)
  sub.group.rotation.y = a + PI
  k.group.add(sub.group)
}
const barrel = (k: Kit) => { k.tube('#a5683a', [0, 0.6, 0], 0.42, 0.42, 1.2); for (const y of [0.25, 0.95]) k.tube('#5b5560', [0, y, 0], 0.46, 0.46, 0.1) }
const cactus = (k: Kit) => { k.ball('#3f8f4a', [0, 1.4, 0], [0.4, 1.5, 0.4]); for (const s of [-1, 1]) { k.tube('#3f8f4a', [s * 0.5, 1.3, 0], 0.13, 0.13, 0.5, [0, 0, PI / 2]); k.ball('#3f8f4a', [s * 0.75, 1.65, 0], [0.18, 0.5, 0.18]) } }
const shelf = (k: Kit) => {
  k.box('#5a2f22', [0, 1.9, -0.2], [3.4, 3.8, 0.3])
  for (const y of [1, 2, 3]) { k.box('#8a4f31', [0, y, 0.1], [3.2, 0.12, 0.5]); ['#4caf50', '#f2a02e', '#d63a34', '#5aa9e6', '#8e5bd0'].forEach((c, i) => { k.tube(c, [-1.2 + i * 0.6, y + 0.32, 0.12], 0.13, 0.15, 0.5); k.tube(c, [-1.2 + i * 0.6, y + 0.67, 0.12], 0.05, 0.06, 0.22) }) }
}
const wagon = (k: Kit) => { for (const s of [-1, 1]) { k.ring('#a5683a', [s * 0.9, 0.9, 0], 0.8, 0.09); for (let i = 0; i < 4; i++) k.box('#a5683a', [s * 0.9, 0.9, 0], [1.6, 0.09, 0.09], [0, 0, i * PI / 4]) } }
const consoleBox = (k: Kit) => { k.box('#3d4a78', [0, 0.7, 0], [1.9, 1.4, 0.8]); k.box('#1d2a44', [0, 1.75, 0], [1.7, 0.9, 0.2], [-0.25, 0, 0]); k.lit(() => { ['#5ef0ff', '#ff5fa2', '#ffd23a', '#7ed957'].forEach((c, i) => { k.box(c, [-0.55 + i * 0.36, 1.6 + (i % 2) * 0.25, 0.14 - (i % 2) * 0.06], [0.24, 0.12, 0.05]); k.ball(c, [-0.6 + i * 0.4, 1, 0.41], 0.07) }) }) }
const capsule = (k: Kit) => { k.tube('#e8f0ff', [0, 1.5, 0], 0.7, 0.7, 2.4); k.ball('#e8f0ff', [0, 2.7, 0], [0.7, 0.45, 0.7]); k.tube('#3d4a78', [0, 0.15, 0], 0.9, 0.9, 0.3); k.lit(() => k.ball('#5ee0d0', [0, 1.8, 0.5], [0.36, 0.5, 0.25])) }
const crate = (k: Kit) => { k.box('#5a6ba0', [0, 0.45, 0], [0.9, 0.9, 0.9]); k.lit(() => k.box('#ffd23a', [0, 0.45, 0.44], [0.5, 0.1, 0.06])) }
const grave = (k: Kit) => { k.box('#8a8798', [0, 0.55, 0], [0.8, 1.1, 0.25], [0, 0, 0.08]); k.tube('#8a8798', [-0.08, 1.1, 0], 0.4, 0.4, 0.25, [PI / 2, 0, 0.08]); k.dash([-0.06, 0.95, 0.14], 0.4); k.dash([-0.06, 0.85, 0.14], 0.5, PI / 2) }
const tree = (k: Kit) => { const c = '#2b2136'; k.tube(c, [0, 1.6, 0], 0.16, 0.4, 3.2, [0, 0, 0.06]); for (const [x, y, r] of [[0.6, 2.6, -0.9], [-0.7, 3, 0.8], [0.35, 3.6, -0.5], [-0.5, 2.1, 1.1]]) k.tube(c, [x, y, 0], 0.03, 0.12, 1.5, [0, 0, r]) }
const candles = (k: Kit) => { for (const [x, h] of [[-0.35, 0.7], [0, 1.1], [0.35, 0.5]]) { k.tube('#efe6d0', [x, h / 2, 0], 0.13, 0.15, h); k.lit(() => k.ball('#ffb23a', [x, h + 0.16, 0], [0.07, 0.15, 0.07])) } }
const bookcase = (k: Kit) => { k.box('#3a2338', [0, 1.8, -0.2], [2.6, 3.6, 0.4]); for (const y of [0.7, 1.7, 2.7]) for (let i = 0; i < 7; i++) k.box(['#c9283e', '#5fa86a', '#8d4fd6', '#c9a04a'][(i + Math.round(y)) % 4], [-0.95 + i * 0.32, y, 0.1], [0.24, 0.6 + (i % 3) * 0.08, 0.4]) }

export function buildWorld(theme: number): THREE.Group {
  const k = new Kit(), look = LOOKS[theme]
  k.line = false
  k.tube(look.floor, [0, FLOOR - 0.2, 0], 13, 13.4, 0.4, undefined, 64)
  k.group.children[0].castShadow = false
  if (theme === 1) for (const r of [5.4, 9.2]) k.ring(look.plank, [0, FLOOR, 0], r, 0.07, [PI / 2, 0, 0])
  else for (let i = -8; i <= 8; i++) k.box(look.plank, [i * 1.4, FLOOR, 0], [0.07, 0.03, 2 * Math.sqrt(Math.max(1, 160 - (i * 1.4) ** 2))])
  k.line = true
  k.tube(look.rim, [0, -0.17, 0], 3.05, 3.05, 0.26, undefined, 64)
  k.tube(look.table, [0, -0.1, 0], 2.86, 2.86, 0.2, undefined, 64)
  k.tube(look.plank, [0, -0.95, 0], 0.5, 0.95, 1.5)
  const sets: [number, number, (k: Kit) => void][][] = [
    [[180, 9, shelf], [155, 9.4, barrel], [205, 9.4, barrel], [135, 9.5, wagon], [228, 9.5, cactus], [100, 9.8, cactus], [262, 9.6, barrel], [20, 10.5, barrel], [335, 10.5, barrel]],
    [[180, 9.2, consoleBox], [150, 9.4, capsule], [210, 9.4, capsule], [165, 9.6, crate], [125, 9.6, consoleBox], [235, 9.6, consoleBox], [95, 9.8, crate], [265, 9.8, capsule], [20, 10.5, crate], [335, 10.5, crate]],
    [[180, 9.2, bookcase], [158, 9, candles], [202, 9, candles], [135, 9.7, tree], [225, 9.7, tree], [110, 9.5, grave], [250, 9.5, grave], [90, 10, candles], [272, 9.8, grave], [18, 10.5, grave], [338, 10.5, candles]],
  ]
  for (const [deg, r, build] of sets[theme]) at(k, deg, r, build)
  k.lit(() => {
    // 해, 고리 행성, 달
    if (theme === 0) k.ball('#ffd98a', [-9, 4.5, -34], 6)
    if (theme === 1) { k.ball('#ff9f6b', [-13, 9, -34], 4.6); k.ring('#ffe2b8', [-13, 9, -34], 7, 0.35, [1.25, 0.3, 0]) }
    if (theme === 2) k.ball('#fff3c9', [11, 11, -34], 4)
    if (theme > 0) for (let i = 0; i < 90; i++) { const a = i * 2.4, y = 2 + ((i * 37) % 60) / 2; k.ball('#ffffff', [Math.sin(a) * 42, y, Math.cos(a) * 42], i % 5 ? 0.1 : 0.2) }
  })
  return k.group
}
