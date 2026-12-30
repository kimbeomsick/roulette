import './style.css'
import { CARDS, CHAMBERS, HPS, MODES, RATES, awards, damageOf, nextSeat, sides, type CardId, type StepId } from './engine.ts'
import { CARD_OUT, IMPACT, liftDelay } from './acts.ts'
import { clock, later, setSpeed } from './clock.ts'
import { GUNS } from './gun.ts'
import { MAX_PLAYERS, findRooms, hostRoom, joinRoom, leaveNet, net, send, setListed, type Msg, type RoomInfo } from './net.ts'
import { FILTERS, RES } from './retro.ts'
import { EMOTES, TEABAG, act, announce, closeRoom, openRoom, type View } from './room.ts'
import { music, setMusic, sfx, sound, toggleMusic, toggleSound } from './sound.ts'
import { Stage, mapShots, portrait } from './stage.ts'
import { THEMES } from './themes.ts'

/** 빌드한 시각. vite.config.js가 채운다. */
declare const __BUILT__: string
const app = document.getElementById('app')!
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const $ = (q: string) => app.querySelector<HTMLElement>(q)

let view: View | null = null
/** 직전 화면. 체력이 얼마나 변했는지 견준다. */
let was: View | null = null
let note = ''
let busy = false
let help = false
/** 화면 필터 창이 열렸는지, 고른 값은 이 기기에만 저장한다. 처음에는 브라운관 TV에 360p */
let looking = false
const look = { res: Number(localStorage.getItem('roulette-res') ?? 1), filter: Number(localStorage.getItem('roulette-filter') ?? 2) }
let myName = localStorage.getItem('roulette-name') ?? ''
let stage: Stage

/** 내 조작은 방장이면 바로, 손님이면 방장에게 보낸다. */
function tell(m: Msg) {
  if (net.role === 'guest') send(m)
  else act(0, m)
}

// ---------- 첫 화면 ----------
let menu: 'main' | 'multi' | 'join' = 'main'
/** 친구와 하는 방인지. 온라인 연결을 기다리는 동안에도 방 화면을 먼저 보여준다. */
let multi = false
const link = new URLSearchParams(location.search).get('room') ?? ''
if (link) menu = 'join'

const MENUS = {
  main: () => `<button class="main" data-do="multi">멀티하기</button><button data-do="solo">혼자하기</button>`,
  multi: () => `<button class="main" data-do="make">방 만들기</button><button data-do="join">방 들어가기</button><button class="back" data-do="back">뒤로</button>`,
  join: () => `<section class="rooms" id="rooms" aria-live="polite">${roomsHtml()}</section><form id="join">
      <label>초대 코드<input id="code" maxlength="5" required autocomplete="off" placeholder="5글자" value="${esc(link)}"></label>
      <label>내 이름<input id="name" maxlength="8" required autocomplete="off" placeholder="8글자까지" value="${esc(myName)}"></label>
      <button class="main">들어가기</button></form><button class="back" data-do="back">뒤로</button>`,
}
let rooms: RoomInfo[] = [], seeking: 'on' | 'done' | 'fail' = 'done', stopSeek = () => {}
function roomsHtml() {
  const list = rooms.map((r) => `<button data-do="enter" data-code="${r.code}"><b>${esc(r.name)}의 방</b><span>${r.players}명${r.watchers ? `, 관람 ${r.watchers}명` : ''}</span><em class="${r.playing ? 'busy' : ''}">${r.playing ? '게임 중' : '대기 중'}</em></button>`).join('')
  const empty = { on: '방을 찾는 중…', done: '지금 열린 공개 방이 없다', fail: '방 목록을 불러오지 못했다' }[seeking]
  return `<h2>열린 방<button data-do="seek" ${seeking === 'on' ? 'disabled' : ''}>${seeking === 'on' ? '찾는 중…' : '새로고침'}</button></h2>${list ? `<div>${list}</div>` : `<p>${empty}</p>`}`
}
/** 공개된 방을 찾는다. 이름을 쓰는 중일 수 있으므로 목록 부분만 새로 그린다. */
function seek() {
  stopSeek()
  rooms = []
  seeking = 'on'
  const draw = () => { const box = $('#rooms'); if (box) box.innerHTML = roomsHtml() }
  stopSeek = findRooms((r) => { rooms.push(r); draw() }, (ok) => { seeking = ok ? 'done' : 'fail'; draw() })
  draw()
}
function enter(code: string) {
  if (busy) return
  stopSeek()
  setName((document.getElementById('name') as HTMLInputElement).value)
  void connect(() => joinRoom(code), guestReady, home)
}
function home() {
  view = null
  setSpeed(1)
  document.body.dataset.theme = 'salon'
  document.body.dataset.phase = 'home'
  tension(null)
  stage.idle()
  app.innerHTML = `<main class="home"><h1>돌려돌려 <em>룰렛</em></h1><div class="menu">${MENUS[menu]()}</div><p class="note" role="status">${esc(note)}</p><p class="built">최신 업데이트 ${__BUILT__}</p></main>`
  menu === 'join' ? seek() : stopSeek()
}
function go(to: typeof menu) {
  menu = to
  note = ''
  home()
  app.querySelector<HTMLInputElement>('input:placeholder-shown')?.focus()
}
function setName(name: string) {
  myName = name.trim()
  localStorage.setItem('roulette-name', myName)
}
/** 방 화면을 연다. 친구와 하는 방이면 바로 온라인 방도 열어 초대 코드를 받는다. */
function room(withFriends: boolean) {
  multi = withFriends
  note = ''
  leaveNet()
  openRoom(myName || (multi ? '방장' : '나'), multi ? 0 : 5, render, emote)
  if (multi) create()
}
const create = () => connect(hostRoom, announce, announce)
async function connect(work: () => Promise<unknown>, done: () => void, fail: () => void) {
  if (busy) return
  busy = true
  if (view) announce()
  else $('.note')!.textContent = '연결하는 중…'
  try {
    await work()
    note = ''
    busy = false
    done()
  } catch (e) {
    note = e instanceof Error ? e.message : '연결하지 못했다'
    leaveNet()
    busy = false
    fail()
  }
}
function guestReady() {
  net.onMessage = (_from, m) => { if (m.t === 'view') render(m.v as View); else if (m.t === 'emote') emote(Number(m.id), Number(m.n)) }
  net.onLeave = () => { leaveNet(); note = '방장이 나가서 방이 닫혔다'; menu = 'main'; home(); tools() }
  send({ t: 'hello', name: myName })
}
function quit() {
  closeRoom()
  leaveNet()
  note = ''
  menu = 'main'
  home()
}

