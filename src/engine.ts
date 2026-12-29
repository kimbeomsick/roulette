// 게임 규칙만 있는 파일. 화면도 통신도 모른다. 방장의 브라우저에서만 돌아간다.
export const MAX_HP = 3
/** 방장이 고르는 체력 */
export const HPS = [1, 2, 3, 4, 5]
export const CHAMBERS = 6
/** 실탄 수가 자동일 때, 이만큼 모여서 시작하면 2발이고 아니면 1발이다. */
export const CROWD = 5
/** 한 사람이 돌림판에 연달아 걸릴 수 있는 횟수 */
export const MAX_STREAK = 2
/** [n, 배속]. 인원수와 상관없이 n번째 차례부터 이 배속으로 빨라진다. */
export const FAST = [[10, 2], [5, 1.5]]
/** 다음 사람을 정하는 방식. wheel은 돌림판, order는 앉은 순서대로 */
export type Mode = 'wheel' | 'order'
export const MODES: { id: Mode; name: string; text: string }[] = [{ id: 'wheel', name: '돌림판', text: '무작위로 걸린다' }, { id: 'order', name: '순서대로', text: '돌아가며 쏜다' }]
/** 방장이 고르는 실탄 수. 0은 사람 수에 맞춰 1~2발로 자동 */
export const RATES = [0, 1, 2, 3, 4, 5]

export type CardId = 'power' | 'extra' | 'shard' | 'magnet' | 'soft' | 'shield' | 'reflect' | 'swap' | 'respin' | 'clean' | 'vampire' | 'buddy' | 'wanted' | 'pass' | 'beer' | 'dice' | 'toast' | 'thief' | 'coin' | 'insure' | 'random' | 'reverse' | 'peek'
export interface Card { name: string; icon: string; kind: 'bad' | 'good' | 'odd'; text: string; now?: boolean; stack?: boolean; /** 셋 이상 살아 있을 때만 나온다. */ party?: boolean; /** 이 방식에서만 나온다. */ mode?: Mode }
export const CARDS: Record<CardId, Card> = {
  power: { name: '강장탄', icon: '💥', kind: 'bad', text: '맞으면 피해 +1', stack: true },
  extra: { name: '한 발 더', icon: '🔴', kind: 'bad', text: '지금 바로 실탄을 1발 더 넣는다', now: true },
  shard: { name: '파편탄', icon: '✴️', kind: 'bad', text: '맞으면 무작위 다른 한 명도 피해 1 (탈락 가능)' },
  magnet: { name: '자석탄', icon: '🧲', kind: 'bad', text: '맞은 사람은 3바퀴 동안 돌림판 칸이 3배', mode: 'wheel' },
  beer: { name: '맥주', icon: '🍺', kind: 'good', text: '지금 바로 마시고 내 체력 +1', now: true },
  soft: { name: '솜탄', icon: '🧸', kind: 'good', text: '실탄을 맞아도 피해 0 (강장탄·도박탄과 겹치면 −1)' },
  shield: { name: '보호막', icon: '🛡️', kind: 'good', text: '나에게 오는 총알을 1발 막는다', now: true },
  reflect: { name: '반사탄', icon: '🪞', kind: 'odd', text: '맞으면 무작위 다른 한 명이 대신 맞는다' },
  swap: { name: '뒤바꿈탄', icon: '🔀', kind: 'odd', text: '맞고 살아남으면 무작위 한 명과 체력을 바꾼다' },
  respin: { name: '재장전', icon: '🔄', kind: 'good', text: '지금 바로 탄창 6칸을 처음 실탄 비율로 새로 채운다', now: true },
  clean: { name: '대청소', icon: '🧹', kind: 'good', text: '지금 총에 걸린 효과를 전부 없앤다', now: true },
  vampire: { name: '흡혈', icon: '🧛', kind: 'good', text: '다음에 남이 총에 맞아 다치면 내 체력 +1', now: true, party: true },
  buddy: { name: '길동무탄', icon: '👻', kind: 'bad', text: '맞으면 체력이 제일 많은 다른 사람도 피해 1 (탈락 가능)', party: true },
  wanted: { name: '지명수배', icon: '🎯', kind: 'odd', text: '나 말고 체력 1등의 돌림판 칸이 3바퀴 동안 3배', now: true, party: true, mode: 'wheel' },
  pass: { name: '떠넘기기', icon: '👉', kind: 'good', text: '이번엔 쏘지 않고 다음 사람에게 총을 넘긴다', now: true, party: true },
  dice: { name: '도박탄', icon: '🎲', kind: 'odd', text: '맞으면 피해가 0~3 중 무작위' },
  toast: { name: '건배', icon: '🍻', kind: 'good', text: '지금 바로 살아 있는 모두 체력 +1', now: true },
  thief: { name: '소매치기', icon: '🧤', kind: 'good', text: '무작위 한 명의 보호막이나 흡혈을 빼앗는다', now: true },
  coin: { name: '동전 던지기', icon: '🪙', kind: 'odd', text: '앞면이면 안 쏘고 넘긴다. 뒷면이면 실탄 +1', now: true },
  insure: { name: '보험', icon: '📜', kind: 'odd', text: '이번에 터지면 내 피해 0. 안 터지면 내 체력 −1', now: true },
  random: { name: '랜덤카드', icon: '🎰', kind: 'odd', text: '무작위 카드 한 장의 효과가 바로 적용된다', now: true },
  reverse: { name: '방향 전환', icon: '↩️', kind: 'odd', text: '지금 바로 차례가 도는 방향을 거꾸로 바꾼다', now: true, party: true, mode: 'order' },
  peek: { name: '투시경', icon: '🔍', kind: 'good', text: '다음 총알이 실탄인지 뻥탄인지 나만 본다', now: true },
}
/** 도박탄 주사위의 가장 큰 눈 */
const DICE_MAX = 3
const IDS = Object.keys(CARDS) as CardId[]

