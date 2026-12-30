// 방장이 돌리는 진행 담당. 규칙(engine)과 시간을 맞추고, 바뀔 때마다 모두에게 화면 정보(View)를 보낸다.
import { HPS, MAX_HP, MODES, RATES, alive, anySide, botAim, botPick, botRetry, canRetry, fire, liveCount, newGame, play, retry, speedOf, spin, type CardId, type Game, type Mode, type Player, type Shot, type StepId } from './engine.ts'
import { later, setSpeed } from './clock.ts'
import { GUNS } from './gun.ts'
import { MAX_PLAYERS, net, send, sendTo, type Msg } from './net.ts'
import { THEMES } from './themes.ts'

export type Phase = 'lobby' | 'spin' | 'choose' | 'draw' | 'aim' | 'pull' | 'result' | 'fx' | 'more' | 'pass' | 'over'
export interface Seat { id: number; name: string; char: number; bot: boolean }
/** 화면에 필요한 전부. 어느 칸이 실탄인지는 넣지 않는다. */
export interface View {
  seq: number; phase: Phase; theme: number; gun: number; mode: Mode; dir: Game['dir']; rate: number; hp: number; code: string; seats: Seat[]
  /** 캐릭터를 고르지 않고 구경하는 사람들의 이름 */
  watchers: string[]
  players: Player[]; left: number; live: number; effects: CardId[]
  /** 고르는 중인 본인에게만 카드를 보내고, 남에게는 장수만 알 수 있게 null로 채운다. */
  hand: (CardId | null)[]
  cur: number; turn: number; ms: number
  /** 총이 겨누는 자리. 옆 사람을 쏠 때만 cur와 다르다. */
  mark: number
  /** 투시경으로 본 다음 총알. 본인에게만 보낸다. */
  peek: Game['peek']
  /** 게임 배속. ms는 배속을 곱하기 전의 시간이다. */
  speed: number
  /** 한 번 더 당기는 중 */
  again: boolean
  reloaded: boolean
  note: string
  /** 순서대로일 때는 돌림판을 돌리지 않으므로 없다. */
  wheel: { weights: number[]; winner: number; stop: number } | null
  played: CardId | null; shot: Shot | null
  /** 동전이나 랜덤카드에서 나온 것 */
  draw: Game['drawn']; insured: boolean
  /** phase가 fx일 때 shot.steps에서 지금 보여주는 장면 */
  step: number
}
const TIME = { spin: 3600, next: 1600, choose: 15000, draw: 2700, aim: 9000, pull: 750, point: 1700, click: 1900, bang: 3600, show: 2200, more: 7000, freeze: 1300, pass: 2900 }
/** 총에 맞은 뒤 카드마다 보여주는 시간. hit은 깨지는 하트 수만큼 늘어난다. */
const STEP: Partial<Record<StepId, number>> = { reflect: 2800, power: 1900, soft: 2600, shield: 1900, hit: 1900, shard: 2900, buddy: 2600, vampire: 2300, swap: 3400, dice: 2700, insure: 2400, magnet: 2100, miss: 2300 }
const BOT = { choose: 1500, aim: 2300, more: 1100 }
/** 앞의 여섯 개는 봇도 쓴다. */
export const EMOTES = ['😂', '😱', '👏', '😭', '😡', '🙏', '🖕', '🤬', '💩', '🤡', '🥱', '👎', 'ㅋㅋㅋ', '쫄?', '꺼져', '🍵', '?', '???', 'ㄷㄷ', 'ㅠㅠ', 'ㅇㅈ', 'ㄲㅂ', '🤔', '👀', '😎', '💀', '🔥', '❤️']
/** 캐릭터가 앉았다 일어났다 하는 티배깅 */
export const TEABAG = EMOTES.indexOf('🍵')
const EMOTE_GAP = 700

