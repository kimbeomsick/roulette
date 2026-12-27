// 방장이 돌리는 진행 담당. 규칙(engine)과 시간을 맞추고, 바뀔 때마다 모두에게 화면 정보(View)를 보낸다.
import { alive, botPick, fire, liveCount, newGame, play, spin, type CardId, type Game, type Player, type Shot } from './engine.ts'
import { MAX_PLAYERS, net, send, type Msg } from './net.ts'
import { THEMES } from './themes.ts'

export type Phase = 'lobby' | 'spin' | 'choose' | 'aim' | 'result' | 'over'
export interface Seat { id: number; name: string; char: number; bot: boolean }
/** 화면에 필요한 전부. 어느 칸이 실탄인지는 넣지 않는다. */
export interface View {
  seq: number; phase: Phase; theme: number; code: string; seats: Seat[]
  players: Player[]; left: number; live: number; effects: CardId[]; hand: CardId[]
  cur: number; turn: number; ms: number
  wheel: { weights: number[]; winner: number; stop: number } | null
  played: CardId | null; shot: Shot | null
}
const TIME = { spin: 3600, choose: 15000, aim: 6000, click: 1900, bang: 3600 }
const BOT = { choose: 1500, aim: 1100 }

let phase: Phase = 'lobby'
let theme = 0, seq = 0, ms = 0, timer = 0
let seats: Seat[] = []
let g: Game | null = null
let wheel: View['wheel'] = null, played: CardId | null = null, shot: Shot | null = null
const names = new Map<number, string>()
let show: (v: View) => void = () => {}

const view = (): View => ({
  seq, phase, theme, code: net.code, seats, ms, wheel, played, shot,
  players: g?.players ?? [], left: g?.chambers.length ?? 0, live: g ? liveCount(g) : 0,
  effects: g?.effects ?? [], hand: g?.hand ?? [], cur: g?.cur ?? -1, turn: g?.turn ?? 0,
})
function push() {
  seq++
  const v = structuredClone(view())
  send({ t: 'view', v })
  show(v)
}
function go(next: Phase, wait = 0, then?: () => void) {
  clearTimeout(timer)
  phase = next
  ms = wait
  if (then) timer = window.setTimeout(then, wait)
  push()
}

const freeChar = () => THEMES[theme].chars.findIndex((_, i) => !seats.some((s) => s.char === i))
function sit(id: number, name: string, bot = false) {
  if (seats.some((s) => s.id === id)) return
  if (seats.length >= MAX_PLAYERS) {
    const i = seats.findLastIndex((s) => s.bot)
    if (bot || i < 0) return
    seats.splice(i, 1)
  }
  seats.push({ id, name, char: freeChar(), bot })
}
function addBot() {
  const id = Math.max(99, ...seats.map((s) => s.id)) + 1
  sit(id, '', true)
}

function nextSpin() {
  if (!g) return
  played = shot = null
  wheel = { ...spin(g, Math.random), stop: 0.12 + Math.random() * 0.76 }
  go('spin', TIME.spin, choose)
}
function choose() {
  if (!g) return
  if (!g.hand.length) return aim()
  if (g.players[g.cur].bot) go('choose', BOT.choose, () => load(botPick(g!, Math.random)))
  else go('choose', TIME.choose, () => load(-1))
}
function load(i: number) {
  played = play(g!, i, Math.random)
  aim()
}
function aim() {
  go('aim', g!.players[g!.cur].bot ? BOT.aim : TIME.aim, shoot)
}
function shoot() {
  shot = fire(g!, Math.random)
  const wait = shot.hit ? TIME.bang : TIME.click
  go('result', wait, () => (alive(g!).length > 1 ? nextSpin() : go('over')))
}

/** 방장 자신과 손님의 조작이 모두 여기로 온다. */
export function act(id: number, m: Msg) {
  const mine = g?.players[g.cur]?.id === id
  const host = id === 0
  if (m.t === 'hello') {
    names.set(id, String(m.name ?? '').trim().slice(0, 8) || '손님')
    if (phase === 'lobby') sit(id, names.get(id)!)
    push()
  } else if (phase === 'lobby') {
    if (m.t === 'char') {
      const n = Number(m.n), me = seats.find((s) => s.id === id)
      if (!me || !THEMES[theme].chars[n]) return
      const other = seats.find((s) => s.char === n)
      if (other && !other.bot) return
      if (other) other.char = me.char
      me.char = n
    } else if (host && m.t === 'theme' && THEMES[Number(m.n)]) theme = Number(m.n)
    else if (host && m.t === 'bot') addBot()
    else if (host && m.t === 'unbot') { const i = seats.findLastIndex((s) => s.bot); if (i >= 0) seats.splice(i, 1) }
    else if (host && m.t === 'start' && seats.length > 1) {
      net.open = false
      g = newGame(seats.map((s) => ({ ...s, name: s.name || THEMES[theme].chars[s.char].name })), Math.random)
      return nextSpin()
    } else return
    push()
  } else if (m.t === 'skip' && phase === 'spin') choose()
  else if (m.t === 'card' && phase === 'choose' && mine) load(Number(m.i))
  else if (m.t === 'fire' && phase === 'aim' && mine) shoot()
  else if (m.t === 'again' && phase === 'over' && host) {
    g = null
    net.open = true
    for (const [id, name] of names) sit(id, name)
    go('lobby')
  }
}

export function openRoom(name: string, bots: number, onView: (v: View) => void) {
  closeRoom()
  show = onView
  names.set(0, name)
  sit(0, name)
  for (let i = 0; i < bots; i++) addBot()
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
    }
    push()
  }
  push()
}
export function closeRoom() {
  clearTimeout(timer)
  phase = 'lobby'
  seats = []
  names.clear()
  g = wheel = played = shot = null
}
