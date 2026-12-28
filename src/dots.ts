// 도트로 찍은 얼굴 그림. 픽셀 하나가 작은 블록 하나라서 옆에서 봐도 두께가 보인다.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/** 왼쪽 눈 기준. 오른쪽 눈은 뒤집어 쓴다. #은 눈 색, 나머지는 INKS의 색, 점은 빈칸 */
export const DOTS = {
  open: ['.###.', '#ww##', '#ww##', '#####', '#####', '.###.'],
  out: ['##...##', '###.###', '.#####.', '..###..', '.#####.', '###.###', '##...##'],
  wince: ['##.....', '####...', '..####.', '....###', '..####.', '####...', '##.....'],
  // 겁에 질린 얼굴. 핏발 선 흰자, 퀭한 눈가, 비명 지르는 입
  stare: ['..kkkkk..', '.kwwwwwk.', 'kwwwwwwwk', 'krrwwwwwk', 'kwwrwwwwk', 'kwwwwwwwk', 'krrwwwwwk', 'pkwwwwwkp', '.pkkkkkp.', '..ppppp..'],
  pupil: ['kk', 'kk'],
  brow: ['......kkk', '...kkkkkk', 'kkkkkk...', 'kkk......'],
  scream: ['..kkkkk..', '.kwwwwwk.', 'kkwdwdwkk', 'kdddddddk', 'kdddddddk', 'kdddddddk', 'kddtttddk', 'kdtttttdk', '.kdtttdk.', '..kkkkk..'],
  smile: ['k.......k', '.k.....k.', '..kkkkk..'],
  frown: ['..kkkkk..', '.k.....k.', 'k.......k'],
  // 저마다 다른 입
  ooh: ['.kkk.', 'kkkkk', 'kkkkk', 'kkkkk', 'kkkkk', '.kkk.'],
  laugh: ['kkkkkkkkk', 'kdddddddk', '.kdtttdk.', '..kkkkk..'],
  ring: ['.ddd.', 'd...d', 'd...d', '.ddd.'],
  n0: ['###', '#.#', '#.#', '#.#', '###'],
  n1: ['.#.', '##.', '.#.', '.#.', '###'],
  n2: ['###', '..#', '###', '#..', '###'],
  n3: ['###', '..#', '.##', '..#', '###'],
  crown: ['k..k..k', 'kk.k.kk', 'kkkkkkk', 'kkkkkkk', '.......', 'kkkkkkk'],
  skull: ['.kkkkk.', 'kkkkkkk', 'k..k..k', 'kkkkkkk', '.kk.kk.', '.k.k.k.'],
  lantern: ['y.........y', 'yy.......yy', '.yyyyyyyyy.', '..yy.y.yy..', '...y...y...'],
}
const INKS: Record<string, string> = { k: '#14101c', w: '#f4f1fa', r: '#e0404a', p: '#5a3a66', d: '#8a1226', t: '#ff7f8e', y: '#ffe14d' }
const skin = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })
const made = new Map<string, THREE.BufferGeometry>()

/** px는 픽셀 하나의 크기. 그림의 가운데가 원점이다. */
export function dots(name: keyof typeof DOTS, px: number, color = INKS.k, flip = false) {
  const key = name + color + flip
  let g = made.get(key)
  if (!g) {
    const rows = DOTS[name], w = rows[0].length, tint = new THREE.Color(), cells: THREE.BufferGeometry[] = []
    rows.forEach((row, y) => [...row].forEach((c, x) => {
      if (c === '.') return
      const cell = new THREE.BoxGeometry(1, 1, 0.9).translate((flip ? w - 1 - x : x) - (w - 1) / 2, (rows.length - 1) / 2 - y, 0)
      tint.set(c === '#' ? color : INKS[c])
      cell.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: 24 }, () => [tint.r, tint.g, tint.b]).flat(), 3))
      cells.push(cell)
    }))
    made.set(key, g = mergeGeometries(cells))
    cells.forEach((c) => c.dispose())
  }
  const m = new THREE.Mesh(g, skin)
  m.scale.setScalar(px)
  return m
}