export interface Player {
  id: number; name: string; char: number; bot: boolean
  hp: number; shield: boolean; magnet: number
  /** 한 번 더 당겨서 살아남았다. 다음에 카드를 4장 받는다. */
  bonus: boolean
  /** 남이 총에 맞아 다치면 체력을 1 얻는다. 체력이 가득이면 쓰이지 않고 남는다. */
  vampire: boolean
  stats: Stats
}
/** 시상식에 쓰는 기록. out은 탈락한 차례(살아 있으면 0) */
export interface Stats { lived: number; taken: number; pranks: number; dares: number; out: number }
export interface Game {
  mode: Mode
  /** 순서대로일 때 차례가 도는 방향 */
  dir: 1 | -1
  players: Player[]
  /** 남은 칸. 앞에서부터 나가고 true가 실탄이다. 손님에게는 보내지 않는다. */
  chambers: boolean[]
  /** 장전할 때마다 넣는 실탄 수. 시작할 때 정해서 판이 끝날 때까지 바뀌지 않는다. */
  rate: number
  /** 시작 체력이자 최대 체력 */
  hp: number
  effects: CardId[]
  /** effects와 짝을 이루는, 그 카드를 넣은 사람의 자리 */
  owners: number[]
  hand: CardId[]
  /** 지금 차례인 사람의 자리. 없으면 -1 */
  cur: number
  /** cur가 돌림판에 연달아 걸린 횟수 */
  streak: number
  /** 실탄이 떨어져 이번 차례에 새로 장전했는지 */
  reloaded: boolean
  /** 바로 쓰는 카드의 결과 한 줄 */
  note: string
  turn: number
  /** 이번 차례에 한 번 더 당기는 중인지 */
  again: boolean
  /** 이번에는 쏘지 않고 넘어가는지 */
  skip: boolean
  /** 지금 차례인 사람이 이번 한 발에 보험을 들었는지 */
  insured: boolean
  /** 투시경으로 본 다음 총알. 쏘고 나면 지워진다. 차례인 본인에게만 보낸다. */
  peek: 'live' | 'blank' | null
  /** 방금 쓴 동전이나 랜덤카드에서 나온 것 */
  drawn: CardId | 'heads' | 'tails' | null
}
/** miss는 옆 사람을 쐈는데 안 터져서 쏜 사람이 받는 벌이다. */
export type StepId = CardId | 'hit' | 'miss'
export type Snap = Pick<Player, 'hp' | 'shield' | 'vampire' | 'magnet'>
/** 총에 맞은 뒤 차례로 보여줄 장면 하나. n은 이 장면까지 정해진 총알의 피해, after는 장면이 끝난 뒤의 상태 */
export interface Step { id: StepId; from: number; to: number; n: number; text: string; after: Snap[] }
/** to는 총을 겨눈 자리 */
export interface Shot { hit: boolean; to: number; lines: string[]; before: Snap[]; steps: Step[] }
export type Rng = () => number
/** 지금 총에 맞으면 깎이는 체력 [최소, 최대]. 도박탄이 없으면 둘이 같다. */
export function damageOf(fx: CardId[]): [number, number] {
  const count = (id: CardId) => fx.filter((x) => x === id).length, more = count('power') - count('soft'), dice = fx.includes('dice')
  return [Math.max(0, (dice ? 0 : 1) + more), Math.max(0, (dice ? DICE_MAX : 1) + more)]
}