// ---------- 대기실 ----------
function lobby(v: View) {
  const host = net.role !== 'guest', lock = host ? '' : 'disabled'
  const mine = v.seats.find((s) => s.id === net.slot), open = !!v.code
  const box = (title: string, body: string, side = '', cls = '') => `<section class="box ${cls}"><h3>${title}${side}</h3>${body}</section>`
  const pick = (what: string, list: number[], now: number, text: (n: number) => string) =>
    `<div class="pick" role="group">${list.map((n) => `<button data-do="${what}" data-n="${n}" aria-pressed="${n === now}" ${lock}>${text(n)}</button>`).join('')}</div>`
  const chars = `<div class="chars">${THEMES[v.theme].chars.map((c, i) => {
    const s = v.seats.find((x) => x.char === i)
    const who = !s ? '' : s.bot ? '봇' : esc(s.name)
    return `<button data-do="char" data-n="${i}" style="--c:${c.color}" class="${!s ? '' : s.bot ? 'bot' : 'human'} ${s && s === mine ? 'mine' : ''}" ${s && !s.bot && s !== mine ? 'disabled' : ''}><b>${c.name}</b>${portrait(v.theme, i)}<span>${who || '비어 있음'}</span></button>`
  }).join('')}</div>`
  const maps = `<div class="maps" role="group">${THEMES.map((t, i) => `<button data-do="theme" data-n="${i}" aria-pressed="${i === v.theme}" ${lock} ><img src="${mapShots()[i]}" alt="" draggable="false"><b>${t.name}</b></button>`).join('')}</div>`
  const invite = `<div class="invite"><span>${open ? `초대 코드 <b>${v.code}</b>` : busy ? '초대 코드를 만드는 중…' : '초대 코드를 만들지 못했다'}</span><button data-do="copy" ${open ? '' : 'disabled'}>초대 링크 복사</button></div>${host ? `<button class="listed" data-do="listed" aria-pressed="${net.listed}">방 목록에 ${net.listed ? '공개 중' : '비공개'}<small>${net.listed ? '누르면 숨긴다' : '누르면 공개한다'}</small></button>` : ''}`
  const start = !host ? '<p class="wait">방장이 시작하기를 기다리는 중</p>'
    : multi && !open ? `<button class="main" data-do="create" ${busy ? 'disabled' : ''}>${busy ? '방을 만드는 중…' : '다시 시도'}</button>`
    : `<button class="main" data-do="start" ${v.seats.length > 1 ? '' : 'disabled'}>${v.seats.length > 1 ? '게임 시작' : '친구를 기다리거나 봇을 넣어라'}</button>`
  return `<main class="lobby">
    <div class="side">
      <div class="pair">
        ${box('내 이름', `<input id="myname" maxlength="8" autocomplete="off" aria-label="내 이름" placeholder="8글자까지" value="${esc(mine?.name ?? myName)}">`)}
        ${box('인원', (host ? `<div class="pick"><button data-do="unbot" ${v.seats.some((s) => s.bot) ? '' : 'disabled'}>봇 빼기</button><button data-do="bot" ${v.seats.length < MAX_PLAYERS ? '' : 'disabled'}>봇 넣기</button></div>` : '') + (v.watchers.length ? `<p class="watchers">관람 ${v.watchers.length}명: ${v.watchers.map(esc).join(', ')}</p>` : ''), `<em>${v.seats.length} / ${MAX_PLAYERS}명</em>`)}
      </div>
      ${box('캐릭터', chars, `<em class="hint">${mine ? '내 캐릭터를 다시 누르면 관람' : '안 고르면 관람'}</em>`, 'grow')}
      ${box('총', pick('gun', GUNS.map((_, i) => i), v.gun, (n) => GUNS[n].name))}
    </div>
    <div class="side">
      ${box('맵', maps, '', 'grow')}
      <div class="pair">
        ${box('진행 방식', pick('mode', MODES.map((_, i) => i), MODES.findIndex((m) => m.id === v.mode), (n) => `${MODES[n].name}<small>${MODES[n].text}</small>`))}
        ${box('체력', pick('hp', HPS, v.hp, (n) => `<i>♥</i> ${n}`))}
      </div>
      ${box('실탄 비율', pick('rate', RATES, v.rate, (n) => (n ? `${n}/${CHAMBERS}<small>${Math.round((n / CHAMBERS) * 100)}%</small>` : '자동<small>1~2발</small>')))}
      ${multi || !host ? box('친구 초대', invite) : ''}
      <div class="go">${start}<p class="note" role="status">${esc(note)}</p></div>
    </div>
  </main>`
}

