import './style.css'
import { CARDS, CHAMBERS, MAX_HP, damageOf, type CardId } from './engine.ts'
import { MAX_PLAYERS, hostRoom, joinRoom, leaveNet, net, send, type Msg } from './net.ts'
import { act, closeRoom, openRoom, type View } from './room.ts'
import { sfx, sound, toggleSound } from './sound.ts'
import { Stage, portrait } from './stage.ts'
import { THEMES } from './themes.ts'

const app = document.getElementById('app')!
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const $ = (q: string) => app.querySelector<HTMLElement>(q)

let view: View | null = null
/** 직전 화면. 체력이 얼마나 변했는지 견준다. */
let was: View | null = null
let note = ''
let busy = false
let help = false
let myName = localStorage.getItem('roulette-name') ?? ''
let stage: Stage

/** 내 조작은 방장이면 바로, 손님이면 방장에게 보낸다. */
function tell(m: Msg) {
  if (net.role === 'guest') send(m)
  else act(0, m)
}

// ---------- 첫 화면 ----------
function home() {
  view = null
  document.body.dataset.theme = 'salon'
  document.body.dataset.phase = 'home'
  stage.idle()
  const code = new URLSearchParams(location.search).get('room') ?? ''
  app.innerHTML = `<main class="home">
    <div class="cast">${[[0, 1], [1, 3], [2, 1], [0, 2], [1, 2], [2, 2]].map(([t, c]) => portrait(t, c)).join('')}</div>
    <h1>돌려돌려 <em>룰렛</em></h1>
    <p class="lead">돌림판에 걸리면 총에 장난을 치고, 내가 먼저 당긴다.<br>안 터지면? 그 장난은 다음 사람 몫.</p>
    <label>이름 <input id="name" maxlength="8" autocomplete="off" placeholder="8글자까지" value="${esc(myName)}"></label>
    <div class="row"><button class="main" data-do="host">친구랑 방 만들기</button><button data-do="solo">혼자 하기</button></div>
    <form class="row" id="join"><input id="code" maxlength="5" autocomplete="off" placeholder="방 코드" aria-label="방 코드" value="${esc(code)}"><button>들어가기</button></form>
    <p class="note" role="status">${esc(note)}</p>
  </main>`
}
function saveName() {
  myName = (document.getElementById('name') as HTMLInputElement).value.trim() || '나'
  localStorage.setItem('roulette-name', myName)
}
async function connect(work: () => Promise<unknown>, done: () => void) {
  if (busy) return
  saveName()
  busy = true
  $('.note')!.textContent = '연결하는 중…'
  try {
    await work()
    note = ''
    done()
  } catch (e) {
    leaveNet()
    note = e instanceof Error ? e.message : '연결하지 못했다'
    home()
  }
  busy = false
}
function guestReady() {
  net.onMessage = (_from, m) => { if (m.t === 'view') render(m.v as View) }
  net.onLeave = () => { leaveNet(); note = '방장이 나가서 방이 닫혔다'; home() }
  send({ t: 'hello', name: myName })
}
function quit() {
  closeRoom()
  leaveNet()
  note = ''
  home()
}

// ---------- 대기실 ----------
function lobby(v: View) {
  const host = net.role !== 'guest'
  const mine = v.seats.find((s) => s.id === net.slot)
  return `<main class="lobby">
    <header><h2>${THEMES[v.theme].name}</h2><p>${THEMES[v.theme].desc}</p></header>
    ${v.code ? `<div class="code">방 코드 <b>${v.code}</b><button data-do="copy">초대 링크 복사</button></div>` : ''}
    <div class="themes" role="group" aria-label="컨셉">${THEMES.map((t, i) => `<button data-do="theme" data-n="${i}" aria-pressed="${i === v.theme}" ${host ? '' : 'disabled'}>${t.name}</button>`).join('')}</div>
    <div class="chars">${THEMES[v.theme].chars.map((c, i) => {
      const s = v.seats.find((x) => x.char === i)
      const who = !s ? '' : s === mine ? '나' : s.bot ? '봇' : esc(s.name)
      return `<button data-do="char" data-n="${i}" style="--c:${c.color}" class="${s ? 'taken' : ''} ${s && s === mine ? 'mine' : ''}" ${s && !s.bot && s !== mine ? 'disabled' : ''}><b>${c.name}</b>${portrait(v.theme, i)}<span>${who || '비어 있음'}</span></button>`
    }).join('')}</div>
    <div class="row">${host
      ? `<button data-do="unbot" ${v.seats.some((s) => s.bot) ? '' : 'disabled'}>봇 빼기</button><b class="num">${v.seats.length} / ${MAX_PLAYERS}명</b><button data-do="bot" ${v.seats.length < MAX_PLAYERS ? '' : 'disabled'}>봇 넣기</button><button class="main" data-do="start" ${v.seats.length > 1 ? '' : 'disabled'}>시작</button>`
      : `<p>${v.seats.length}명 모임. 방장이 시작하기를 기다리는 중</p>`}</div>
  </main>`
}

