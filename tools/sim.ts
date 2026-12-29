// 봇끼리 수천 판을 돌려 규칙이 깨지지 않는지, 한 판이 얼마나 걸리는지 본다.
import assert from 'node:assert/strict'
import { CARDS, RATES, alive, anySide, awards, botAim, botPick, botRetry, canRetry, damageOf, fire, liveCount, newGame, nextSeat, play, retry, sides, speedOf, spin, MAX_HP, MAX_STREAK, type CardId, type Game } from '../src/engine.ts'
const rng = Math.random
const SEC = Number(process.argv[2] ?? 13) // 사람 기준 한 차례에 걸리는 초

const seat = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i, name: 'P' + i, char: i, bot: true }))
// 정해진 상황
const rig = (effects: CardId[], hit = true): Game => Object.assign(newGame(seat(3), rng), { effects, chambers: [hit, false], owners: effects.map(() => 2), cur: 0 })
/** 쏜 사람 말고 다른 둘 중 한 명만 1을 다쳤는지 */
const bounced = (g: Game) => { assert.equal(g.players[0].hp, 3); assert.deepEqual([g.players[1].hp, g.players[2].hp].sort(), [2, 3]) }
let g = rig(['power']); fire(g, rng); assert.equal(g.players[0].hp, 1); assert.equal(g.effects.length, 0); assert.equal(g.chambers.length, 1); spin(g, rng); assert(g.reloaded); assert.equal(g.chambers.length, 6)
g = rig(['power', 'magnet'], false); fire(g, rng); assert.deepEqual(g.effects, ['power', 'magnet']); assert.equal(g.players[0].hp, 3)
g = rig(['soft']); fire(g, rng); assert.equal(g.players[0].hp, 3)
g = rig(['reflect']); fire(g, rng); bounced(g)
// 반사탄과 파편탄은 살아 있는 다른 사람 중 아무나 맞는다
for (const id of ['reflect', 'shard'] as const) {
  const hits = [0, 0, 0, 0]
  for (let k = 0; k < 3000; k++) { const g = Object.assign(newGame(seat(5), rng), { effects: [id], owners: [2], chambers: [true, false], cur: 0 }); g.players[4].hp = 0; const s = fire(g, rng); hits[s.steps.find((x) => x.id === id)!.to]++ }
  assert.equal(hits[0], 0); assert(hits.slice(1).every((n) => n > 850 && n < 1150))
}
g = rig([]); g.players[0].shield = true; fire(g, rng); assert.equal(g.players[0].hp, 3); assert.equal(g.players[0].shield, false)
// 파편과 길동무는 체력 1인 사람도 맞혀 탈락시키고, 보호막에는 막힌다. 남은 사람이 전부 탈락할 수도 있다
for (const id of ['shard', 'buddy'] as const) {
  g = rig([id]); g.players[1].hp = g.players[2].hp = 1; { const s = fire(g, rng); assert.equal(alive(g).length, 2); assert.deepEqual(s.steps.map((x) => x.id), ['hit', id]) }
  g = rig([id]); g.players[1].hp = 0; g.players[2].hp = 1; g.players[2].shield = true; fire(g, rng); assert.equal(g.players[2].hp, 1); assert(!g.players[2].shield)
  g = rig([id]); g.players[0].hp = g.players[2].hp = 1; g.players[1].hp = 0; fire(g, rng); assert.equal(alive(g).length, 0)
}
g = rig(['swap']); g.players[1].hp = g.players[2].hp = 1; { const s = fire(g, rng); assert.equal(g.players[0].hp, 1); const t = s.steps.at(-1)!; assert.equal(t.from, 0); assert.equal(g.players[t.to].hp, 2) }
// 실탄도 한 발씩 줄고, 실탄이 남아 있으면 이어서 쓴다
g = Object.assign(rig([]), { chambers: [true, false, true] }); fire(g, rng); assert.deepEqual(g.chambers, [false, true]); spin(g, rng); assert(!g.reloaded); assert.equal(g.chambers.length, 2)
const use = (g: Game, id: CardId) => { g.hand = [id]; return play(g, 0, rng) }
// 맥주는 바로 체력을 채우고 최대 체력은 넘지 않는다
g = rig([]); g.players[0].hp = 1; use(g, 'beer'); assert.equal(g.players[0].hp, 2); use(g, 'beer'); use(g, 'beer'); assert.equal(g.players[0].hp, 3)
// 건배는 살아 있는 사람만, 최대 체력까지만 채운다
g = rig([]); g.players[0].hp = 1; g.players[1].hp = 0; use(g, 'toast'); assert.deepEqual(g.players.map((p) => p.hp), [2, 0, 3])
// 소매치기는 내가 안 가진 것만, 살아 있는 사람에게서 훔친다
g = rig([]); g.players[1].shield = true; use(g, 'thief'); assert(g.players[0].shield && !g.players[1].shield)
g = rig([]); g.players[0].shield = g.players[1].shield = g.players[2].vampire = true; use(g, 'thief'); assert(g.players[0].vampire && !g.players[2].vampire && g.players[1].shield)
for (let k = 0; k < 300; k++) { g = rig([]); g.players[1].hp = 2; spin(g, rng); assert(!g.hand.includes('thief')); if (g.cur !== 1) assert(!g.hand.includes('toast')) }
// 걸린 효과는 정해진 순서대로 한 장면씩 나오고, 마지막 장면의 상태가 실제 결과와 같다
g = rig(['magnet', 'swap', 'buddy', 'shard', 'soft', 'power', 'power', 'reflect']); { const s = fire(g, rng); assert.deepEqual(s.steps.map((x) => x.id), ['reflect', 'power', 'soft', 'hit', 'shard', 'buddy', 'swap', 'magnet']); assert.deepEqual(s.steps.map((x) => x.n).slice(0, 4), [1, 3, 2, 2]); assert.deepEqual(s.steps.at(-1)!.after.map((p) => p.hp), g.players.map((p) => p.hp)) }
// 동전: 앞면이면 넘어가고, 뒷면이면 실탄이 1발 는다
g = rig([]); g.hand = ['coin']; play(g, 0, () => 0.1); assert(g.skip && g.drawn === 'heads'); assert.equal(liveCount(g), 1); spin(g, rng); assert(!g.skip && !g.drawn)
g = rig([]); g.hand = ['coin']; play(g, 0, () => 0.9); assert(!g.skip && g.drawn === 'tails'); assert.equal(liveCount(g), 2)
// 보험: 터지면 0, 안 터지면 −1, 한 발에만 걸리고, 반사된 총알은 보험이 없는 사람이 그대로 맞는다
g = rig(['power']); use(g, 'insure'); { const s = fire(g, rng); assert.equal(g.players[0].hp, 3); assert.deepEqual(s.steps.map((x) => x.id), ['power', 'insure']); assert(!g.insured) }
g = rig([], false); use(g, 'insure'); { const s = fire(g, rng); assert.equal(g.players[0].hp, 2); assert.deepEqual(s.steps.map((x) => x.id), ['insure']); assert.equal(s.before[0].hp, 3) }
g = rig(['reflect']); use(g, 'insure'); fire(g, rng); bounced(g)
g = rig([]); use(g, 'insure'); g.players[0].shield = true; fire(g, rng); assert(g.players[0].shield)
// 랜덤카드: 뽑힌 카드가 직접 쓴 것과 똑같이 적용되고, 뽑기 카드는 나오지 않는다
for (let k = 0; k < 500; k++) { g = rig([]); g.players[0].hp = 2; use(g, 'random'); const got = g.drawn as CardId; assert(got && got !== 'random' && got !== 'coin'); assert.equal(g.hand.length, 0); assert.equal(g.skip, got === 'pass'); assert.deepEqual(g.effects, CARDS[got].now ? [] : [got]) }
for (let k = 0; k < 500; k++) { g = rig([]); g.players.forEach((p) => { p.hp = 1 }); spin(g, rng); assert(!g.hand.includes('insure')) }
// 도박탄은 0~3이 고르게 나오고, 강장탄과 솜탄은 나온 눈에 더하고 뺀다
{ const seen = new Set<number>(); for (let k = 0; k < 400; k++) { g = Object.assign(rig(['dice']), { hp: 5 }); g.players[0].hp = 5; const s = fire(g, rng); assert.equal(s.steps[0].id, 'dice'); assert.equal(5 - g.players[0].hp, s.steps[0].n); assert.equal(s.steps.length, s.steps[0].n ? 2 : 1); seen.add(s.steps[0].n) } assert.deepEqual([...seen].sort(), [0, 1, 2, 3]) }
g = rig(['dice', 'power', 'soft', 'soft']); { const s = fire(g, () => 0.99); assert.deepEqual(s.steps.map((x) => [x.id, x.n]), [['dice', 3], ['power', 4], ['soft', 2], ['hit', 2]]) }
assert.deepEqual([damageOf([]), damageOf(['soft']), damageOf(['dice']), damageOf(['dice', 'power'])], [[1, 1], [0, 0], [0, 3], [1, 4]])
g = rig([]); assert.deepEqual(fire(g, rng).steps.map((x) => x.id), ['hit'])
// 보호막은 쓴 사람에게 바로 붙고, 총알에 붙은 효과까지 막는다
g = rig(['magnet', 'swap']); use(g, 'shield'); assert(g.players[0].shield); assert.equal(g.effects.length, 2); fire(g, rng); assert.equal(g.players[0].hp, 3); assert.equal(g.players[0].magnet, 0); assert(!g.players[0].shield)
g = rig(['power', 'magnet']); use(g, 'clean'); assert.equal(g.effects.length + g.owners.length, 0); fire(g, rng); assert.equal(g.players[0].hp, 2)
// 흡혈은 캐릭터에 붙어 있다가 남이 다칠 때 한 번 쓰인다. 체력이 가득이면 남는다
g = rig([]); use(g, 'vampire'); assert(g.players[0].vampire); assert.equal(g.effects.length, 0); g.players[0].hp = 1; fire(g, rng); assert.equal(g.players[0].hp, 0); assert(g.players[0].vampire)
g = rig([]); g.players[2].vampire = g.players[1].vampire = true; g.players[2].hp = 1; fire(g, rng); assert.equal(g.players[2].hp, 2); assert(!g.players[2].vampire && g.players[1].vampire)
g = rig(['buddy']); g.players[1].hp = 2; fire(g, rng); assert.equal(g.players[2].hp, 2); assert.equal(g.players[1].hp, 2)
g = rig([]); g.players[1].hp = 2; use(g, 'wanted'); assert.equal(g.players[2].magnet, 3)
g = rig([]); use(g, 'pass'); assert.equal(g.chambers.length, 2); { const r = spin(g, rng); assert(r.weights[0] > 0 && r.winner !== 0) }

