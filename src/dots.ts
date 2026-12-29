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
  // 아픈 얼굴. 우는 눈, 도는 눈, 처진 눈은 Tiny RPG - Emoji Pack I(tiopalada, CC0)의 그림을 옮겨 고쳤다.
  // https://opengameart.org/content/tiny-rpg-emoji-pack-i
  sob: ['....##.', '.###...', '.......', '#...##.', 'b###...', 'bb.....', 'bc.....', 'cc.....', 'cb.....', 'bb.....', 'bc.....'],
  dizzy: ['...###..', '..#...#.', '#.#.##.#', '#.#..#.#', '#..##..#', '##....#.', '..####..'],
  droop: ['....###', '.####..', '.......', '..#####', '...###.'],
  wet: ['..kkkk..', '.kwwwwk.', 'kwkkkwwk', 'kwkwkkwk', 'kwkkkkwk', 'kbwkkwbk', '.kbccbk.', '..kkkk..', '...cc...', '...bb...'],
  puffed: ['.ppppp.', 'ppppppp', 'pkkkkkp', 'ppppppp', '.ppppp.'],
  grit: ['kkkkkkkkk', 'kwwkwkwwk', 'kkkkkkkkk', 'kwwkwkwwk', 'kkkkkkkkk'],
  wobble: ['.kk...kk.', 'k..k.k..k', '....k....'],
  bawl: ['..kkkkk..', '.kdddddk.', 'kdddddddk', 'kddtttddk', 'kkkkkkkkk'],
  bleed: ['kkkkkkkkk', 'kwwkwkwwk', 'kkkkkkkkk', 'kwwkwkwwk', 'kkkkkkkkk', '......rr.', '......r..', '......r..'],
  tongue: ['kkkkkkkkk', '....ktttk', '....ktttk', '.....kkk.'],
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
type Dot = keyof typeof DOTS
/** 평소가 아닌 얼굴 [왼눈, 오른눈, 입]. 겁에 질린 얼굴(terror)은 움직이는 부분이 있어서 kit에서 따로 만든다. */
export const FACES: Record<string, [Dot, Dot, Dot]> = {
  wince: ['wince', 'wince', 'grit'], out: ['out', 'out', 'tongue'],
  sting1: ['droop', 'droop', 'wobble'], sting2: ['wince', 'droop', 'wobble'],
  tears1: ['wet', 'wet', 'frown'], tears2: ['wince', 'wet', 'grit'],
  agony1: ['sob', 'sob', 'bawl'], agony2: ['dizzy', 'dizzy', 'bleed'], agony3: ['puffed', 'sob', 'bleed'],
}
/** 맞고 나서 짓는 아픈 표정. 남은 체력이 적을수록 심하고, 그 안에서 무작위로 고른다. */
export function painFace(hp: number) {
  const list = hp > 2 ? ['sting1', 'sting2'] : hp === 2 ? ['tears1', 'tears2'] : ['agony1', 'agony2', 'agony3']
  return list[Math.floor(Math.random() * list.length)]
}
const INKS: Record<string, string> = { k: '#14101c', w: '#f4f1fa', r: '#e0404a', p: '#5a3a66', d: '#8a1226', t: '#ff7f8e', y: '#ffe14d', b: '#4393d6', c: '#07c3ee' }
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
