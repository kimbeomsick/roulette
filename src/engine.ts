// 게임 규칙만 있는 파일. 화면도 통신도 모른다. 방장의 브라우저에서만 돌아간다.
export const MAX_HP = 3
export const CHAMBERS = 6
/** 이만큼 살아 있거나 이 차례가 지나면 실탄이 2발씩 들어가 판이 늘어지지 않는다. */
export const CROWD = 5
export const SUDDEN_TURN = 30

export type CardId = 'power' | 'extra' | 'shard' | 'magnet' | 'seal' | 'soft' | 'shield' | 'reflect' | 'swap' | 'respin'
export interface Card { name: string; icon: string; kind: 'bad' | 'good' | 'odd'; text: string; now?: boolean; stack?: boolean }
export const CARDS: Record<CardId, Card> = {
  power: { name: '강장탄', icon: '💥', kind: 'bad', text: '맞으면 피해 +1', stack: true },
  extra: { name: '한 발 더', icon: '🔴', kind: 'bad', text: '지금 바로 실탄을 1발 더 넣는다', now: true },
  shard: { name: '파편탄', icon: '✴️', kind: 'bad', text: '맞으면 다른 한 명도 피해 1 (탈락은 안 함)' },
  magnet: { name: '자석탄', icon: '🧲', kind: 'bad', text: '맞은 사람은 3바퀴 동안 돌림판 칸이 3배' },
  seal: { name: '봉인탄', icon: '🔒', kind: 'bad', text: '맞은 사람은 다음 차례에 카드를 못 받는다' },
  soft: { name: '솜탄', icon: '🧸', kind: 'good', text: '맞아도 피해 −1' },
  shield: { name: '방패탄', icon: '🛡️', kind: 'good', text: '맞은 사람은 다음 피해를 한 번 막는다' },
  reflect: { name: '반사탄', icon: '🪞', kind: 'odd', text: '맞으면 직전에 쏜 사람이 대신 맞는다' },
  swap: { name: '뒤바꿈탄', icon: '🔀', kind: 'odd', text: '맞고 살아남으면 무작위 한 명과 체력을 바꾼다' },
  respin: { name: '재장전', icon: '🔄', kind: 'good', text: '지금 바로 탄창을 6칸으로 다시 섞는다', now: true },
}
const IDS = Object.keys(CARDS) as CardId[]

