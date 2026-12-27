import './style.css'
import { CARDS, MAX_HP, type CardId } from './engine.ts'
import { MAX_PLAYERS, hostRoom, joinRoom, leaveNet, net, send, type Msg } from './net.ts'
import { act, closeRoom, openRoom, type View } from './room.ts'
import { sfx, sound, toggleSound } from './sound.ts'
import { THEMES, face, gun } from './themes.ts'

const app = document.getElementById('app')!
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const $ = (q: string) => app.querySelector<HTMLElement>(q)
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

let view: View | null = null
let note = ''
let busy = false
let help = false
let myName = localStorage.getItem('roulette-name') ?? ''
let wheelRun = 0

/** 내 조작은 방장이면 바로, 손님이면 방장에게 보낸다. */
function tell(m: Msg) {
  if (net.role === 'guest') send(m)
  else act(0, m)
}

// ---------- 첫 화면 ----------
function home() {
  view = null
  cancelAnimationFrame(wheelRun)
  document.body.dataset.theme = 'salon'
  const code = new URLSearchParams(location.search).get('room') ?? ''
  app.innerHTML = `<main class="home">
    <div class="cast">${[[0, 1], [1, 3], [2, 1], [0, 2], [1, 2], [2, 2]].map(([t, c]) => face(t, c)).join('')}</div>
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
      return `<button data-do="char" data-n="${i}" style="--c:${c.color}" class="${s ? 'taken' : ''} ${s && s === mine ? 'mine' : ''}" ${s && !s.bot && s !== mine ? 'disabled' : ''}><b>${c.name}</b>${face(v.theme, i)}<span>${who || '비어 있음'}</span></button>`
    }).join('')}</div>
    <div class="row">${host
      ? `<button data-do="unbot" ${v.seats.some((s) => s.bot) ? '' : 'disabled'}>봇 빼기</button><b class="num">${v.seats.length} / ${MAX_PLAYERS}명</b><button data-do="bot" ${v.seats.length < MAX_PLAYERS ? '' : 'disabled'}>봇 넣기</button><button class="main" data-do="start" ${v.seats.length > 1 ? '' : 'disabled'}>시작</button>`
      : `<p>${v.seats.length}명 모임. 방장이 시작하기를 기다리는 중</p>`}</div>
  </main>`
}

// ---------- 게임판 ----------
function seat(v: View, i: number) {
  const p = v.players[i]
  const c = THEMES[v.theme].chars[p.char]
  const known = v.phase !== 'spin'
  const cls = [p.hp ? '' : 'out', known && i === v.cur ? 'now' : '', v.phase === 'result' && v.shot!.hurt.includes(i) ? 'hurt' : '', p.id === net.slot ? 'me' : '']
  const marks = (p.shield ? '🛡️' : '') + (p.magnet ? '🧲' : '') + (p.sealed ? '🔒' : '')
  return `<div class="seat ${cls.join(' ')}" style="--c:${c.color}">
    <b class="name">${esc(p.name)}</b>
    ${face(v.theme, p.char, !p.hp)}
    <span class="hp" role="img" aria-label="체력 ${p.hp}">${Array.from({ length: MAX_HP }, (_, k) => `<i class="${k < p.hp ? 'on' : ''}"></i>`).join('')}</span>
    ${marks ? `<span class="marks">${marks}</span>` : ''}
  </div>`
}
const pt = (a: number, r: number) => `${(100 + r * Math.sin(a)).toFixed(2)} ${(100 - r * Math.cos(a)).toFixed(2)}`
function wheelSvg(v: View) {
  const w = v.wheel!.weights, sum = w.reduce((a, b) => a + b, 0)
  let from = 0
  const parts = w.map((x, i) => {
    if (!x) return ''
    const to = from + (x / sum) * Math.PI * 2, mid = (from + to) / 2
    const p = v.players[i], color = THEMES[v.theme].chars[p.char].color
    const d = x === sum ? 'M100 4A96 96 0 1 1 99.9 4Z' : `M100 100L${pt(from, 96)}A96 96 0 ${to - from > Math.PI ? 1 : 0} 1 ${pt(to, 96)}Z`
    from = to
    const [x0, y0] = pt(mid, 66).split(' ')
    return `<path d="${d}" fill="${color}"/><g transform="translate(${x0} ${y0}) rotate(${(mid * 180) / Math.PI})"><g transform="translate(-19 -21) scale(.41)">${face(v.theme, p.char).replace('<svg ', '<svg width="92" height="100" ')}</g></g>`
  })
  return `<svg class="wheel" viewBox="0 0 200 200" aria-hidden="true"><g id="disc" stroke="#14101c" stroke-width="3" stroke-linejoin="round">${parts.join('')}</g><circle cx="100" cy="100" r="25" fill="#14101c"/>${drum(v, 100, 100, 1)}</svg>`
}
/** 남은 칸만 밝게 보이는 탄창 */
function drum(v: View, x: number, y: number, k: number) {
  return `<g transform="translate(${x} ${y}) scale(${k})"><circle r="21" fill="#8d97a5" stroke="#14101c" stroke-width="2"/>${Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2
    return `<circle cx="${(13 * Math.sin(a)).toFixed(2)}" cy="${(-13 * Math.cos(a)).toFixed(2)}" r="4.600" fill="${i < v.left ? '#ffd23a' : '#2a2430'}" stroke="#14101c" stroke-width="1.500"/>`
  }).join('')}</g>`
}
function runWheel(v: View) {
  const { weights: w, winner, stop } = v.wheel!
  const sum = w.reduce((a, b) => a + b, 0)
  const at = (w.slice(0, winner).reduce((a, b) => a + b, 0) + w[winner] * stop) / sum
  const end = 360 * 6 - at * 360
  const disc = document.getElementById('disc')
  const dur = v.ms - 500, t0 = performance.now(), step = 360 / 24
  let last = 0
  cancelAnimationFrame(wheelRun)
  const frame = () => {
    if (!disc?.isConnected) return
    const k = calm ? 1 : Math.min(1, (performance.now() - t0) / dur)
    const deg = end * (1 - (1 - k) ** 3.2)
    disc.setAttribute('transform', `rotate(${deg} 100 100)`)
    if (Math.floor(deg / step) !== last) { last = Math.floor(deg / step); sfx.tick() }
    if (k < 1) wheelRun = requestAnimationFrame(frame)
  }
  frame()
}