// ---------- 반응과 긴장감 ----------
const layer = document.createElement('div'), dark = document.createElement('div')
layer.id = 'emotes'
/** 그림이 아니라 글자로 된 반응 */
const wordy = (e: string) => (/[가-힣ㄱ-ㅎㅏ-ㅣ?]/.test(e) ? 'text' : '')
layer.innerHTML = `<nav aria-label="반응 보내기">${EMOTES.map((e, i) => `<button data-do="emote" data-n="${i}" aria-label="${i === TEABAG ? '티배깅' : e} 보내기" title="${i === TEABAG ? '티배깅' : e}" class="${wordy(e)}">${e}</button>`).join('')}<button class="open" data-do="emotes" aria-label="반응 고르기">💬</button></nav>`
dark.id = 'dark'
app.before(dark)
app.after(layer)
function emote(id: number, n: number) {
  const p = view?.players.find((x) => x.id === id)
  if (!p || !EMOTES[n]) return
  layer.querySelector(`.emote[data-id="${id}"]`)?.remove()
  const el = document.createElement('div')
  el.className = 'emote'
  el.dataset.id = String(id)
  if (n === TEABAG) stage.teabag(id)
  el.innerHTML = `<div><i class="${wordy(EMOTES[n])}">${EMOTES[n]}</i><b>${esc(p.name)}</b></div>`
  layer.append(el)
  setTimeout(() => el.remove(), 2200)
  sfx.pop()
}
let heart = 0, liftAt = 0
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
/** 총이 머리로 다가가기 시작하면 배경 소리가 멀어지고, 터질 확률만큼 화면이 어두워지고, 심장 소리가 점점 크고 빨라진다. */
function tension(v: View | null) {
  clearTimeout(heart)
  const now = clock()
  if (v?.phase === 'aim' && now < liftAt) heart = later(() => tension(v), liftAt - now + 1)
  const aim = v?.phase === 'aim' && now >= liftAt, on = aim || v?.phase === 'more', held = v?.phase === 'pull', risk = on || held ? v!.live / v!.left : 0
  setMusic(v?.theme ?? 0, on || held || v?.phase === 'result' || v?.phase === 'fx', v?.speed ?? 1)
  dark.style.opacity = on || held ? String(Math.min(1, 0.4 + risk * 0.6 + (held ? 0.2 : 0))) : '0'
  // 방아쇠를 당긴 순간에는 심장 소리마저 멎는다.
  if (!aim) return
  let n = 0
  const beat = () => {
    const swell = Math.min(1, n++ / 3), gap = (1050 - risk * 600) * (1 - swell * 0.3)
    if (!document.hidden) {
      sfx.beat(risk, swell)
      stage.thump(0.4 + swell * 0.6)
      if (!calm) dark.animate([{ transform: 'scale(1.06)' }, { transform: 'scale(1)', offset: 0.14 }, { transform: 'scale(1.04)', offset: 0.26 }, { transform: 'scale(1)', offset: 0.38 }, { transform: 'scale(1.06)' }], gap)
    }
    heart = window.setTimeout(beat, gap)
  }
  beat()
}