const pick = <T>(list: T[], rng: Rng) => list[Math.floor(rng() * list.length)]
function shuffle<T>(list: T[], rng: Rng) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  return list
}
const load = (live: number, rng: Rng) => shuffle(Array.from({ length: CHAMBERS }, (_, i) => i < live), rng)

export function newGame(seats: Pick<Player, 'id' | 'name' | 'char' | 'bot'>[], rng: Rng, rate = 0, hp = MAX_HP, mode: Mode = 'wheel'): Game {
  rate ||= seats.length >= CROWD ? 2 : 1
  return {
    mode, dir: 1,
    players: seats.map(({ id, name, char, bot }) => ({ id, name, char, bot, hp, shield: false, magnet: 0, bonus: false, vampire: false, stats: { lived: 0, taken: 0, pranks: 0, dares: 0, out: 0 } })),
    chambers: load(rate, rng), rate, hp, effects: [], owners: [], hand: [], cur: -1, streak: 0, reloaded: false, note: '', turn: 0, again: false, skip: false, insured: false, peek: null, drawn: null,
  }
}
export const alive = (g: Game) => g.players.filter((p) => p.hp > 0)
export const speedOf = (g: Game) => FAST.find(([n]) => g.turn >= n)?.[1] ?? 1
export const liveCount = (g: Game) => g.chambers.filter(Boolean).length

/** 나를 뺀 사람 중 체력이 가장 많은 자리들 */
function richest(g: Game, not: number) {
  const top = Math.max(...g.players.map((p, i) => (i === not ? 0 : p.hp)))
  return g.players.flatMap((p, i) => (i !== not && p.hp > 0 && p.hp === top ? [i] : []))
}

/** 소매치기가 훔칠 수 있는 것 [자리, 종류]. 이미 가진 것은 훔치지 않는다. */
function loot(g: Game, who: number) {
  const me = g.players[who]
  return g.players.flatMap((p, i) => (i === who || p.hp <= 0 ? [] : (['shield', 'vampire'] as const).flatMap((k): [number, 'shield' | 'vampire'][] => (p[k] && !me[k] ? [[i, k]] : []))))
}

/** 돌림판 칸의 크기. 살아 있으면 누구나 칸이 있다. */
export const weights = (g: Game): number[] => g.players.map((p) => (p.hp <= 0 ? 0 : p.magnet > 0 ? 3 : 1))
/** 이번에 걸리면 안 되는 자리. 칸은 돌림판에 그대로 보인다. 연달아 MAX_STREAK번 걸렸거나, 셋 이상 남았을 때 방금 총을 넘긴 사람이다. */
const resting = (g: Game) => (g.streak >= MAX_STREAK || (g.skip && alive(g).length > 2) ? g.cur : -1)