// 한 번 더 당기기: 살면 다음에 4장, 반사탄은 다른 사람에게 가고, 한 차례에 두 번까지다
g = Object.assign(rig(['reflect'], false), { chambers: [false, true, false] }); let s = fire(g, rng); assert(canRetry(g, s)); retry(g); s = fire(g, rng); assert(s.hit); bounced(g); assert.equal(g.players[0].bonus, false)
g = Object.assign(rig([], false), { chambers: [false, false, false, true] }); fire(g, rng); retry(g); s = fire(g, rng); assert(g.players[0].bonus); assert(!canRetry(g, s)); assert.equal(g.players[0].stats.dares, 1)
g.players[1].hp = g.players[2].hp = 0; spin(g, rng); assert.equal(g.hand.length, 4); assert.equal(g.players[0].bonus, false)
g = Object.assign(rig([], false), { chambers: [false, true] }); s = fire(g, rng); assert(canRetry(g, s)); retry(g); assert(fire(g, rng).hit)

// 5번째 차례부터 빨라지고, 10번째 차례부터 더 빨라진다
g = newGame(seat(4), rng); for (const [turn, speed] of [[4, 1], [5, 1.5], [9, 1.5], [10, 2]]) { g.turn = turn; assert.equal(speedOf(g), speed) }
/** n명이 t차례를 하는 데 걸리는 시간 */
const mins = (n: number, t: number) => { const g = newGame(seat(n), rng); let s = 0; for (g.turn = 1; g.turn <= t; g.turn++) s += SEC / speedOf(g); return `${(s / 60).toFixed(1)}분` }