// ---------- 게임판 ----------
const stepOf = (v: View) => (v.phase === 'fx' ? v.shot!.steps[v.step] : null)
/** 이 화면에서 체력이 바뀌는 사람의 바뀌기 전 모습 */
const before = (v: View, i: number) => (v.phase === 'result' || v.phase === 'fx' || (v.phase === 'aim' && (v.played === 'beer' || v.played === 'toast')) ? was?.players[i] : undefined)
/** 지금 주인공인 사람인지 */
function isNow(v: View, i: number) {
  const s = stepOf(v)
  return s ? i === s.to || (s.id === 'swap' && i === s.from) : (v.phase !== 'spin' || v.mode === 'order') && i === v.mark
}
/** 체력 하트. 3D 연출에서 체력이 바뀌는 순간에 맞춰 바뀐다. */
function pips(v: View, i: number, old?: { hp: number }) {
  const hp = v.players[i].hp, swap = stepOf(v)?.id === 'swap'
  return Array.from({ length: v.hp }, (_, k) => `<i class="${k < hp ? (old && k >= old.hp ? 'on gain' : 'on') : old && k < old.hp ? (swap ? 'drop' : 'lost') : ''}">♥</i>`).join('')
}
/** 머리 위 이름표. 자리는 stage가 매 순간 옮긴다. */
function seat(v: View, i: number) {
  const p = v.players[i]
  const cls = [p.hp ? '' : 'out', isNow(v, i) ? 'now' : '', p.id === net.slot ? 'me' : '']
  const old = before(v, i), diff = old ? p.hp - old.hp : 0
  const float = diff ? `<b class="dmg ${diff > 0 ? 'up' : ''}">${diff > 0 ? '+' : '−'}${Math.abs(diff)}<i>♥</i></b>` : old?.shield && !p.shield && !diff ? '<b class="dmg up">막음!</b>' : ''
  return `<div class="seat ${cls.join(' ')}" data-i="${i}" style="--c:${THEMES[v.theme].chars[p.char].color}">
    <b class="name">${esc(p.name)}</b>
    <span class="hp" role="img" aria-label="체력 ${p.hp}">${pips(v, i, old)}</span>${float}
  </div>`
}
const bullet = (kind: string, cls = '') => `<svg class="round ${kind} ${cls}" viewBox="0 0 24 60" aria-hidden="true">${
  kind === 'live' ? '<path class="tip" d="M5 26C5 12 9 5 12 2c3 3 7 10 7 24z"/><path class="shine" d="M9 22c0-7 1-10 3-13"/>'
  : kind === 'blank' ? '<path class="tip" d="M6 26l2-9h8l2 9z"/><path class="fold" d="M10 18v7M14 18v7"/>' : ''}<path class="case" d="M4 26h16v26H4z"/><path class="case" d="M2 52h20v6H2z"/>${kind === 'spent' ? '' : '<path class="shine" d="M8 30v18"/>'}</svg>`
/** 탄창에 뭐가 몇 발 남았는지. 나가는 순서는 아무도 모르므로 종류별로 모아 보여준다. */
function ammo(v: View) {
  const blank = v.left - v.live, risk = v.left ? Math.round((v.live / v.left) * 100) : 0
  const shot = v.phase === 'result' ? (v.shot!.hit ? 'live' : 'blank') : ''
  const fresh = (v.phase === 'aim' && (v.played === 'respin' || v.played === 'extra' || v.draw === 'tails')) || (v.phase === 'spin' && (v.turn === 1 || v.reloaded))
  const list = [...Array(v.live).fill('live'), ...Array(blank).fill('blank'), ...Array(CHAMBERS - v.left).fill('spent')]
  return `<section class="info ammo" aria-label="탄창. 실탄 ${v.live}발, 뻥탄 ${blank}발">
    <div class="rounds">${list.map((k, i) => (shot && i === v.left ? `<span>${bullet('spent')}${bullet(shot, 'eject')}</span>` : bullet(k, fresh && k !== 'spent' ? 'in' : ''))).join('')}</div>
    <p class="count"><b class="live">실탄 ${v.live}</b><b class="blank">뻥탄 ${blank}</b></p>
    <p class="risk"><span>터질 확률</span><i><u style="width:${risk}%"></u></i><b>${risk}%</b></p>
    ${v.mode === 'order' ? `<p class="flow"><i>${v.dir === 1 ? '↺' : '↻'}</i> 다음 <b>${esc(v.players[nextSeat(v)].name)}</b></p>` : ''}
  </section>`
}
/** 캐릭터에게 붙어 있는 효과 [그림, 종류, 설명] */
function traits(p: View['players'][number]): [string, string, string][] {
  const list: [boolean | number, string, string, string][] = [
    [p.shield, '🛡️', 'good', '보호막: 나에게 오는 총알을 1발 막는다'],
    [p.vampire, '🧛', 'good', '흡혈: 다음에 남이 총에 맞아 다치면 체력 +1'],
    [p.bonus, '🃏', 'good', '배짱: 다음 차례에 카드를 4장 받는다'],
    [p.magnet, '🧲', 'bad', `자석: 돌림판 칸이 3배 (${p.magnet}바퀴 남음)`],
  ]
  return list.flatMap(([on, ...rest]) => (on ? [rest] : []))
}
/** 왼쪽 참가자 목록. 체력 아래에 붙은 효과를 그림으로 보여주고, 올리거나 누르면 설명이 뜬다. */
function roster(v: View) {
  return `<section class="info roster ${v.players.length > 5 ? 'many' : ''}" aria-label="참가자">${v.players.map((p, i) => {
    const old = before(v, i)
    const cls = [p.hp ? '' : 'out', isNow(v, i) ? 'now' : '', p.id === net.slot ? 'me' : ''].join(' ')
    const tags = p.hp ? traits(p).map(([icon, kind, text]) => `<button type="button" class="tag ${kind}" aria-label="${text}" data-tip="${text}">${icon}</button>`).join('') : ''
    return `<div class="who ${cls}" data-id="${p.id}" style="--c:${THEMES[v.theme].chars[p.char].color}">${portrait(v.theme, p.char)}<div><b>${esc(p.name)}</b>
      <span class="hp" role="img" aria-label="체력 ${p.hp}">${pips(v, i, old)}</span><span class="count">♥${p.hp}</span>
      <div class="tags">${tags}</div></div></div>`
  }).join('')}</section>`
}
const STEP_CARD = (id: StepId) => (id === 'hit' ? { name: '명중', icon: '💢', kind: 'bad' } : id === 'miss' ? { name: '빗나간 벌', icon: '🥊', kind: 'bad' } : CARDS[id])
/** 총에 맞은 뒤 어떤 효과가 어떤 순서로 터지는지 */
function queue(v: View) {
  const steps = v.shot!.steps, at = v.phase === 'fx' ? v.step : -1, n = at < 0 ? 1 : steps[at].n
  return `<section class="info fx queue ${steps.length > 4 ? 'tight' : ''}"><p class="hurt">총알 피해 <b>${n ? '♥'.repeat(n) + ` −${n}` : '없음'}</b></p>
    <ul>${steps.map((s, i) => `<li class="${STEP_CARD(s.id).kind} ${i < at ? 'done' : i === at ? 'on' : 'wait'}"><i>${STEP_CARD(s.id).icon}</i><div><b>${STEP_CARD(s.id).name}</b>${i <= at ? `<span>${esc(s.text)}</span>` : ''}</div></li>`).join('')}</ul></section>`
}
function effects(v: View) {
  if (v.phase === 'fx' || (v.phase === 'result' && v.shot!.steps.length > 1)) return queue(v)
  const [low, high] = v.insured ? [0, 0] : damageOf(v.effects), ids = [...new Set(v.effects)]
  return `<section class="info fx ${ids.length > 4 ? 'tight' : ''}">
    <p class="hurt">맞으면 <b>${v.insured ? '안 아픔 · 안 터지면 −1' : !high ? '안 아픔' : low < high ? `♥ −${low}~${high}` : '♥'.repeat(high) + ` −${high}`}</b></p>
    ${ids.length ? `<ul>${ids.map((id) => {
      const x = v.effects.filter((e) => e === id).length
      return `<li class="${CARDS[id].kind} ${v.phase === 'aim' && v.played === id ? 'new' : ''}" title="${CARDS[id].text}"><i>${CARDS[id].icon}</i><div><b>${CARDS[id].name}${x > 1 ? ` ×${x}` : ''}</b><span>${CARDS[id].text}</span></div></li>`
    }).join('')}</ul>` : '<p class="none">총에 걸린 효과 없음</p>'}
  </section>`
}