export interface Player {
  id: number; name: string; char: number; bot: boolean
  hp: number; shield: boolean; sealed: boolean; magnet: number
}
export interface Game {
  players: Player[]
  /** 남은 칸. 앞에서부터 나가고 true가 실탄이다. 손님에게는 보내지 않는다. */
  chambers: boolean[]
  effects: CardId[]
  hand: CardId[]
  /** 지금 차례와 직전에 쏜 사람의 자리. 없으면 -1 */
  cur: number
  prev: number
  turn: number
}
export interface Shot { hit: boolean; hurt: number[]; lines: string[] }
export type Rng = () => number
/** 지금 총에 맞으면 깎이는 체력 */
export function damageOf(fx: CardId[]) {
  const count = (id: CardId) => fx.filter((x) => x === id).length
  return Math.min(MAX_HP, Math.max(0, 1 + count('power') - count('soft')))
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

export function newGame(seats: Pick<Player, 'id' | 'name' | 'char' | 'bot'>[], rng: Rng): Game {
  return {
    players: seats.map(({ id, name, char, bot }) => ({ id, name, char, bot, hp: MAX_HP, shield: false, sealed: false, magnet: 0 })),
    chambers: load(seats.length >= CROWD ? 2 : 1, rng), effects: [], hand: [], cur: -1, prev: -1, turn: 0,
  }
}
export const alive = (g: Game) => g.players.filter((p) => p.hp > 0)
export const liveCount = (g: Game) => g.chambers.filter(Boolean).length

/** 돌림판 칸의 크기. 셋 이상 남으면 방금 쏜 사람은 빠진다. */
export function weights(g: Game): number[] {
  const many = alive(g).length > 2
  return g.players.map((p, i) => (p.hp <= 0 || (many && i === g.prev) ? 0 : p.magnet > 0 ? 3 : 1))
}

/** 돌림판을 돌려 다음 사람을 정하고 카드를 나눠 준다. */
export function spin(g: Game, rng: Rng): { weights: number[]; winner: number } {
  const w = weights(g)
  let r = rng() * w.reduce((a, b) => a + b, 0)
  let winner = w.findIndex((x) => (r -= x) < 0)
  if (winner < 0) winner = w.findLastIndex((x) => x > 0)
  g.turn++
  g.cur = winner
  for (const p of g.players) if (p.magnet > 0) p.magnet--
  const p = g.players[winner]
  g.hand = []
  if (p.sealed) p.sealed = false
  else {
    const deck = IDS.filter((id) => {
      if (id === 'extra') return g.chambers.includes(false)
      if (id === 'reflect' && !(g.players[g.prev]?.hp > 0 && g.prev !== g.cur)) return false
      return CARDS[id].stack || !g.effects.includes(id)
    })
    // 몸을 사리는 카드가 흔하면 판이 늘어져서, 나머지보다 드물게 나온다.
    const common = deck.flatMap((id) => (CARDS[id].kind === 'good' ? [id] : [id, id, id]))
    g.hand = [...new Set(shuffle(common, rng))].slice(0, 3)
  }
  return { weights: w, winner }
}

/** 카드 한 장을 총에 넣는다. 범위를 벗어난 번호는 넣지 않고 넘어간다. */
export function play(g: Game, index: number, rng: Rng): CardId | null {
  const id = g.hand[index] ?? null
  g.hand = []
  if (id === 'extra') {
    const blanks = g.chambers.flatMap((live, i) => (live ? [] : [i]))
    if (blanks.length) g.chambers[pick(blanks, rng)] = true
  } else if (id === 'respin') g.chambers = load(Math.max(1, liveCount(g)), rng)
  else if (id) g.effects.push(id)
  return id
}

function damage(p: Player, n: number, lines: string[]): boolean {
  if (n <= 0) return false
  if (p.shield) {
    p.shield = false
    lines.push(`${p.name}의 방패가 막았다`)
    return false
  }
  p.hp = Math.max(0, p.hp - n)
  lines.push(p.hp ? `${p.name} 체력 −${n}` : `${p.name} 탈락!`)
  return true
}

export function fire(g: Game, rng: Rng): Shot {
  const hit = g.chambers.shift() ?? false
  const shooter = g.cur
  const shot: Shot = { hit, hurt: [], lines: [] }
  if (!hit) {
    if (g.effects.length) shot.lines.push(`총에 걸린 효과 ${g.effects.length}개가 다음 사람에게 넘어간다`)
    g.prev = shooter
    return shot
  }
  const fx = g.effects
  let target = shooter
  if (fx.includes('reflect') && g.prev !== shooter && g.players[g.prev]?.hp > 0) {
    target = g.prev
    shot.lines.push(`반사! ${g.players[target].name}에게 튕겼다`)
  }
  const victim = g.players[target]
  const n = damageOf(fx)
  if (!n) shot.lines.push('솜탄이라 아프지 않다')
  if (damage(victim, n, shot.lines)) shot.hurt.push(target)

  const others = () => g.players.flatMap((p, i) => (p.hp > 0 && i !== target ? [i] : []))
  if (fx.includes('shard')) {
    const spots = others().filter((i) => g.players[i].hp > 1)
    if (spots.length) {
      const i = pick(spots, rng)
      if (damage(g.players[i], 1, shot.lines)) shot.hurt.push(i)
    }
  }
  if (victim.hp > 0) {
    if (fx.includes('swap') && others().length) {
      const other = g.players[pick(others(), rng)]
      ;[victim.hp, other.hp] = [other.hp, victim.hp]
      shot.lines.push(`${victim.name} ↔ ${other.name} 체력 교환`)
    }
    if (fx.includes('shield')) { victim.shield = true; shot.lines.push(`${victim.name} 방패 획득`) }
    if (fx.includes('magnet')) { victim.magnet = 3; shot.lines.push(`${victim.name}에게 자석이 붙었다`) }
    if (fx.includes('seal')) { victim.sealed = true; shot.lines.push(`${victim.name}의 다음 카드가 봉인됐다`) }
  }
  g.effects = []
  g.chambers = load(g.turn >= SUDDEN_TURN || alive(g).length >= CROWD ? 2 : 1, rng)
  g.prev = shooter
  return shot
}

/** 봇은 맞을 확률이 높으면 몸을 사리고, 낮으면 독한 걸 넣어 남에게 넘긴다. */
export function botPick(g: Game, rng: Rng): number {
  if (rng() < 0.15) return Math.floor(rng() * g.hand.length)
  const risk = liveCount(g) / g.chambers.length
  const rank = (id: CardId) => {
    const kind = CARDS[id].kind
    if (risk >= 0.34) return id === 'reflect' || id === 'respin' ? 4 : kind === 'good' ? 3 : kind === 'odd' ? 2 : id === 'extra' ? 0 : 1
    return kind === 'bad' ? 3 : kind === 'odd' ? 2 : 1
  }
  let best = -1
  g.hand.forEach((id, i) => { if (best < 0 || rank(id) > rank(g.hand[best])) best = i })
  return best
}
