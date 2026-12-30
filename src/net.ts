// 방장의 브라우저가 서버 역할을 하는 멀티. 중개 서버는 서로를 찾을 때만 쓰고, 그 뒤로는 브라우저끼리 직접 주고받는다.
import type { DataConnection, Peer } from 'peerjs'

export const MAX_PLAYERS = 8
/** 방장 말고 들어올 수 있는 사람 수. 관람하는 사람까지 포함한다. */
const MAX_GUESTS = 15
const PREFIX = 'ind-roulette-9-' // 숫자는 통신 규격 번호다. 규격이 바뀌면 올려서 옛 버전과 섞이지 않게 한다.
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' // 헷갈리는 글자는 뺐다.
const TIMEOUT = 12000
/** 방 목록에 올릴 수 있는 방 수. 중개 서버는 목록을 주지 않으므로, 공개 방이 게시판 번호를 하나씩 맡고 찾는 사람이 모든 번호에 물어본다. */
const BOARDS = 12
const boardId = (n: number) => `${PREFIX}list-${n}`

export interface Msg { t: string; [key: string]: any }

/** 방 목록 한 줄 */
export interface RoomInfo { code: string; name: string; players: number; watchers: number; playing: boolean }

export const net = {
  role: 'solo' as 'solo' | 'host' | 'guest',
  /** 방장은 0번이다. */
  slot: 0,
  code: '',
  /** 방 목록에 공개할지 */
  listed: true,
  /** 목록에 보여줄 내용. 방장이 채운다. */
  info: (): Omit<RoomInfo, 'code'> => ({ name: '', players: 0, watchers: 0, playing: false }),
  onMessage: (_from: number, _m: Msg) => {},
  /** 방장은 나간 사람의 번호를, 손님은 방장이 사라지면 0을 받는다. */
  onLeave: (_slot: number) => {},
  /** 방이 닫히거나 들어가지 못했을 때 */
  onFail: (_text: string) => {},
}

let peer: Peer | null = null
let links = new Map<number, { c: DataConnection; seen: number }>()
let beat = 0
let board: Peer | null = null

const errorText = (type: string) =>
  ({
    'peer-unavailable': '그런 방이 없다. 코드를 다시 확인해라',
    network: '중개 서버에 연결하지 못했다. 인터넷을 확인해라',
    'server-error': '중개 서버가 응답하지 않는다. 잠시 뒤 다시 해라',
    'browser-incompatible': '이 브라우저는 같이 하기를 지원하지 않는다',
  })[type] ?? '연결이 끊겼다'

function drop(slot: number) {
  const l = links.get(slot)
  if (!l) return
  links.delete(slot)
  l.c.close()
  net.onLeave(slot)
}
function watch() {
  clearInterval(beat)
  beat = window.setInterval(() => {
    for (const [slot, l] of links) {
      if (performance.now() - l.seen > TIMEOUT) drop(slot)
      else if (l.c.open) l.c.send({ t: 'ping' })
    }
  }, 2000)
}
function bind(slot: number, c: DataConnection) {
  const l = { c, seen: performance.now() }
  links.set(slot, l)
  c.on('data', (d) => {
    l.seen = performance.now()
    const m = d as Msg
    if (links.get(slot) === l && m && typeof m.t === 'string' && m.t !== 'ping') net.onMessage(slot, m)
  })
  c.on('close', () => links.get(slot) === l && drop(slot))
  c.on('error', () => links.get(slot) === l && drop(slot))
}

export async function hostRoom(): Promise<string> {
  leaveNet()
  const { Peer } = await import('peerjs')
  const code = Array.from(crypto.getRandomValues(new Uint8Array(5)), (n) => LETTERS[n % LETTERS.length]).join('')
  const p = (peer = new Peer(PREFIX + code))
  await new Promise<void>((ok, no) => {
    p.once('open', () => ok())
    p.once('error', (e) => no(new Error(errorText(e.type))))
  })
  if (peer !== p) throw new Error('취소했다')
  Object.assign(net, { role: 'host', slot: 0, code })
  p.on('error', (e) => console.warn('[net]', e.type)) // 이미 이어진 친구와는 계속 된다.
  p.on('disconnected', () => !p.destroyed && p.reconnect())
  p.on('connection', (c) =>
    c.on('open', () => {
      const slot = Array.from({ length: MAX_GUESTS }, (_, i) => i + 1).find((n) => !links.has(n))
      if (slot === undefined) {
        c.send({ t: 'no', text: '방이 꽉 찼다' })
        setTimeout(() => c.close(), 800)
        return
      }
      bind(slot, c)
      c.send({ t: 'you', slot })
    }),
  )
  watch()
  setListed(net.listed)
  return code
}