// 연달아 2번까지는 걸리고 3번은 안 걸린다. 걸리지 않을 때도 살아 있는 사람의 칸은 돌림판에 그대로 있다
for (const n of [2, 3, 8]) {
  const g = newGame(seat(n), rng)
  let run = 0, last = -1, top = 0
  for (let k = 0; k < 5000; k++) { g.players[0].magnet = 3; const { winner, weights } = spin(g, rng); assert(weights.every((w) => w > 0)); run = winner === last ? run + 1 : 1; last = winner; top = Math.max(top, run) }
  assert.equal(top, MAX_STREAK)
}

// 실탄 비율은 판이 끝날 때까지 고정이다. 사람이 줄거나 차례가 길어져도, 재장전 카드를 써도 처음 비율로 채운다
for (const [n, rate, want] of [[4, 0, 1], [6, 0, 2], [6, 3, 3]]) {
  const g = newGame(seat(n), rng, rate)
  assert.equal(liveCount(g), want)
  g.chambers = [true, false]; use(g, 'respin'); assert.equal(g.chambers.length, 6); assert.equal(liveCount(g), want)
  g.players.forEach((p, i) => { if (i > 1) p.hp = 0 }); g.turn = 50; g.chambers = []; spin(g, rng); assert(g.reloaded); assert.equal(liveCount(g), want)
}