/** who가 지금 쓸 수 있는 카드. 써도 아무 일이 없는 것은 뺀다. */
function usable(g: Game, who: number) {
  const p = g.players[who]
  return IDS.filter((id) => {
    if (id === 'peek') return g.chambers.includes(false) && g.chambers.includes(true)
    if (id === 'extra' || id === 'coin') return g.chambers.includes(false)
    if ((id === 'shield' && p.shield) || (id === 'vampire' && p.vampire)) return false
    if ((id === 'beer' || id === 'toast') && p.hp >= g.hp) return false
    // 체력이 1이면 보험료를 낼 수 없다.
    if (id === 'insure' && p.hp < 2) return false
    if (id === 'thief' && !loot(g, who).length) return false
    if (id === 'clean' && !g.effects.length) return false
    if (CARDS[id].mode && CARDS[id].mode !== g.mode) return false
    if (CARDS[id].party && alive(g).length < 3) return false
    return CARDS[id].stack || !g.effects.includes(id)
  })
}

type Table = Pick<Game, 'cur' | 'dir'> & { players: Pick<Player, 'hp'>[] }
/** dir 방향의 바로 옆자리. 탈락한 사람은 건너뛴다. 순서대로일 때는 다음 차례인 사람이다. */
export function nextSeat(g: Table, dir = g.dir) {
  const n = g.players.length
  let i = g.cur
  do i = (i + dir + n) % n; while (g.players[i].hp <= 0 && i !== g.cur)
  return i
}
/** 쏠 수 있는 옆 사람 [왼쪽, 오른쪽]. 둘만 남으면 한 명이다. */
export const sides = (g: Table) => [...new Set([nextSeat(g, -1), nextSeat(g, 1)])]

/** 다음 사람을 정하고 카드를 나눠 준다. 순서대로라도 첫 차례는 무작위다. */
export function spin(g: Game, rng: Rng): { weights: number[]; winner: number } {
  const w = weights(g), rest = resting(g), odds = w.map((x, i) => (i === rest ? 0 : x))
  let r = rng() * odds.reduce((a, b) => a + b, 0)
  let winner = odds.findIndex((x) => (r -= x) < 0)
  if (winner < 0) winner = odds.findLastIndex((x) => x > 0)
  if (g.mode === 'order' && g.cur >= 0) winner = nextSeat(g)
  g.turn++
  g.again = g.skip = g.insured = false
  g.drawn = g.peek = null
  g.note = ''
  g.reloaded = !liveCount(g)
  if (g.reloaded) g.chambers = load(g.rate, rng)
  g.streak = winner === g.cur ? g.streak + 1 : 1
  g.cur = winner
  for (const p of g.players) if (p.magnet > 0) p.magnet--
  const p = g.players[winner]
  const deck = usable(g, winner)
  // 몸을 사리는 카드가 흔하면 판이 늘어져서, 나머지보다 드물게 나온다.
  const common = deck.flatMap((id) => (CARDS[id].kind === 'good' ? [id] : [id, id, id]))
  g.hand = [...new Set(shuffle(common, rng))].slice(0, p.bonus ? 4 : 3)
  p.bonus = false
  return { weights: w, winner }
}

