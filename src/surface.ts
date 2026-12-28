// 재질 두 가지. 캐릭터와 소품은 빛을 받는 매끈한 피규어(clay), 배경은 옛날 공포 게임(grim)처럼 그린다.
import * as THREE from 'three'

export type Grain = 'wood' | 'metal' | 'stone' | 'dirt'
const SIZE = 64
/** 가장자리가 이어지는 얼룩. 0~1 */
function noise(seed: number, cells: number) {
  const hash = (x: number, y: number) => { const n = Math.sin((x % cells) * 127.1 + (y % cells) * 311.7 + seed * 74.7) * 43758.5453; return n - Math.floor(n) }
  const ease = (t: number) => t * t * (3 - 2 * t)
  return (u: number, v: number) => {
    const x = u * cells, y = v * cells, i = Math.floor(x), j = Math.floor(y), a = ease(x - i), b = ease(y - j)
    return (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) + (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b
  }
}
function texture(shade: (x: number, y: number) => [number, number, number], pixel: boolean) {
  const data = new Uint8Array(SIZE * SIZE * 4)
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) data.set([...shade(x, y).map((c) => Math.min(255, Math.max(0, c * 255))), 255], (y * SIZE + x) * 4)
  const t = new THREE.DataTexture(data, SIZE, SIZE)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = pixel ? THREE.NearestFilter : THREE.LinearFilter
  t.minFilter = pixel ? THREE.NearestMipmapLinearFilter : THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}
const big = noise(1, 4), mid = noise(2, 11), fine = noise(3, 32), streak = noise(4, 32)
const GRAINS: Record<Grain, (x: number, y: number) => [number, number, number]> = {
  // 세로로 긴 널빤지. 틈은 검고 나뭇결이 세로로 흐른다.
  wood: (x, y) => {
    const u = x / SIZE, v = y / SIZE, board = Math.floor(x / 16), gap = x % 16 === 0 || (y + board * 23) % SIZE === 0
    const c = gap ? 0.2 : 0.5 + streak(u, v / 8) * 0.4 + fine(u, v) * 0.16 - (big(u, v) > 0.66 ? 0.2 : 0) + ((board * 7) % 4) * 0.05
    return [c, c * 0.96, c * 0.9]
  },
  // 이어 붙인 철판. 모서리와 얼룩에 녹이 슬었다.
  metal: (x, y) => {
    const u = x / SIZE, v = y / SIZE, ex = x % 32, ey = y % 32, seam = ex === 0 || ey === 0, bolt = (ex === 3 || ex === 29) && (ey === 3 || ey === 29)
    const rust = big(u, v) * 0.6 + mid(u, v) * 0.5 > 0.68, c = seam ? 0.25 : bolt ? 1.1 : 0.62 + fine(u, v) * 0.22 + streak(u / 8, v) * 0.12
    return rust && !seam ? [c * 0.95, c * 0.62, c * 0.42] : [c, c, c]
  },
  // 금 가고 이끼 낀 돌
  stone: (x, y) => {
    const u = x / SIZE, v = y / SIZE, row = Math.floor(y / 16), gap = y % 16 === 0 || (x + (row % 2) * 16) % 32 === 0
    const c = gap ? 0.3 : 0.5 + mid(u, v) * 0.35 + fine(u, v) * 0.22, moss = big(u, v) > 0.62
    return moss ? [c * 0.72, c * 0.86, c * 0.66] : [c, c, c]
  },
  // 이음매 없이 때만 탄 것. 병, 식물, 초처럼 작은 소품에 쓴다.
  dirt: (x, y) => { const u = x / SIZE, v = y / SIZE, c = 0.42 + mid(u, v) * 0.4 + fine(u, v) * 0.3; return [c, c, c] },
}
const maps = new Map<Grain, THREE.Texture>()
const grainMap = (g: Grain) => { if (!maps.has(g)) maps.set(g, texture(GRAINS[g], true)); return maps.get(g)! }
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