const KIND = { bad: '위험', good: '도움', odd: '변수' }
const cardFace = (id: CardId) => `<em>${KIND[CARDS[id].kind]}${CARDS[id].now ? ' · 즉시' : ''}</em><i>${CARDS[id].icon}</i><b>${CARDS[id].name}</b><span>${CARDS[id].text}</span>`
const cardHtml = (id: CardId, i: number, can: boolean) =>
  `<button class="card ${CARDS[id].kind}" data-do="card" data-n="${i}" title="${CARDS[id].text}" ${can ? '' : 'disabled'}>${cardFace(id)}</button>`
/** 남이 고르는 동안 보이는 카드 뒷면 */
const CARD_BACK = '<div class="card odd down" aria-hidden="true"><i>?</i></div>'

function shout(v: View) {
  if (v.phase !== 'result') return ''
  return v.shot!.hit ? '<p class="big bang">빵!</p>' : '<p class="big click">찰칵…</p>'
}
const podium = (v: View) => `<div class="awards">${awards(v.players).map((a) => {
  const names = a.who.slice(0, 2).map((i) => esc(v.players[i].name)).join(', ') + (a.who.length > 2 ? ` 외 ${a.who.length - 2}명` : '')
  return `<div style="--c:${THEMES[v.theme].chars[v.players[a.who[0]].char].color}"><em>${a.title}</em>${portrait(v.theme, v.players[a.who[0]].char)}<b>${names}</b><span>${a.text}</span></div>`
}).join('')}</div>`
/** 자리에 앉지 않고 구경만 하는 중인지 */
const watching = (v: View) => !(v.phase === 'lobby' ? v.seats : v.players).some((p) => p.id === net.slot)
/** 나를 쏠지 옆 사람을 쏠지 고르는 버튼. 옆 사람은 왼쪽과 오른쪽 중 무작위로 정해진다. */
function aims(v: View) {
  const names = sides(v).map((i) => esc(v.players[i].name))
  return `<div class="aims"><button class="main fire" data-do="fire">나에게 쏘기</button><button class="main" data-do="fire" data-n="1">옆 사람 쏘기<small>${names.length > 1 ? `${names.join(' / ')} 중 무작위` : names[0]}</small></button></div>`
}
function panel(v: View) {
  const p = v.players[v.cur], mine = p?.id === net.slot, who = `<b>${esc(p?.name ?? '')}</b>`
  const bar = `<div class="bar"><i style="animation-duration:${v.ms}ms"></i></div>`
  const news = `${v.speed > (was?.speed ?? 1) ? '판이 길어져서 더 빨라진다! ' : ''}${v.reloaded ? '실탄이 다 떨어져 새로 장전했다. ' : ''}`
  if (v.phase === 'spin' && v.mode === 'order') return `<p>${news}${v.turn === 1 ? '첫 차례는' : '다음 차례는'} ${who}</p>`
  if (v.phase === 'spin') return `<p>${news}누가 걸릴까…</p>${watching(v) ? '' : '<button data-do="skip">돌림판 건너뛰기</button>'}`
  if (v.phase === 'choose')
    return `<p>${mine ? '총에 넣을 카드 한 장을 골라라. 안 터지면 다음 사람에게 넘어간다' : `${who} 카드 고르는 중`}</p>
      <div class="hand ${mine ? '' : 'watch'} ${v.hand.length > 3 ? 'four' : ''}">${v.hand.map((id, i) => (id ? cardHtml(id, i, mine) : CARD_BACK)).join('')}</div><div class="foot">${mine ? '<button data-do="card" data-n="-1">안 넣고 넘어가기</button>' : ''}${bar}</div>`
  if (v.phase === 'aim') {
    const did = v.played ? `${CARDS[v.played].icon} ${CARDS[v.played].name} 장전` : v.again ? '한 번 더 당긴다!' : '카드 없이 간다'
    return `<p>${mine || v.note ? '' : `${who} · `}${v.note ? `${v.played ? CARDS[v.played].icon : '🪙'} ${esc(v.note)}` : did}</p>${v.peek ? `<p class="peek ${v.peek}">🔍 다음 총알은 <b>${v.peek === 'live' ? '실탄' : '뻥탄'}</b></p>` : ''}${mine ? `${aims(v)}<p class="warn">옆 사람을 쏴서 안 터지면 내 체력 −1</p>` : '<p>숨 참는 중…</p>'}${bar}`
  }
  if (v.phase === 'draw') return `<p>${v.played === 'coin' ? '앞면이면 넘기고, 뒷면이면 실탄이 늘어난다…' : '어떤 카드가 나올까…'}</p>`
  if (v.phase === 'pull') return v.mark === v.cur ? '<p class="hush">…</p>' : `<p>${who}, 옆 사람 <b>${esc(v.players[v.mark].name)}</b>에게 총을 겨눈다!</p>`
  const s = stepOf(v)
  if (s) {
    const c = STEP_CARD(s.id), trade = s.id === 'swap' ? [s.from, s.to] : []
    return `<div class="step ${c.kind}"><i>${c.icon}</i><div><b>${c.name}</b><span>${trade.length ? '두 사람의 체력을 맞바꾼다' : esc(s.text)}</span></div></div>
      ${trade.length ? `<div class="trades">${trade.map((i) => `<p><b>${esc(v.players[i].name)}</b> <i>♥</i>${was?.players[i].hp ?? '?'} → <i>♥</i>${v.players[i].hp}</p>`).join('')}</div>` : ''}`
  }
  if (v.phase === 'pass') return `<p>${v.draw === 'heads' ? '🪙' : '👉'} ${esc(v.note)}</p>`
  if (v.phase === 'more') {
    if (!mine) return `<p>${who}</p><p>${p.bot ? '한 번 더 당긴다!' : '한 번 더 당길까 고민 중…'}</p>${bar}`
    const risk = Math.round((v.live / v.left) * 100)
    return `<p>살았다! 한 번 더 당기고 또 살면 다음 차례에 카드를 <b>4장</b> 받는다</p>
      <div class="row"><button class="main fire" data-do="more" data-n="1">한 번 더 <small>터질 확률 ${risk}%</small></button><button class="main" data-do="more" data-n="0">넘기기</button></div>${bar}`
  }
  if (v.phase === 'result' && v.shot!.steps.length > 1) return '<p>총에 걸린 효과가 차례로 터진다</p>'
  if (v.phase === 'result' && !v.shot!.hit && v.shot!.steps.length) return v.mark === v.cur ? '<p>살았다… 그런데 보험료를 내야 한다</p>' : `<p>안 터졌다! 쏜 사람이 벌을 받는다</p>`
  if (v.phase === 'result') return `<div class="lines">${(v.shot!.lines.length ? v.shot!.lines : ['살았다']).map((l) => `<p>${esc(l)}</p>`).join('')}</div>`
  const winner = v.players.find((x) => x.hp > 0)
  return `<p class="win">${winner ? `${esc(winner.name)} 승리!` : '모두 탈락, 무승부!'}</p>${podium(v)}<p>${v.turn}차례 만에 끝났다</p><div class="row">${net.role === 'guest' ? '<p>방장이 다음 판을 준비하는 중</p>' : '<button class="main" data-do="again">한 판 더</button>'}<button data-do="quit">나가기</button></div>`
}
function board(v: View) {
  const land = v.phase === 'fx' ? IMPACT[v.shot!.steps[v.step].id] : v.phase === 'aim' ? IMPACT.beer : 0
  return `<main class="board ${v.phase === 'fx' ? 'steps' : v.phase}" style="--hit:${land || 700}ms;--out:${CARD_OUT}ms">
    <section class="labels">${v.players.map((_, i) => seat(v, i)).join('')}</section>
    ${v.phase === 'over' ? '' : `<div class="left">${ammo(v)}${roster(v)}</div>${effects(v)}`}
    ${(v.phase === 'aim' || v.phase === 'pass') && v.played ? `<div class="card ${CARDS[v.played].kind} loading" aria-hidden="true">${cardFace(v.played)}</div>` : ''}
    ${v.phase === 'draw' && v.played === 'random' ? `<div class="card odd loading reel" aria-hidden="true">${cardFace('random')}</div>` : ''}
    ${shout(v)}
    ${watching(v) ? '<p class="watching">관람 중</p>' : ''}
    <section class="panel" aria-live="polite">${panel(v)}</section>
  </main>`
}