/** 카드 한 장을 총에 넣는다. 범위를 벗어난 번호는 넣지 않고 넘어간다. */
export function play(g: Game, index: number, rng: Rng): CardId | null {
  const id = g.hand[index] ?? null
  g.hand = []
  g.drawn = null
  const addLive = () => {
    const blanks = g.chambers.flatMap((live, i) => (live ? [] : [i]))
    if (blanks.length) g.chambers[pick(blanks, rng)] = true
  }
  if (id === 'random') {
    // 또 뽑기가 나오면 끝이 없으므로 뽑는 카드는 뺀다.
    const got = pick(usable(g, g.cur).filter((x) => x !== 'random' && x !== 'coin'), rng)
    g.hand = [got]
    play(g, 0, rng)
    g.drawn = got
  } else if (id === 'coin') {
    g.drawn = rng() < 0.5 ? 'heads' : 'tails'
    if (g.drawn === 'heads') { g.skip = true; g.note = `앞면! ${g.players[g.cur].name}, 쏘지 않고 넘겼다` }
    else { addLive(); g.note = '뒷면! 실탄 1발 추가' }
  } else if (id === 'insure') {
    g.insured = true
    g.note = '보험 가입! 터지면 피해 0, 안 터지면 체력 −1'
  } else if (id === 'extra') {
    addLive()
    g.note = '실탄 1발 추가!'
  } else if (id === 'shield') {
    g.players[g.cur].shield = true
    g.note = `${g.players[g.cur].name} 보호막을 둘렀다`
  } else if (id === 'beer') {
    const p = g.players[g.cur]
    p.hp = Math.min(g.hp, p.hp + 1)
    g.note = `${p.name} 시원하게 한 잔! 체력 +1`
  } else if (id === 'toast') {
    for (const p of alive(g)) p.hp = Math.min(g.hp, p.hp + 1)
    g.note = '다 같이 건배! 모두 체력 +1'
  } else if (id === 'thief') {
    const [from, what] = pick(loot(g, g.cur), rng)
    g.players[from][what] = false
    g.players[g.cur][what] = true
    g.note = `${g.players[from].name}의 ${CARDS[what].name}을 슬쩍했다`
  } else if (id === 'vampire') {
    g.players[g.cur].vampire = true
    g.note = `${g.players[g.cur].name} 피 냄새를 맡았다`
  } else if (id === 'clean') {
    g.note = `총에 걸린 효과 ${g.effects.length}개를 치웠다`
    g.effects = []
    g.owners = []
  } else if (id === 'wanted') {
    const p = g.players[pick(richest(g, g.cur), rng)]
    p.magnet = 3
    g.note = `${p.name} 지명수배! 돌림판 칸이 커진다`
  } else if (id === 'reverse') {
    g.dir = g.dir === 1 ? -1 : 1
    g.note = `방향 전환! 다음은 ${g.players[nextSeat(g)].name}`
  } else if (id === 'peek') {
    g.peek = g.chambers[0] ? 'live' : 'blank'
    g.note = `${g.players[g.cur].name}, 다음 총알을 슬쩍 봤다`
  } else if (id === 'pass') {
    g.skip = true
    g.note = `${g.players[g.cur].name}, 쏘지 않고 넘겼다!`
  } else if (id === 'respin') {
    g.chambers = load(g.rate, rng)
    g.note = `탄창을 새로 채웠다. 실탄 ${g.rate}발`
  } else if (id) { g.effects.push(id); g.owners.push(g.cur) }
  return id
}