const cardHtml = (id: CardId, i: number, can: boolean) =>
  `<button class="card ${CARDS[id].kind}" data-do="card" data-n="${i}" ${can ? '' : 'disabled'}><i>${CARDS[id].icon}</i><b>${CARDS[id].name}</b><span>${CARDS[id].text}</span></button>`

function center(v: View) {
  if (v.phase === 'spin') return `<div class="spinbox"><div class="pin"></div>${wheelSvg(v)}</div>`
  if (v.phase === 'over') {
    const p = v.players.find((x) => x.hp > 0)!
    return `<div class="stage win"><p class="big">${esc(p.name)} 승리!</p>${face(v.theme, p.char)}</div>`
  }
  const p = v.players[v.cur], s = v.phase === 'result' ? v.shot! : null
  // 반사되면 다른 사람이 맞으니, 다친 사람만 X 눈이 된다.
  const down = !!s && s.hurt.includes(v.cur) && !p.hp
  return `<div class="stage ${s ? (s.hit ? 'bang' : 'click') : ''}">
    ${s ? `<p class="big">${s.hit ? '빵!' : '찰칵…'}</p>` : ''}
    <div class="duo">${face(v.theme, p.char, down)}${gun(v.theme)}</div>
  </div>`
}
function panel(v: View) {
  const p = v.players[v.cur], mine = p?.id === net.slot, who = `<b>${esc(p?.name ?? '')}</b>`
  const bar = `<div class="bar"><i style="animation-duration:${v.ms}ms"></i></div>`
  if (v.phase === 'spin') return `<p>누가 걸릴까…</p><button data-do="skip">돌림판 건너뛰기</button>`
  if (v.phase === 'choose')
    return `<p>${mine ? '총에 넣을 카드 한 장을 골라라. 안 터지면 다음 사람에게 넘어간다' : `${who} 카드 고르는 중`}</p>
      <div class="hand">${v.hand.map((id, i) => cardHtml(id, i, mine)).join('')}</div>${mine ? '<button data-do="card" data-n="-1">안 넣고 넘어가기</button>' : ''}${bar}`
  if (v.phase === 'aim') {
    const did = v.played ? `${CARDS[v.played].icon} ${CARDS[v.played].name} 장전` : '카드 없이 간다'
    return `<p>${mine ? '' : `${who} · `}${did}</p>${mine ? '<button class="main fire" data-do="fire">방아쇠 당기기</button>' : '<p>숨 참는 중…</p>'}${bar}`
  }
  if (v.phase === 'result') return `<div class="lines">${(v.shot!.lines.length ? v.shot!.lines : ['살았다']).map((l) => `<p>${esc(l)}</p>`).join('')}</div>`
  return `<p>${v.turn}차례 만에 끝났다</p><div class="row">${net.role === 'guest' ? '<p>방장이 다음 판을 준비하는 중</p>' : '<button class="main" data-do="again">한 판 더</button>'}<button data-do="quit">나가기</button></div>`
}
function board(v: View) {
  const half = Math.ceil(v.players.length / 2)
  const ids = v.players.map((_, i) => i)
  return `<main class="board ${v.phase}">
    <section class="seats">${ids.slice(0, half).map((i) => seat(v, i)).join('')}</section>
    <section class="mid">
      <div class="info"><h3>탄창</h3><svg class="drum" viewBox="-23 -23 46 46" aria-hidden="true">${drum(v, 0, 0, 1)}</svg><p>남은 <b>${v.left}</b>칸 중 <br>실탄 <b class="red">${v.live}</b>발</p></div>
      ${center(v)}
      <div class="info fx"><h3>총에 걸린 효과</h3>${v.effects.length ? `<ul>${v.effects.map((id) => `<li class="${CARDS[id].kind}" title="${CARDS[id].text}">${CARDS[id].icon} ${CARDS[id].name}</li>`).join('')}</ul>` : '<p>없음</p>'}</div>
    </section>
    <section class="seats low">${ids.slice(half).map((i) => seat(v, i)).join('')}</section>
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
  view = v
  document.body.dataset.theme = THEMES[v.theme].id
  document.body.classList.toggle('shake', v.phase === 'result' && !!v.shot?.hit)
  app.innerHTML = v.phase === 'lobby' ? lobby(v) : board(v)
  if (v.phase === 'spin') runWheel(v)
  else if (v.phase === 'result') v.shot!.hit ? sfx.bang() : sfx.click()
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

home()
tools()