const helpHtml = () => `<div class="help" role="dialog" aria-label="게임 방법"><div>
  <h2>게임 방법</h2>
  <ol><li>대기실에서 캐릭터를 고르면 참여하고, 안 고르면 관람한다. 게임 중에 들어와도 관람한다.</li><li>돌림판이 다음 사람을 정한다. 한 사람이 연달아 2번까지만 걸린다. 방장이 순서대로를 고르면 돌림판 없이 옆 사람에게 차례가 넘어간다.</li><li>걸린 사람은 카드 3장 중 1장을 총에 넣을 수 있다.</li><li>그리고 나에게 쏠지, 옆 사람에게 쏠지 고른다. 옆 사람은 왼쪽과 오른쪽 중 무작위로 정해진다. 터지면 맞은 사람이 총에 쌓인 효과를 전부 받는다.</li><li>옆 사람을 쐈는데 안 터지면 쏜 사람이 체력 1을 잃고 차례가 넘어간다.</li><li>안 터지면 효과가 그대로 다음 사람에게 넘어간다.</li><li>나에게 쏴서 안 터졌으면 한 번 더 당길 수 있다. 두 번째는 옆 사람을 쏴도 된다. 한 차례에 두 번까지다. 두 번 다 나에게 쏴서 살면 다음 차례에 카드를 4장 받는다.</li><li>쏠 때마다 탄창이 한 발씩 줄고, 실탄이 다 떨어지면 새로 장전한다.</li><li>체력이 다 떨어지면 탈락한다. 마지막까지 남으면 이기고, 남은 사람이 한꺼번에 탈락하면 무승부다.</li><li>5번째 차례부터 게임이 빨라지고, 10번째 차례부터 더 빨라진다. 고르는 시간도 줄어든다.</li></ol>
  <ul>${(Object.keys(CARDS) as CardId[]).map((id) => `<li class="${CARDS[id].kind}"><b>${CARDS[id].icon} ${CARDS[id].name}</b> ${CARDS[id].text}${CARDS[id].mode ? ` (${MODES.find((m) => m.id === CARDS[id].mode)!.name} 전용)` : ''}</li>`).join('')}</ul>
  <button class="main" data-do="help">닫기</button></div></div>`