let phase: Phase = 'lobby'
let mode: Mode = 'order'
let theme = 0, gun = 0, rate = 0, hp = MAX_HP, seq = 0, ms = 0, timer = 0
let seats: Seat[] = []
let g: Game | null = null
let step = -1
/** 방아쇠를 당길 때 겨눈 자리 */
let mark: number | null = null
/** 동전이나 랜덤카드를 뽑기 전의 게임. 뽑는 동안 이걸 보여줘서 결과가 미리 새지 않는다. */
let frozen: Game | null = null
let wheel: View['wheel'] = null, played: CardId | null = null, draw: View['draw'] = null, shot: Shot | null = null
const names = new Map<number, string>()
let show: (v: View) => void = () => {}
let showEmote: (id: number, n: number) => void = () => {}
const emotedAt = new Map<number, number>()

/** 걸린 효과 없이 그냥 맞았으면 장면을 나누지 않는다. */
const plain = (s: Shot) => !s.steps.length || (s.steps.length === 1 && s.steps[0].id === 'hit')
const shownGame = () => (phase === 'draw' ? frozen : g)
/** 효과를 차례로 보여주는 동안은 그 장면까지만 반영된 모습을 보낸다. */
function shownPlayers() {
  const list = shownGame()?.players ?? []
  const snap = !shot ? null : phase === 'fx' ? shot.steps[step].after : phase === 'result' && !plain(shot) ? shot.before : null
  return snap ? list.map((p, i) => ({ ...p, ...snap[i] })) : list
}
const speed = () => (g && phase !== 'over' ? speedOf(g) : 1)
const view = (): View => {
  const g = shownGame()
  return {
  seq, phase, theme, gun, mode, dir: g?.dir ?? 1, rate, hp, code: net.code, seats, watchers: [...names].flatMap(([id, name]) => (seats.some((s) => s.id === id) ? [] : [name])), ms, speed: speed(), wheel, played, shot, step,
  players: shownPlayers(), left: g?.chambers.length ?? 0, live: g ? liveCount(g) : 0,
  effects: g?.effects ?? [], hand: g?.hand ?? [], cur: g?.cur ?? -1, turn: g?.turn ?? 0, again: g?.again ?? false, reloaded: g?.reloaded ?? false, note: g?.note ?? '',
  draw, insured: g?.insured ?? false, mark: mark ?? g?.cur ?? -1, peek: g?.peek ?? null,
  }
}
const hide = (v: View): View => ({ ...v, hand: v.hand.map(() => null), peek: null })
function push() {
  seq++
  const v = structuredClone(view()), hidden = hide(v)
  const own = phase === 'choose' || phase === 'aim' ? v.players[v.cur].id : -1
  for (const id of names.keys()) if (id !== 0) sendTo(id, { t: 'view', v: id === own ? v : hidden })
  show(own === 0 ? v : hidden)
}
function go(next: Phase, wait = 0, then?: () => void) {
  clearTimeout(timer)
  phase = next
  ms = wait
  setSpeed(speed())
  if (then) timer = later(then, wait)
  push()
}

const freeChar = () => THEMES[theme].chars.findIndex((_, i) => !seats.some((s) => s.char === i))
function sit(id: number, name: string, bot = false) {
  if (seats.length < MAX_PLAYERS) seats.push({ id, name, char: freeChar(), bot })
}
function addBot() {
  const id = Math.max(99, ...seats.map((s) => s.id)) + 1
  sit(id, '', true)
}