/** 방을 목록에 올리거나 내린다. */
export function setListed(on: boolean) {
  net.listed = on
  board?.destroy()
  board = null
  if (on && peer && net.role === 'host') void post(peer, 0)
}
/** 비어 있는 게시판 번호를 찾아 맡는다. 모두 찼으면 목록에 없을 뿐, 초대 코드로는 들어올 수 있다. */
async function post(room: Peer, n: number) {
  const { Peer } = await import('peerjs')
  if (n >= BOARDS || peer !== room || !net.listed || board) return
  const p = (board = new Peer(boardId(n)))
  p.on('error', (e) => {
    if (e.type !== 'unavailable-id' || board !== p) return
    p.destroy()
    board = null
    void post(room, n + 1)
  })
  p.on('disconnected', () => board === p && !p.destroyed && p.reconnect())
  p.on('connection', (c) => c.on('open', () => { c.send({ t: 'room', ...net.info(), code: net.code }); setTimeout(() => c.close(), 1000) }))
}
/** 공개된 방을 찾는다. 찾는 대로 onRoom을 부르고, 다 물어보면 onDone을 부른다. 돌려준 함수를 부르면 그만둔다. */
export function findRooms(onRoom: (r: RoomInfo) => void, onDone: (ok: boolean) => void) {
  let p: Peer | null = null, left = BOARDS, over = false
  const stop = () => { over = true; clearTimeout(late); p?.destroy() }
  const end = (ok: boolean) => { if (!over) { stop(); onDone(ok) } }
  const late = setTimeout(() => end(!!p?.open), 9000)
  const answered = () => { if (!--left) end(true) }
  void import('peerjs').then(({ Peer }) => {
    if (over) return
    p = new Peer()
    // 비어 있는 번호는 peer-unavailable로 돌아온다.
    p.on('error', (e) => (e.type === 'peer-unavailable' ? answered() : end(false)))
    p.once('open', () => {
      for (let n = 0; n < BOARDS; n++) p!.connect(boardId(n), { reliable: true, serialization: 'json' }).once('data', (d) => {
        const m = d as Msg
        if (over) return
        if (m?.t === 'room' && /^[A-Z0-9]{5}$/.test(m.code)) onRoom({ code: m.code, name: String(m.name).slice(0, 8), players: Number(m.players) || 0, watchers: Number(m.watchers) || 0, playing: !!m.playing })
        answered()
      })
    })
  }, () => end(false))
  return stop
}

export async function joinRoom(code: string): Promise<void> {
  leaveNet()
  const { Peer } = await import('peerjs')
  const p = (peer = new Peer())
  await new Promise<void>((ok, no) => {
    const fail = (text: string) => no(new Error(text))
    const late = setTimeout(() => fail('연결하지 못했다. 서로의 인터넷이 직접 연결을 막는 것 같다'), 20000)
    p.on('error', (e) => fail(errorText(e.type)))
    p.once('open', () => {
      const c = p.connect(PREFIX + code, { reliable: true, serialization: 'json' })
      c.once('data', (d) => {
        clearTimeout(late)
        const m = d as Msg
        if (m.t !== 'you') return fail(String(m.text ?? '들어가지 못했다'))
        Object.assign(net, { role: 'guest', slot: m.slot, code })
        bind(0, c)
        ok()
      })
      c.once('close', () => fail('방이 닫혔다'))
    })
  })
  if (peer !== p) throw new Error('취소했다')
  watch()
}

/** 손님은 방장에게, 방장은 모두에게 보낸다. */
export function send(m: Msg, except = -1) {
  for (const [slot, l] of links) if (slot !== except && l.c.open) l.c.send(m)
}
export function sendTo(slot: number, m: Msg) {
  const l = links.get(slot)
  if (l?.c.open) l.c.send(m)
}
export function leaveNet() {
  clearInterval(beat)
  links = new Map()
  peer?.destroy()
  peer = null
  board?.destroy()
  board = null
  Object.assign(net, { role: 'solo', slot: 0, code: '' })
}
addEventListener('pagehide', leaveNet)
