// 옛날 게임처럼 보이게 하는 낮은 해상도와 화면 필터
import * as THREE from 'three'

export const RES = [
  { name: '원본', lines: 0 },
  { name: '360p', lines: 360 },
  { name: '240p', lines: 240 },
  { name: '144p', lines: 144 },
]
export const FILTERS = ['없음', '90년대 콘솔', '브라운관 TV', '휴대용 게임기']

const fragmentShader = /* glsl */ `
uniform sampler2D map;
uniform vec2 res;
uniform int mode;
varying vec2 vUv;
float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }
void main() {
  vec2 uv = vUv;
  if (mode == 2) {
    // 볼록한 유리 화면
    vec2 c = uv * 2.0 - 1.0;
    c *= 1.0 + 0.03 * c.yx * c.yx;
    uv = c * 0.5 + 0.5;
  }
  vec2 px = floor(uv * res);
  vec2 at = (px + 0.5) / res;
  vec3 col = texture2D(map, at).rgb;
  if (mode == 2) {
    // 전자총이 어긋나 빨강과 파랑이 옆으로 번진다.
    vec2 shift = vec2(max(1.0, res.x / 640.0) / res.x, 0.0);
    col.r = mix(col.r, texture2D(map, at - shift).r, 0.6);
    col.b = mix(col.b, texture2D(map, at + shift).b, 0.6);
  }
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  vec3 c = gl_FragColor.rgb;
  if (mode == 1) {
    // 색 단계를 줄이고 점무늬로 섞는다.
    c = floor(c * 11.0 + bayer4(px)) / 11.0;
  } else if (mode == 2) {
    float lines = res.y > 400.0 ? 240.0 : res.y;
    c *= mix(0.68, 1.22, 0.5 - 0.5 * cos(6.28318 * uv.y * lines));
    c *= 0.94 + 0.12 * step(1.0, mod(gl_FragCoord.x, 3.0));
    vec2 edge = smoothstep(vec2(0.0), vec2(0.012), uv) * smoothstep(vec2(0.0), vec2(0.012), 1.0 - uv);
    c *= edge.x * edge.y;
  } else if (mode == 3) {
    float l = pow(dot(c, vec3(0.3, 0.59, 0.11)), 0.8);
    l = min(3.0, floor(l * 3.3 + bayer4(px)));
    c = l < 0.5 ? vec3(0.06, 0.16, 0.1) : l < 1.5 ? vec3(0.19, 0.38, 0.22) : l < 2.5 ? vec3(0.52, 0.65, 0.2) : vec3(0.82, 0.89, 0.55);
  }
  gl_FragColor.rgb = c;
}`

export class Retro {
  res = 0
  filter = 0
  private target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter })
  private mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: this.target.texture }, res: { value: new THREE.Vector2() }, mode: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader,
    depthTest: false,
  })
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat)

  constructor(private renderer: THREE.WebGLRenderer) {
    this.quad.frustumCulled = false
  }

  /** 옵션이나 창 크기가 바뀌면 부른다. */
  resize() {
    const size = this.renderer.getDrawingBufferSize(this.mat.uniforms.res.value)
    const { lines } = RES[this.res]
    if (lines) size.set(Math.round((lines * size.x) / size.y), lines)
    const samples = lines ? 0 : 4 // 낮은 해상도에서는 계단 모양을 그대로 살린다.
    if (this.target.samples !== samples) {
      this.target.dispose()
      this.target.samples = samples
    }
    this.target.setSize(size.x, size.y)
    this.mat.uniforms.mode.value = this.filter
  }

  render(scene: THREE.Scene, camera: THREE.Camera) {
    if (!this.res && !this.filter) return this.renderer.render(scene, camera)
    this.renderer.setRenderTarget(this.target)
    this.renderer.render(scene, camera)
    this.renderer.setRenderTarget(null)
    this.renderer.render(this.quad, camera)
  }
}