// 순서대로: 첫 차례만 무작위고, 그 뒤로는 탈락한 사람을 건너뛰며 옆으로 간다. 방향 전환을 쓰면 거꾸로 간다
{
  const order = () => Object.assign(newGame(seat(4), rng, 0, 3, 'order'), { cur: 0 })
  const go = (g: Game) => spin(g, rng).winner
  let g = order(); assert.deepEqual([go(g), go(g), go(g), go(g)], [1, 2, 3, 0])
  g = order(); g.players[1].hp = 0; assert.equal(go(g), 2)
  g = order(); use(g, 'reverse'); assert.equal(g.dir, -1); assert.deepEqual([go(g), go(g)], [3, 2]); use(g, 'reverse'); assert.equal(go(g), 3)
  g = order(); use(g, 'pass'); assert.equal(go(g), 1)
  g = order(); g.players[0].hp = 0; assert.equal(go(g), 1)
  assert.equal(new Set(Array.from({ length: 200 }, () => spin(newGame(seat(4), rng, 0, 3, 'order'), rng).winner)).size, 4)
  const seen = { wheel: new Set<CardId>(), order: new Set<CardId>() }
  for (const mode of ['wheel', 'order'] as const) for (let k = 0; k < 2000; k++) { const g = newGame(seat(4), rng, 0, 3, mode); g.players[1].hp = 1; g.players[0].shield = true; spin(g, rng); g.hand.forEach((id) => seen[mode].add(id)) }
  assert(seen.order.has('reverse') && !seen.order.has('magnet') && !seen.order.has('wanted'))
  assert(!seen.wheel.has('reverse') && seen.wheel.has('magnet') && seen.wheel.has('wanted'))
}

// 옆 사람 쏘기: 터지면 옆 사람이 효과까지 맞고, 안 터지면 쏜 사람이 1을 잃고 차례가 끝난다. 보호막은 벌도 막는다
g = rig(['power']); s = fire(g, rng, nextSeat(g)); assert.deepEqual(g.players.map((p) => p.hp), [3, 1, 3])
g = rig([], false); s = fire(g, rng, nextSeat(g)); assert.deepEqual(g.players.map((p) => p.hp), [2, 3, 3]); assert.deepEqual(s.steps.map((x) => x.id), ['miss']); assert(!canRetry(g, s)); assert.equal(g.players[0].stats.lived, 0)
g = rig([], false); g.players[0].hp = 1; fire(g, rng, 1); assert.equal(g.players[0].hp, 0); assert.equal(alive(g).length, 2)
g = rig([], false); g.players[0].shield = true; fire(g, rng, 1); assert.equal(g.players[0].hp, 3); assert(!g.players[0].shield)
g = rig([]); g.players[1].hp = 0; assert.equal(nextSeat(g), 2)
{ const hits = new Set<number>(); for (let k = 0; k < 200; k++) { g = rig(['reflect']); s = fire(g, rng, 1); assert.equal(g.players[1].hp, 3); hits.add(s.steps[0].to) } assert.deepEqual([...hits].sort(), [0, 2]) }
g = rig([]); use(g, 'insure'); fire(g, rng, 1); assert.deepEqual(g.players.map((p) => p.hp), [3, 2, 3])
// 옆 사람은 왼쪽과 오른쪽 모두 되고, 탈락한 사람은 건너뛰고, 둘만 남으면 한 명이다. 한 번 더 당길 때도 옆 사람을 쏠 수 있다
{ const t = Object.assign(newGame(seat(5), rng), { cur: 0 }); assert.deepEqual(sides(t), [4, 1]); t.players[4].hp = 0; assert.deepEqual(sides(t), [3, 1]); t.players[1].hp = t.players[2].hp = 0; assert.deepEqual(sides(t), [3]) }
g = Object.assign(rig([], false), { chambers: [false, true] }); s = fire(g, rng); retry(g); s = fire(g, rng, 2); assert.deepEqual(g.players.map((p) => p.hp), [3, 3, 2]); assert(!canRetry(g, s) && !g.players[0].bonus)
{ const t = Object.assign(newGame(seat(5), rng), { cur: 0 }), n = [0, 0, 0, 0, 0]; for (let k = 0; k < 2000; k++) n[anySide(t, rng)]++; assert(n[1] > 850 && n[4] > 850 && n[1] + n[4] === 2000) }
// 투시경은 다음 총알을 맞게 알려 주고, 쏘거나 차례가 바뀌면 지워진다. 뻔할 때는 나오지 않는다
for (const live of [true, false]) { g = rig([], live); g.chambers[1] = !live; use(g, 'peek'); assert.equal(g.peek, live ? 'live' : 'blank'); assert.equal(botAim(g, rng) !== g.cur, live); assert.equal(fire(g, rng).hit, live); assert.equal(g.peek, null) }
for (let k = 0; k < 300; k++) { g = Object.assign(rig([]), { chambers: [true, true] }); spin(g, rng); assert(!g.hand.includes('peek')) }

