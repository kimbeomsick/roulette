// 봇끼리 수천 판을 돌려 규칙이 깨지지 않는지, 한 판이 얼마나 걸리는지 본다.
import assert from 'node:assert/strict'
import { RATES, alive, awards, botPick, botRetry, canRetry, fire, liveCount, newGame, play, retry, spin, MAX_HP, type CardId, type Game } from '../src/engine.ts'
const rng = Math.random
const SEC = Number(process.argv[2] ?? 13) // 사람 기준 한 차례에 걸리는 초

const seat = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i, name: 'P' + i, char: i, bot: true }))
// 정해진 상황
const rig = (effects: CardId[], hit = true): Game => Object.assign(newGame(seat(3), rng), { effects, chambers: [hit, false], cur: 0, prev: 1 })
let g = rig(['power']); fire(g, rng); assert.equal(g.players[0].hp, 1); assert.equal(g.effects.length, 0); assert.equal(g.chambers.length, 6)
g = rig(['power', 'seal'], false); fire(g, rng); assert.deepEqual(g.effects, ['power', 'seal']); assert.equal(g.players[0].hp, 3)
g = rig(['soft']); fire(g, rng); assert.equal(g.players[0].hp, 3)
g = rig(['reflect']); fire(g, rng); assert.equal(g.players[0].hp, 3); assert.equal(g.players[1].hp, 2)
g = rig([]); g.players[0].shield = true; fire(g, rng); assert.equal(g.players[0].hp, 3); assert.equal(g.players[0].shield, false)
g = rig(['shard']); g.players[1].hp = g.players[2].hp = 1; fire(g, rng); assert.equal(alive(g).length, 3)
g = rig(['swap']); g.players[1].hp = g.players[2].hp = 1; fire(g, rng); assert.equal(g.players[0].hp, 1)
// 한 번 더 당기기: 살면 다음에 4장, 반사탄은 안 듣고, 차례마다 한 번뿐
g = Object.assign(rig(['reflect'], false), { chambers: [false, true, false] }); let s = fire(g, rng); assert(canRetry(g, s)); retry(g); s = fire(g, rng); assert(s.hit); assert.equal(g.players[0].hp, 2); assert.equal(g.players[0].bonus, false)
g = Object.assign(rig([], false), { chambers: [false, false, false, true] }); fire(g, rng); retry(g); s = fire(g, rng); assert(g.players[0].bonus); assert(!canRetry(g, s))
g.players[1].hp = g.players[2].hp = 0; spin(g, rng); assert.equal(g.hand.length, 4); assert.equal(g.players[0].bonus, false)
g = Object.assign(rig([], false), { chambers: [false, true] }); assert(!canRetry(g, fire(g, rng)))

/** 한 차례를 끝까지. 한 번 더 당기는 것까지 포함한다. */
function shoot(g: Game) {
  const s = fire(g, rng)
  if (!canRetry(g, s) || !botRetry(g, rng)) return s
  retry(g)
  return fire(g, rng)
}
for (const n of [2, 3, 4, 5, 6, 7, 8]) {
  const turns: number[] = [], firstOut: number[] = [], wins = Array(n).fill(0)
  for (let k = 0; k < 4000; k++) {
    const g = newGame(seat(n), rng)
    let out = 0
    while (alive(g).length > 1) {
      const { winner } = spin(g, rng)
      assert(g.players[winner].hp > 0)
      play(g, botPick(g, rng), rng)
      shoot(g)
      assert(g.effects.length === g.owners.length)
      assert(alive(g).length >= 1 && g.players.every((p) => p.hp >= 0 && p.hp <= MAX_HP))
      if (!out && alive(g).length < n) out = g.turn
      assert(g.turn < 1000)
    }
    assert(awards(g.players).every((a) => a.who.length))
    assert.equal(g.players.filter((p) => p.stats.out).length, n - 1)
    turns.push(g.turn); firstOut.push(out); wins[g.players.findIndex((p) => p.hp > 0)]++
  }
  turns.sort((a, b) => a - b)
  const q = (x: number) => { const t = turns[Math.floor(x * turns.length)]; return `${t}차례 ${(t * SEC / 60).toFixed(1)}분` }
  console.log(`${n}명 | 짧은 판 ${q(0.1)} | 보통 ${q(0.5)} | 긴 판 ${q(0.9)} | 첫 탈락 평균 ${(firstOut.reduce((a, b) => a + b) / 4000).toFixed(0)}차례 | 승률 ${(Math.min(...wins) / 40).toFixed(0)}~${(Math.max(...wins) / 40).toFixed(0)}%`)
}
// 실탄 비율을 직접 고른 판
for (const rate of RATES.slice(1)) {
  const mid = [4, 8].map((n) => {
    const turns = Array.from({ length: 1000 }, () => {
      const g = newGame(seat(n), rng, rate)
      assert.equal(liveCount(g), rate)
      while (alive(g).length > 1) {
        spin(g, rng); play(g, botPick(g, rng), rng)
        if (shoot(g).hit) assert.equal(liveCount(g), rate)
        assert(g.turn < 2000)
      }
      return g.turn
    }).sort((a, b) => a - b)[500]
    return `${n}명 ${turns}차례 ${(turns * SEC / 60).toFixed(1)}분`
  })
  console.log(`실탄 ${rate}/6 | 보통 ${mid.join(' | ')}`)
}
console.log('규칙 검사 통과')