const lookHtml = () => {
  const row = (key: 'res' | 'filter', title: string, names: string[]) =>
    `<div role="group" aria-label="${title}"><b>${title}</b>${names.map((n, i) => `<button data-do="look" data-key="${key}" data-n="${i}" aria-pressed="${look[key] === i}">${n}</button>`).join('')}</div>`
  return `<section id="look">${row('filter', '화면 필터', FILTERS)}${row('res', '해상도', RES.map((r) => r.name))}</section>`
}
function tools() {
  document.getElementById('look')?.remove()
  document.getElementById('tools')?.remove()
  document.querySelector('.help')?.remove()
  document.body.insertAdjacentHTML('beforeend', `<nav id="tools"><button data-do="help">게임 방법</button><button data-do="sound" aria-pressed="${sound.on}" aria-label="효과음" title="효과음">${sound.on ? '🔊' : '🔇'}</button><button data-do="music" class="${music.on ? '' : 'mute'}" aria-pressed="${music.on}" aria-label="배경 음악" title="배경 음악">🎵</button><button data-do="looking" aria-expanded="${looking}" aria-label="화면 필터" title="화면 필터">🎨</button>${view ? '<button data-do="quit">나가기</button>' : ''}</nav>${looking ? lookHtml() : ''}${help ? helpHtml() : ''}`)
}

function render(v: View) {
  const fresh = !view
  was = view
  view = v
  setSpeed(v.speed)
  document.body.dataset.theme = THEMES[v.theme].id
  document.body.dataset.phase = v.phase
  document.body.classList.toggle('watcher', watching(v))
  // 이름을 쓰는 중에 다른 사람이 들어와도 쓰던 글자가 사라지지 않게 한다.
  const typing = document.activeElement?.id === 'myname' ? (document.activeElement as HTMLInputElement).value : null
  app.innerHTML = v.phase === 'lobby' ? lobby(v) : board(v)
  const box = $('#myname') as HTMLInputElement | null
  if (typing !== null && box) { box.focus(); box.value = typing }
  // 카드와 글자, 남은 시간 막대도 같은 배속으로 움직인다.
  if (v.speed !== 1) for (const a of app.getAnimations({ subtree: true })) a.playbackRate = v.speed
  stage.update(v, net.slot)
  roll(v)
  if (v.phase === 'aim' && was?.phase !== 'aim') liftAt = clock() + liftDelay(v.played)
  tension(v)
  if (v.phase === 'result') v.shot!.hit ? sfx.bang() : sfx.click()
  else if (v.phase === 'fx' && stepOf(v)!.id === 'swap') sfx.swap()
  else if ((v.phase === 'aim' || v.phase === 'pass') && v.played) sfx.card()
  else if (v.phase === 'over') sfx.win()
  if (fresh) tools()
}