/** 배경 재질. 거친 도트 무늬, 각진 면, 적은 색 수. wobble이면 꼭짓점이 옛날 게임기처럼 떨린다. */
export function grim(color: string, grain: Grain, wobble: boolean, side: THREE.Side = THREE.FrontSide) {
  const m = new THREE.MeshLambertMaterial({ color, flatShading: true, side }), snap = wobble && !calm
  m.onBeforeCompile = (s) => {
    s.uniforms.grain = { value: grainMap(grain) }
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSpot; varying vec3 vFace;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position; vFace = normal;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        ${snap ? 'if (gl_Position.w > 0.0) { vec2 g = vec2(260.0, 200.0); gl_Position.xy = floor(gl_Position.xy / gl_Position.w * g + 0.5) / g * gl_Position.w; }' : ''}`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D grain; varying vec3 vSpot; varying vec3 vFace;
        float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
        float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }`)
      // 모양마다 펼친 그림이 달라서, 면이 향하는 쪽에서 똑같은 크기로 무늬를 찍는다.
      .replace('#include <map_fragment>', `
        vec3 f = abs(vFace);
        vec2 at = (f.y > f.x && f.y > f.z ? vSpot.xz : f.x > f.z ? vSpot.zy : vSpot.xy) * 0.45;
        diffuseColor.rgb *= texture2D(grain, at).rgb * (0.55 + 0.75 * texture2D(grain, at * 0.13 + 0.37).g);
        // 색을 바래고 어둡게 해서 캐릭터만 도드라지게 한다.
        diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, 0.58) * 0.62;`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        vec3 q = sqrt(max(gl_FragColor.rgb, 0.0)) * 26.0;
        q = floor(q + bayer4(gl_FragCoord.xy / 2.0)) / 26.0;
        gl_FragColor.rgb = q * q;`)
  }
  m.customProgramCacheKey = () => 'grim' + snap
  return m
}

let weave: THREE.Texture | null = null
const METAL = new Set(['#ffd23a', '#e8b23a', '#e8eef5', '#b8c4d6'])
/** 부릅뜬 눈알 색. 젖은 것처럼 매끈하게 그린다. */
export const EYE = '#fbfbff'
/** 캐릭터 재질. 손으로 빚은 피규어처럼 부드럽고, 까만 눈은 반짝이고, 금빛은 쇠처럼 비친다. */
export function clay(color: string) {
  if (METAL.has(color)) return new THREE.MeshStandardMaterial({ color, metalness: 0.75, roughness: 0.3, fog: false })
  if (color === '#14101c' || color === EYE) return new THREE.MeshStandardMaterial({ color, roughness: 0.16, fog: false })
  weave ??= texture((x, y) => { const c = 0.5 + (fine(x / SIZE, y / SIZE) - 0.5) * 0.5 + (mid(x / SIZE, y / SIZE) - 0.5) * 0.5; return [c, c, c] }, false)
  return new THREE.MeshPhysicalMaterial({ color, roughness: 0.58, bumpMap: weave, bumpScale: 0.7, sheen: 0.35, sheenRoughness: 0.5, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.5), fog: false })
}

/** 캐릭터에 비치는 주변 빛. 큰 조명판 몇 개를 세운 작은 방을 찍어서 만든다. 배경 재질에는 비치지 않는다. */
export function surround(r: THREE.WebGLRenderer, warm: string, cool: string) {
  const room = new THREE.Scene(), pm = new THREE.PMREMGenerator(r), ball = new THREE.SphereGeometry(10, 16, 12), flat = new THREE.PlaneGeometry(1, 1), used: THREE.Material[] = []
  const add = (g: THREE.BufferGeometry, color: string, power: number, side: THREE.Side) => {
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side }), o = new THREE.Mesh(g, m)
    used.push(m)
    room.add(o)
    return o
  }
  add(ball, cool, 0.35, THREE.BackSide)
  const panel = (color: string, power: number, p: [number, number, number], w: number, h: number) => {
    const o = add(flat, color, power, THREE.DoubleSide)
    o.position.set(...p)
    o.scale.set(w, h, 1)
    o.lookAt(0, 0, 0)
  }
  panel(warm, 7, [0, 7, 0.1], 6, 6)
  for (const [x, z] of [[-7, 0], [7, 0], [0, -7], [0, 7]]) panel(x ? warm : cool, 2.6, [x, 2, z], 3, 4)
  const target = pm.fromScene(room, 0.03)
  pm.dispose()
  ball.dispose()
  flat.dispose()
  used.forEach((m) => m.dispose())
  return target
}