const snap = (g: Game): Snap[] => g.players.map(({ hp, shield, vampire, magnet }) => ({ hp, shield, vampire, magnet }))
/** 방아쇠를 당긴다. at은 겨눈 자리로, 정하지 않으면 자기 자신이다. */
export function fire(g: Game, rng: Rng, at = g.cur): Shot {
  const hit = g.chambers.shift() ?? false
  const shooter = g.cur, insured = g.insured
  g.insured = false
  g.peek = null
  const shot: Shot = { hit, to: at, lines: [], before: snap(g), steps: [] }
  if (!hit) {
    const p = g.players[shooter]
    if (at === shooter) p.stats.lived++
    if (g.again && at === shooter) {
      p.bonus = true
      p.stats.dares++
      shot.lines.push('배짱 성공! 다음 차례에 카드를 4장 받는다')
    }
    if (insured) {
      p.hp = Math.max(1, p.hp - 1)
      shot.steps.push({ id: 'insure', from: shooter, to: shooter, n: 0, text: '안 터졌다! 보험료로 체력 −1', after: snap(g) })
    }
    if (at !== shooter) {
      const blocked = p.shield
      if (blocked) p.shield = false
      else {
        p.hp--
        p.stats.taken++
        if (!p.hp) p.stats.out = g.turn
      }
      shot.steps.push({ id: 'miss', from: at, to: shooter, n: 0, text: blocked ? `${p.name}의 보호막이 막았다` : p.hp ? `안 터졌다! ${p.name} 체력 −1` : `안 터졌다! ${p.name} 탈락!`, after: snap(g) })
    }
    if (g.effects.length) shot.lines.push(`효과 ${g.effects.length}개가 총에 그대로 남았다`)
    return shot
  }
  const fx = g.effects, count = (id: CardId) => fx.filter((x) => x === id).length
  let target = at, n = 1
  const step = (id: Exclude<StepId, 'miss'>, from: number, to: number, text: string) => {
    shot.steps.push({ id, from, to, n, text, after: snap(g) })
    shot.lines.push(id === 'hit' ? text : `${CARDS[id].icon} ${text}`)
  }
  /** 다치면 true. 보호막은 어떤 피해든 한 번 막는다. */
  const strike = (id: 'hit' | 'shard' | 'buddy', to: number, amount: number) => {
    const p = g.players[to]
    if (p.shield) {
      p.shield = false
      step(id === 'hit' ? 'shield' : id, id === 'hit' ? to : target, to, `${p.name}의 보호막이 막았다`)
      return false
    }
    p.stats.taken += Math.min(p.hp, amount)
    p.hp = Math.max(0, p.hp - amount)
    step(id, target, to, p.hp ? `${p.name} 체력 −${amount}` : `${p.name} 탈락!`)
    return true
  }
  // 화면에 나오는 순서대로: 누가 맞을지 → 피해가 얼마인지 → 맞는다 → 뒤따르는 효과
  if (fx.includes('reflect')) {
    target = pick(g.players.flatMap((p, i) => (p.hp > 0 && i !== at ? [i] : [])), rng)
    step('reflect', at, target, `${g.players[target].name}에게 튕겼다`)
  }
  const victim = g.players[target]
  if (count('dice')) {
    n = Math.floor(rng() * (DICE_MAX + 1))
    step('dice', target, target, n ? `주사위 ${n}! 피해 ${n}` : '주사위 0! 하나도 안 아프다')
  }
  if (count('power')) {
    const was = n
    n += count('power')
    step('power', target, target, `피해 ${was} → ${n}`)
  }
  if (count('soft')) {
    const was = n
    n = Math.max(0, n - count('soft'))
    step('soft', target, target, n ? `피해 ${was} → ${n}` : '푹신해서 하나도 안 아프다')
  }
  if (insured && target === shooter && n) {
    n = 0
    step('insure', target, target, '보험 처리! 피해 0')
  }
  // 보호막은 총알을 통째로 막으므로 총알에 붙은 자석, 교환도 걸리지 않는다.
  const blocked = n > 0 && victim.shield
  const hurt = n > 0 && strike('hit', target, n)

  const others = () => g.players.flatMap((p, i) => (p.hp > 0 && i !== target ? [i] : []))
  /** 옆에서 같이 맞는 피해로도 탈락한다. 그래서 전원이 한꺼번에 탈락하면 무승부다. */
  const splash = (id: 'shard' | 'buddy', spots: number[]) => { if (spots.length) strike(id, pick(spots, rng), 1) }
  if (fx.includes('shard')) splash('shard', others())
  if (fx.includes('buddy')) splash('buddy', richest(g, target))
  if (hurt) g.players.forEach((p, i) => {
    if (!p.vampire || i === target || p.hp <= 0 || p.hp >= g.hp) return
    p.vampire = false
    p.hp++
    step('vampire', target, i, `${p.name} 체력 +1`)
  })
  if (victim.hp > 0 && !blocked) {
    if (fx.includes('swap') && others().length) {
      const spot = pick(others(), rng), other = g.players[spot]
      ;[victim.hp, other.hp] = [other.hp, victim.hp]
      step('swap', target, spot, `${victim.name} ↔ ${other.name} 체력 교환`)
    }
    if (fx.includes('magnet')) { victim.magnet = 3; step('magnet', target, target, `${victim.name}의 돌림판 칸이 3배`) }
  }
  g.owners.forEach((o) => { if (o !== target) g.players[o].stats.pranks++ })
  g.players.forEach((p) => { if (!p.hp && !p.stats.out) p.stats.out = g.turn })
  g.effects = []
  g.owners = []
  return shot
}

/** 방금 살아남은 사람이 한 번 더 당길 수 있는지. 옆 사람 쏘기까지 합쳐 한 차례에 두 번까지다. 남은 게 전부 실탄이어도 되고, 옆 사람을 쐈으면 안 된다. */
export const canRetry = (g: Game, shot: Shot) => !shot.hit && !g.again && shot.to === g.cur && g.chambers.length > 0
/** 한 번 더 당긴다. */
export function retry(g: Game) { g.again = true }
export function botRetry(g: Game, rng: Rng) {
  const risk = liveCount(g) / g.chambers.length
  // 거의 확실히 터질 때는 한 번 더 당겨서 옆 사람을 쏜다.
  if (risk >= 0.6) return rng() < 0.5
  return rng() < (risk <= 0.25 ? 0.4 : risk <= 0.4 ? 0.12 : 0) * (g.players[g.cur].hp > 1 ? 1 : 0.3)
}