// ---------- 게임판 ----------
/** 머리 위 이름표. 자리는 stage가 매 순간 옮긴다. */
function seat(v: View, i: number) {
  const p = v.players[i]
  const cls = [p.hp ? '' : 'out', v.phase !== 'spin' && i === v.cur ? 'now' : '', p.id === net.slot ? 'me' : '']
  const old = v.phase === 'result' ? was?.players[i] : undefined, diff = old ? p.hp - old.hp : 0
  const float = diff ? `<b class="dmg ${diff > 0 ? 'up' : ''}">${diff > 0 ? '+' : '−'}${Math.abs(diff)}<i>♥</i></b>` : old?.shield && !p.shield ? '<b class="dmg up">막음!</b>' : ''
  const marks = (p.shield ? '🛡️' : '') + (p.magnet ? '🧲' : '') + (p.sealed ? '🔒' : '')
  return `<div class="seat ${cls.join(' ')}" data-i="${i}" style="--c:${THEMES[v.theme].chars[p.char].color}">
    <b class="name">${esc(p.name)}</b>
    <span class="hp" role="img" aria-label="체력 ${p.hp}">${Array.from({ length: MAX_HP }, (_, k) => `<i class="${k < p.hp ? 'on' : old && k < old.hp ? 'lost' : ''}">♥</i>`).join('')}${marks}</span>${float}
  </div>`
}
const bullet = (kind: string, cls = '') => `<svg class="round ${kind} ${cls}" viewBox="0 0 24 60" aria-hidden="true">${
  kind === 'live' ? '<path class="tip" d="M5 26C5 12 9 5 12 2c3 3 7 10 7 24z"/><path class="shine" d="M9 22c0-7 1-10 3-13"/>'
  : kind === 'blank' ? '<path class="tip" d="M6 26l2-9h8l2 9z"/><path class="fold" d="M10 18v7M14 18v7"/>' : ''}<path class="case" d="M4 26h16v26H4z"/><path class="case" d="M2 52h20v6H2z"/>${kind === 'spent' ? '' : '<path class="shine" d="M8 30v18"/>'}</svg>`
