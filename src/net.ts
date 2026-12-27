// 방장의 브라우저가 서버 역할을 하는 멀티. 중개 서버는 서로를 찾을 때만 쓰고, 그 뒤로는 브라우저끼리 직접 주고받는다.
import type { DataConnection, Peer } from 'peerjs'

export const MAX_PLAYERS = 8
const PREFIX = 'ind-roulette-4-' // 숫자는 통신 규격 번호다. 규격이 바뀌면 올려서 옛 버전과 섞이지 않게 한다.
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789' // 헷갈리는 글자는 뺐다.
const TIMEOUT = 12000

export interface Msg { t: string; [key: string]: any }

export const net = {
  role: 'solo' as 'solo' | 'host' | 'guest',
  /** 방장은 0번이다. */
  slot: 0,
  code: '',
  /** 새 사람을 받는지. 게임 중에는 막는다. */
  open: true,
  onMessage: (_from: number, _m: Msg) => {},
  /** 방장은 나간 사람의 번호를, 손님은 방장이 사라지면 0을 받는다. */
  onLeave: (_slot: number) => {},
  /** 방이 닫히거나 들어가지 못했을 때 */
  onFail: (_text: string) => {},
}

let peer: Peer | null = null
let links = new Map<number, { c: DataConnection; seen: number }>()
let beat = 0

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
  Object.assign(net, { role: 'host', slot: 0, code, open: true })
  p.on('error', (e) => console.warn('[net]', e.type)) // 이미 이어진 친구와는 계속 된다.
  p.on('disconnected', () => !p.destroyed && p.reconnect())
  p.on('connection', (c) =>
    c.on('open', () => {
      const slot = [1, 2, 3, 4, 5, 6, 7].find((n) => !links.has(n))
      if (!net.open || slot === undefined) {
        c.send({ t: 'no', text: net.open ? '방이 꽉 찼다' : '이미 게임 중이다. 판이 끝나면 들어와라' })
        setTimeout(() => c.close(), 800)
        return
      }
      bind(slot, c)
      c.send({ t: 'you', slot })
    }),
  )
  watch()
  return code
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
  Object.assign(net, { role: 'solo', slot: 0, code: '', open: true })
}
addEventListener('pagehide', leaveNet)