/** 봇이 겨눌 자리. 내가 맞을 때와 빗나가서 벌을 받을 때 중 덜 아플 것 같은 쪽을 고르고, 옆 사람은 보호막이 없고 체력이 적은 쪽을 쏜다. */
export function botAim(g: Game, rng: Rng) {
  const hard = (i: number) => g.players[i].hp + (g.players[i].shield ? 10 : 0)
  return botDares(g, rng) ? shuffle(sides(g), rng).sort((a, b) => hard(a) - hard(b))[0] : g.cur
}
function botDares(g: Game, rng: Rng) {
  const [low, high] = damageOf(g.effects), hurt = g.insured ? 0 : (low + high) / 2
  if (g.peek) return g.peek === 'live' && hurt > 0
  const risk = liveCount(g) / g.chambers.length
  return risk * hurt > (1 - risk) * (0.7 + rng() * 0.8)
}

export interface Award { title: string; text: string; who: number[] }
/** 판이 끝나면 주는 상. 해당하는 사람이 없는 상은 빠진다. */
export function awards(players: Player[]): Award[] {
  const list: [string, (n: number) => string, (p: Player) => number][] = [
    ['강심장', (n) => `방아쇠를 당기고 ${n}번 살았다`, (p) => p.stats.lived],
    ['떠넘기기 장인', (n) => `내 카드 ${n}장이 남에게 터졌다`, (p) => p.stats.pranks],
    ['배짱왕', (n) => `한 번 더 당겨 ${n}번 살았다`, (p) => p.stats.dares],
    ['총알받이', (n) => `체력을 모두 ${n} 잃었다`, (p) => p.stats.taken],
  ]
  const out = list.flatMap(([title, text, score]) => {
    const top = Math.max(...players.map(score))
    return top ? [{ title, text: text(top), who: players.flatMap((p, i) => (score(p) === top ? [i] : [])) }] : []
  })
  const first = Math.min(...players.map((p) => p.stats.out || Infinity))
  if (players.length > 2 && first < Infinity) out.push({ title: '빠른 퇴근', text: `${first}차례 만에 탈락했다`, who: players.flatMap((p, i) => (p.stats.out === first ? [i] : [])) })
  return out
}

/** 봇은 맞을 확률이 높으면 몸을 사리고, 낮으면 독한 걸 넣어 남에게 넘긴다. */
export function botPick(g: Game, rng: Rng): number {
  if (rng() < 0.15) return Math.floor(rng() * g.hand.length)
  const risk = liveCount(g) / g.chambers.length
  const rank = (id: CardId) => {
    const kind = CARDS[id].kind
    if (id === 'clean') return g.effects.some((e) => CARDS[e].kind === 'bad') && risk >= 0.25 ? 4 : 0
    if (risk >= 0.34 && (id === 'pass' || id === 'shield')) return 5
    if (id === 'beer') return g.players[g.cur].hp === 1 ? 6 : 4
    if (id === 'toast') return g.players[g.cur].hp === 1 ? 5 : 2
    if (id === 'thief') return 4
    if (id === 'peek') return risk >= 0.25 ? 4 : 1
    if (id === 'coin') return risk >= 0.34 ? 5 : 0
    if (id === 'insure') return risk >= 0.5 ? 6 : 0
    if (id === 'random') return 2
    if (id === 'vampire') return g.players[g.cur].hp < g.hp ? 3 : 1
    if (risk >= 0.34) return id === 'reflect' || id === 'respin' ? 4 : kind === 'good' ? 3 : kind === 'odd' ? 2 : id === 'extra' ? 0 : 1
    return kind === 'bad' ? 3 : kind === 'odd' ? 2 : 1
  }
  let best = -1
  g.hand.forEach((id, i) => { if (best < 0 || rank(id) > rank(g.hand[best])) best = i })
  return best
}