/** 한 차례를 끝까지. 더 당기는 것까지 포함한다. */
let shots = 0, others = 0
function shoot(g: Game) {
  const pull = () => { const at = botAim(g, rng); shots++; pulls++; if (at !== g.cur) others++; return fire(g, rng, at) }
  let pulls = 0, s = pull()
  while (canRetry(g, s) && botRetry(g, rng)) { retry(g); s = pull() }
  assert(pulls <= 2)
}
for (const mode of ['wheel', 'order'] as const) for (const n of [2, 3, 4, 5, 6, 7, 8]) {
  const turns: number[] = [], firstOut: number[] = [], wins = Array(n).fill(0)
  let draws = 0
  for (let k = 0; k < 4000; k++) {
    const g = newGame(seat(n), rng, 0, MAX_HP, mode)
    let out = 0
    while (alive(g).length > 1) {
      const { winner } = spin(g, rng)
      assert(g.players[winner].hp > 0)
      const shield = g.players.map((p) => p.shield), id = play(g, botPick(g, rng), rng)
      assert(id !== 'shield' || !shield[winner])
      if (!g.skip) shoot(g)
      assert(id !== 'pass' || g.skip)
      assert(g.effects.length === g.owners.length)
      assert(g.players.every((p) => p.hp >= 0 && p.hp <= MAX_HP))
      if (!out && alive(g).length < n) out = g.turn
      assert(g.turn < 1000)
    }
    assert(awards(g.players).every((a) => a.who.length))
    assert.equal(g.players.filter((p) => p.stats.out).length, n - alive(g).length)
    turns.push(g.turn); firstOut.push(out); if (alive(g).length) wins[g.players.findIndex((p) => p.hp > 0)]++; else draws++
  }
  turns.sort((a, b) => a - b)
  const q = (x: number) => { const t = turns[Math.floor(x * turns.length)]; return `${t}차례 ${mins(n, t)}` }
  console.log(`${mode === 'order' ? '순서대로' : '돌림판'} ${n}명 | 짧은 판 ${q(0.1)} | 보통 ${q(0.5)} | 긴 판 ${q(0.9)} | 첫 탈락 평균 ${(firstOut.reduce((a, b) => a + b) / 4000).toFixed(0)}차례 | 승률 ${(Math.min(...wins) / 40).toFixed(0)}~${(Math.max(...wins) / 40).toFixed(0)}% | 무승부 ${(draws / 40).toFixed(1)}%`)
}
assert.equal(newGame(seat(4), rng, 2, 5).players[0].hp, 5)
// 실탄 비율을 직접 고른 판
for (const rate of RATES.slice(1)) {
  const mid = [4, 8].map((n) => {
    const turns = Array.from({ length: 1000 }, () => {
      const g = newGame(seat(n), rng, rate)
      assert.equal(liveCount(g), rate)
      while (alive(g).length > 1) {
        spin(g, rng)
        assert(liveCount(g) > 0 && (!g.reloaded || liveCount(g) === rate))
        play(g, botPick(g, rng), rng)
        if (!g.skip) shoot(g)
        assert(g.turn < 2000)
      }
      return g.turn
    }).sort((a, b) => a - b)[500]
    return `${n}명 ${turns}차례 ${mins(n, turns)}`
  })
  console.log(`실탄 ${rate}/6 | 보통 ${mid.join(' | ')}`)
}
console.log('규칙 검사 통과')
console.log(`봇이 옆 사람을 쏜 비율 ${((others / shots) * 100).toFixed(0)}%`)