function nextSpin() {
  if (!g) return
  played = shot = draw = mark = null
  const got = spin(g, Math.random), order = g.mode === 'order'
  wheel = order ? null : { ...got, stop: 0.12 + Math.random() * 0.76 }
  go('spin', order ? TIME.next : TIME.spin, choose)
}
function choose() {
  if (!g) return
  if (!g.hand.length) return aim()
  if (g.players[g.cur].bot) go('choose', BOT.choose, () => load(botPick(g!, Math.random)))
  else go('choose', TIME.choose, () => load(-1))
}
function load(i: number) {
  frozen = structuredClone(g!)
  frozen.hand = []
  played = play(g!, i, Math.random)
  draw = g!.drawn
  if (!draw) return ready()
  go('draw', TIME.draw, () => {
    // 랜덤카드는 뽑힌 카드를 직접 쓴 것처럼 이어 간다.
    played = draw === 'heads' || draw === 'tails' ? null : draw as CardId
    ready()
  })
}
function ready() {
  if (g!.skip) go('pass', TIME.pass, nextSpin)
  else aim()
}
function aim() {
  // 고른 카드를 크게 보여주는 동안은 시간을 더 준다.
  const bot = g!.players[g!.cur].bot
  go('aim', (bot ? BOT.aim : TIME.aim) + (played ? TIME.show : 0), () => pull(bot ? botAim(g!, Math.random) : g!.cur))
}
/** 방아쇠를 당기는 순간. 모든 소리가 멎고, 잠깐 뒤에 결과가 나온다. 옆 사람을 쏘면 총이 건너갈 시간을 준다. */
function pull(at: number) {
  mark = at
  go('pull', at !== g!.cur ? TIME.point : TIME.pull, shoot)
}
function shoot() {
  shot = fire(g!, Math.random, mark ?? g!.cur)
  botReact(shot.hit)
  if (plain(shot)) go('result', shot.hit ? TIME.bang : TIME.click, settle)
  else go('result', TIME.freeze, () => showStep(0))
}
/** 총에 걸린 효과를 하나씩 보여준다. */
function showStep(i: number) {
  const s = shot?.steps[i]
  if (!g || !s) return settle()
  step = i
  go('fx', STEP[s.id]! + (s.id === 'hit' ? s.n * 300 : 0), () => showStep(i + 1))
}
function settle() {
  if (!g || !shot) return
  if (alive(g).length < 2) go('over')
  else if (canRetry(g, shot)) more()
  else nextSpin()
}
/** 살아남은 사람에게 한 번 더 당길지 묻는다. 봇은 당길 때만 보여준다. */
function more() {
  if (!g) return
  if (!g.players[g.cur].bot) return go('more', TIME.more, nextSpin)
  if (botRetry(g, Math.random)) go('more', BOT.more, dare)
  else nextSpin()
}
function dare() {
  retry(g!)
  g!.note = ''
  played = shot = draw = mark = null
  aim()
}

/** 반응은 화면 정보와 따로 보내서, 진행 중인 연출을 끊지 않는다. */
function emote(id: number, n: number) {
  const now = performance.now()
  if (!g?.players.some((p) => p.id === id) || !EMOTES[n] || now - (emotedAt.get(id) ?? -1e9) < EMOTE_GAP) return
  emotedAt.set(id, now)
  send({ t: 'emote', id, n })
  showEmote(id, n)
}
function botReact(hit: boolean) {
  const bots = g!.players.filter((p, i) => p.bot && i !== g!.cur), game = g
  if (!bots.length || Math.random() > (hit ? 0.55 : 0.15)) return
  const from = bots[Math.floor(Math.random() * bots.length)], list = hit ? [0, 1, 2] : [1, 4, 5]
  setTimeout(() => g === game && emote(from.id, list[Math.floor(Math.random() * 3)]), 500 + Math.random() * 900)
}

