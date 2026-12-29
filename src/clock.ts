// 게임 시계. 판이 길어지면 배속을 올리고, 진행과 3D 연출이 모두 이 시계를 따라 함께 빨라진다.
let speed = 1, base = 0, from = performance.now()
export const clock = () => base + (performance.now() - from) * speed
export function setSpeed(n: number) {
  if (n === speed) return
  base = clock()
  from = performance.now()
  speed = n
}
/** 게임 시계로 ms가 지난 뒤에 한다. */
export const later = (work: () => void, ms: number) => window.setTimeout(work, ms / speed)