let reel = 0
/** 랜덤카드. 카드가 빠르게 넘어가다가 점점 느려져서 뽑힌 카드에 멈춘다. */
function roll(v: View) {
  clearTimeout(reel)
  if (v.phase !== 'draw' || v.played !== 'random') return
  const ids = (Object.keys(CARDS) as CardId[]).filter((id) => id !== 'random' && id !== 'coin' && (CARDS[id].mode ?? v.mode) === v.mode), got = v.draw as CardId, from = Math.floor(Math.random() * ids.length), last = calm ? 0 : 17
  let n = 0
  const next = () => {
    const box = $('.reel'), id = n >= last ? got : ids[(from + n * 5) % ids.length]
    if (!box) return
    box.className = `card ${CARDS[id].kind} loading reel ${n >= last ? 'got' : ''}`
    box.innerHTML = cardFace(id)
    if (n++ >= last) return sfx.card()
    sfx.tick()
    reel = later(next, 45 + (n / last) ** 3 * 230)
  }
  next()
}

let naming = 0
function sendName() {
  if (!naming) return
  clearTimeout(naming)
  naming = 0
  if (view?.phase === 'lobby') tell({ t: 'name', name: myName })
}
document.addEventListener('click', (e) => {
  const b = (e.target as Element).closest<HTMLElement>('[data-do]')
  // 창 바깥을 누르면 필터 창을 닫는다.
  if (looking && b?.dataset.do !== 'looking' && !(e.target as Element).closest('#look')) { looking = false; tools() }
  if (!b) return
  const n = Number(b.dataset.n)
  sendName()
  switch (b.dataset.do) {
    case 'multi': return go('multi')
    case 'join': return go('join')
    case 'back': return go(menu === 'join' ? 'multi' : 'main')
    case 'seek': return seek()
    case 'enter': return enter(b.dataset.code!)
    case 'listed': setListed(!net.listed); return announce()
    case 'solo': return room(false)
    case 'make': return room(true)
    case 'create': return void create()
    case 'quit': quit(); return tools()
    case 'help': help = !help; return tools()
    case 'sound': toggleSound(); return tools()
    case 'music': toggleMusic(); return tools()
    case 'looking': looking = !looking; return tools()
    case 'look': {
      const key = b.dataset.key as 'res' | 'filter'
      look[key] = n
      localStorage.setItem(`roulette-${key}`, String(n))
      stage.setLook(look.res, look.filter)
      return tools()
    }
    case 'emotes': return void layer.firstElementChild!.classList.toggle('on')
    case 'emote':
      layer.firstElementChild!.classList.remove('on')
      return tell({ t: 'emote', n })
    case 'more': return tell({ t: 'more', y: n })
    case 'copy': {
      const url = `${location.origin}${location.pathname}?room=${view!.code}`
      navigator.clipboard.writeText(url).then(() => (b.textContent = '복사했다'), () => prompt('이 주소를 보내라', url))
      return
    }
    case 'card': return tell({ t: 'card', i: n })
    case 'fire': return tell({ t: 'fire', other: n === 1 })
    case 'theme': case 'gun': case 'char': case 'mode': case 'rate': case 'hp': return tell({ t: b.dataset.do, n })
    default: return tell({ t: b.dataset.do! })
  }
})
document.addEventListener('submit', (e) => {
  e.preventDefault()
  const code = (document.getElementById('code') as HTMLInputElement).value.trim().toUpperCase()
  if (!code) return
  enter(code)
})

document.addEventListener('change', (e) => {
  const el = e.target as HTMLInputElement
  if (el.id !== 'myname' || !el.value.trim()) return
  setName(el.value)
  // 바로 보내면 화면이 새로 그려져서, 이름을 쓰고 곧장 누른 버튼이 안 눌린다.
  clearTimeout(naming)
  naming = window.setTimeout(sendName, 300)
})
document.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement, tag = $('.chars .mine span')
  if (el.id === 'myname' && tag) tag.textContent = el.value.trim() || myName
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.target as Element).id === 'myname') (e.target as HTMLInputElement).blur()
})

try {
  stage = new Stage()
  stage.setLook(look.res, look.filter)
  home()
  tools()
} catch (e) {
  console.error(e)
  app.innerHTML = '<main class="home"><h1>3D를 켤 수 없다</h1><p>브라우저 설정에서 하드웨어(그래픽) 가속을 켜고 다시 열어라.</p></main>'
}