/** 방장 자신과 손님의 조작이 모두 여기로 온다. */
export function act(id: number, m: Msg) {
  const mine = g?.players[g.cur]?.id === id
  const host = id === 0
  if (m.t === 'emote') return emote(id, Number(m.n))
  if (m.t === 'hello') {
    names.set(id, String(m.name ?? '').trim().slice(0, 8) || '손님')
    // 게임 중에 들어온 사람에게만 보내서, 다른 사람의 연출을 끊지 않는다.
    phase === 'lobby' ? push() : sendTo(id, { t: 'view', v: hide(view()) })
  } else if (phase === 'lobby') {
    if (m.t === 'char') {
      const n = Number(m.n), me = seats.find((s) => s.id === id)
      if (!THEMES[theme].chars[n] || !names.has(id)) return
      const other = seats.find((s) => s.char === n)
      // 내 캐릭터를 다시 누르면 자리에서 일어나 관람한다.
      if (me && other === me) seats = seats.filter((s) => s !== me)
      else if (other && !other.bot) return
      else {
        // 봇의 캐릭터를 고르면 봇이 다른 캐릭터로 옮기고, 남은 캐릭터가 없으면 빠진다.
        const left = me ? me.char : freeChar()
        if (other && left < 0) seats = seats.filter((s) => s !== other)
        else if (other) other.char = left
        if (me) me.char = n
        else seats.push({ id, name: names.get(id)!, char: n, bot: false })
      }
    } else if (host && m.t === 'theme' && THEMES[Number(m.n)]) theme = Number(m.n)
    else if (host && m.t === 'gun' && GUNS[Number(m.n)]) gun = Number(m.n)
    else if (host && m.t === 'mode' && MODES[Number(m.n)]) mode = MODES[Number(m.n)].id
    else if (host && m.t === 'rate' && RATES.includes(Number(m.n))) rate = Number(m.n)
    else if (host && m.t === 'hp' && HPS.includes(Number(m.n))) hp = Number(m.n)
    else if (m.t === 'name') {
      const me = seats.find((s) => s.id === id), name = String(m.name ?? '').trim().slice(0, 8)
      if (!name || !names.has(id)) return
      if (me) me.name = name
      names.set(id, name)
    }
    else if (host && m.t === 'bot') addBot()
    else if (host && m.t === 'unbot') { const i = seats.findLastIndex((s) => s.bot); if (i >= 0) seats.splice(i, 1) }
    else if (host && m.t === 'start' && seats.length > 1) {
      g = newGame(seats.map((s) => ({ ...s, name: s.name || THEMES[theme].chars[s.char].name })), Math.random, rate, hp, mode)
      return nextSpin()
    } else return
    push()
  } else if (m.t === 'skip' && phase === 'spin' && g?.players.some((p) => p.id === id)) choose()
  else if (m.t === 'card' && phase === 'choose' && mine) load(Number(m.i))
  else if (m.t === 'fire' && phase === 'aim' && mine) pull(m.other ? anySide(g!, Math.random) : g!.cur)
  else if (m.t === 'more' && phase === 'more' && mine) m.y ? dare() : nextSpin()
  else if (m.t === 'again' && phase === 'over' && host) {
    g = null
    go('lobby')
  }
}

export function openRoom(name: string, bots: number, onView: (v: View) => void, onEmote: (id: number, n: number) => void) {
  closeRoom()
  show = onView
  showEmote = onEmote
  names.set(0, name)
  sit(0, name)
  for (let i = 0; i < bots; i++) addBot()
  net.info = () => ({ name: names.get(0) ?? '', players: seats.filter((s) => !s.bot).length, watchers: view().watchers.length, playing: phase !== 'lobby' })
  net.onMessage = (from, m) => { if (from !== 0) act(from, m) }
  net.onLeave = (id) => {
    names.delete(id)
    const p = g?.players.find((x) => x.id === id)
    seats = seats.filter((s) => s.id !== id)
    if (p) {
      // 나간 사람은 봇이 이어서 한다. 번호를 비워 둬야 그 자리로 새로 온 사람과 섞이지 않는다.
      p.bot = true
      p.id = -1 - id
      if (g!.players[g!.cur] === p && phase === 'choose') return choose()
      if (g!.players[g!.cur] === p && phase === 'aim') return aim()
      if (g!.players[g!.cur] === p && phase === 'more') return nextSpin()
    }
    // 관람하던 사람이 나갈 때는 진행 중인 연출을 끊지 않는다.
    if (p || phase === 'lobby') push()
  }
  push()
}
/** 온라인 방이 열린 뒤 방 코드를 화면에 알린다. */
export const announce = push
export function closeRoom() {
  clearTimeout(timer)
  phase = 'lobby'
  seats = []
  names.clear()
  g = frozen = wheel = played = shot = draw = mark = null
}