/** 탄창에 뭐가 몇 발 남았는지. 나가는 순서는 아무도 모르므로 종류별로 모아 보여준다. */
function ammo(v: View) {
  const blank = v.left - v.live, risk = v.left ? Math.round((v.live / v.left) * 100) : 0
  const clicked = v.phase === 'result' && !v.shot!.hit
  const fresh = (v.phase === 'result' && v.shot!.hit) || (v.phase === 'aim' && (v.played === 'respin' || v.played === 'extra')) || (v.phase === 'spin' && v.turn === 1)
  const list = [...Array(v.live).fill('live'), ...Array(blank).fill('blank'), ...Array(CHAMBERS - v.left).fill('spent')]
  return `<section class="info ammo" aria-label="탄창. 실탄 ${v.live}발, 뻥탄 ${blank}발">
    <div class="rounds">${list.map((k, i) => (clicked && i === v.left ? `<span>${bullet('spent')}${bullet('blank', 'eject')}</span>` : bullet(k, fresh && k !== 'spent' ? 'in' : ''))).join('')}</div>
    <p class="count"><b class="live">실탄 ${v.live}</b><b class="blank">뻥탄 ${blank}</b></p>
    <p class="risk"><span>터질 확률</span><i><u style="width:${risk}%"></u></i><b>${risk}%</b></p>
  </section>`
}
function effects(v: View) {
  const n = damageOf(v.effects), ids = [...new Set(v.effects)]
  return `<section class="info fx ${ids.length > 4 ? 'tight' : ''}">
    <p class="hurt">맞으면 <b>${n ? '♥'.repeat(n) + ` −${n}` : '안 아픔'}</b></p>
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

function shout(v: View) {
  if (v.phase === 'over') return `<p class="big win">${esc(v.players.find((x) => x.hp > 0)!.name)} 승리!</p>`
  if (v.phase !== 'result') return ''
  return v.shot!.hit ? '<p class="big bang">빵!</p>' : '<p class="big click">찰칵…</p>'
}
function panel(v: View) {
  const p = v.players[v.cur], mine = p?.id === net.slot, who = `<b>${esc(p?.name ?? '')}</b>`
  const bar = `<div class="bar"><i style="animation-duration:${v.ms}ms"></i></div>`
  if (v.phase === 'spin') return `<p>누가 걸릴까…</p><button data-do="skip">돌림판 건너뛰기</button>`
  if (v.phase === 'choose')
    return `<p>${mine ? '총에 넣을 카드 한 장을 골라라. 안 터지면 다음 사람에게 넘어간다' : `${who} 카드 고르는 중`}</p>
      <div class="hand ${mine ? '' : 'watch'}">${v.hand.map((id, i) => cardHtml(id, i, mine)).join('')}</div><div class="foot">${mine ? '<button data-do="card" data-n="-1">안 넣고 넘어가기</button>' : ''}${bar}</div>`
  if (v.phase === 'aim') {
    const did = v.played ? `${CARDS[v.played].icon} ${CARDS[v.played].name} 장전` : '카드 없이 간다'
    return `<p>${mine ? '' : `${who} · `}${did}</p>${mine ? '<button class="main fire" data-do="fire">방아쇠 당기기</button>' : '<p>숨 참는 중…</p>'}${bar}`
  }
  if (v.phase === 'result') return `<div class="lines">${(v.shot!.lines.length ? v.shot!.lines : ['살았다']).map((l) => `<p>${esc(l)}</p>`).join('')}</div>`
  return `<p>${v.turn}차례 만에 끝났다</p><div class="row">${net.role === 'guest' ? '<p>방장이 다음 판을 준비하는 중</p>' : '<button class="main" data-do="again">한 판 더</button>'}<button data-do="quit">나가기</button></div>`
}
function board(v: View) {
  return `<main class="board ${v.phase}">
    <section class="labels">${v.players.map((_, i) => seat(v, i)).join('')}</section>
    ${ammo(v)}${effects(v)}
    ${v.phase === 'aim' && v.played ? `<div class="card ${CARDS[v.played].kind} loading" aria-hidden="true">${cardFace(v.played)}</div>` : ''}
    ${shout(v)}
    <section class="panel" aria-live="polite">${panel(v)}</section>
  </main>`
}

const helpHtml = () => `<div class="help" role="dialog" aria-label="게임 방법"><div>
  <h2>게임 방법</h2>
  <ol><li>돌림판이 다음 사람을 정한다.</li><li>걸린 사람은 카드 3장 중 1장을 총에 넣을 수 있다.</li><li>그리고 자기에게 방아쇠를 당긴다. 터지면 총에 쌓인 효과를 전부 받는다.</li><li>안 터지면 효과가 그대로 다음 사람에게 넘어간다.</li><li>체력은 ${MAX_HP}. 마지막까지 남으면 이긴다.</li></ol>
  <ul>${(Object.keys(CARDS) as CardId[]).map((id) => `<li class="${CARDS[id].kind}"><b>${CARDS[id].icon} ${CARDS[id].name}</b> ${CARDS[id].text}</li>`).join('')}</ul>
  <button class="main" data-do="help">닫기</button></div></div>`

function tools() {
  document.getElementById('tools')?.remove()
  document.querySelector('.help')?.remove()
  document.body.insertAdjacentHTML('beforeend', `<nav id="tools"><button data-do="help">게임 방법</button><button data-do="sound" aria-pressed="${sound.on}">소리 ${sound.on ? '켜짐' : '꺼짐'}</button>${view ? '<button data-do="quit">나가기</button>' : ''}</nav>${help ? helpHtml() : ''}`)
}

function render(v: View) {
  const fresh = !view
  was = view
  view = v
  document.body.dataset.theme = THEMES[v.theme].id
  document.body.dataset.phase = v.phase
  app.innerHTML = v.phase === 'lobby' ? lobby(v) : board(v)
  stage.update(v, net.slot)
  if (v.phase === 'result') v.shot!.hit ? sfx.bang() : sfx.click()
  else if (v.phase === 'aim' && v.played) sfx.card()
  else if (v.phase === 'over') sfx.win()
  if (fresh) tools()
}

document.addEventListener('click', (e) => {
  const b = (e.target as Element).closest<HTMLElement>('[data-do]')
  if (!b) return
  const n = Number(b.dataset.n)
  switch (b.dataset.do) {
    case 'solo': saveName(); leaveNet(); return openRoom(myName, 5, render)
    case 'host': return void connect(hostRoom, () => openRoom(myName, 0, render))
    case 'quit': quit(); return tools()
    case 'help': help = !help; return tools()
    case 'sound': toggleSound(); return tools()
    case 'copy': {
      const url = `${location.origin}${location.pathname}?room=${view!.code}`
      navigator.clipboard.writeText(url).then(() => (b.textContent = '복사했다'), () => prompt('이 주소를 보내라', url))
      return
    }
    case 'card': return tell({ t: 'card', i: n })
    case 'theme': case 'char': return tell({ t: b.dataset.do, n })
    default: return tell({ t: b.dataset.do! })
  }
})
document.addEventListener('submit', (e) => {
  e.preventDefault()
  const code = (document.getElementById('code') as HTMLInputElement).value.trim().toUpperCase()
  if (code) void connect(() => joinRoom(code), guestReady)
})

try {
  stage = new Stage()
  home()
  tools()
} catch (e) {
  console.error(e)
  app.innerHTML = '<main class="home"><h1>3D를 켤 수 없다</h1><p>브라우저 설정에서 하드웨어(그래픽) 가속을 켜고 다시 열어라.</p></main>'
}
