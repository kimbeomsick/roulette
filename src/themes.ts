// 컨셉 3개와 캐릭터 24명. 그림은 전부 코드로 그린 SVG라 이미지 파일이 없다.
type Eyes = (x1: number, x2: number, y: number, r?: number) => string
export interface Char { name: string; color: string; draw: (c: string, e: Eyes) => string }
export interface Theme { id: string; name: string; desc: string; gun: string; chars: Char[] }

const SKIN = '#f3c39b'
const body = (c: string) => `<path d="M12 104q2-30 38-30t38 30z" fill="${c}"/>`
const head = (c = SKIN, r = 24) => `<circle cx="50" cy="52" r="${r}" fill="${c}"/>`
const line = (d: string, w = 4) => `<path d="${d}" fill="none" stroke-width="${w}"/>`
const smile = (y = 63, w = 7) => line(`M${50 - w} ${y}q${w} ${w} ${w * 2} 0`)
const flat = (y = 64) => line(`M43 ${y}h14`)

export const THEMES: Theme[] = [
  {
    id: 'salon', name: '황혼의 살롱', desc: '해 질 녘, 서부 끝자락의 술집',
    gun: `<path d="M6 22h70v13H52l-4 7H34l-8 26H8l8-30-10-4z" fill="#8d97a5"/><path d="M16 38h18l-8 30H8z" fill="#8a4f2b"/><rect x="34" y="18" width="20" height="21" rx="4" fill="#c3ccd6"/><path d="M34 25h20M34 32h20" stroke-width="2.5"/>`,
    chars: [
      { name: '보안관', color: '#3f7fd6', draw: (c, e) => body(c) + head() + e(42, 58, 52) + `<path d="M34 61q16-9 32 0-5 7-16 3-11 4-16-3z" fill="#7a4a25"/><path d="M14 38q36 12 72 0l-14-6-4-20H32l-4 20z" fill="#b98146"/><path d="M50 78l4 7 8 1-6 6 2 8-8-4-8 4 2-8-6-6 8-1z" fill="#ffd23a"/>` },
      { name: '무법자', color: '#d63a34', draw: (c, e) => body('#3b3038') + head() + e(42, 58, 48) + `<path d="M27 56h46l-6 20-17 12-17-12z" fill="${c}"/><path d="M12 36q38 10 76 0l-18-6-6-20-14 5-14-5-6 20z" fill="#2c2430"/>` + line('M36 41l9 3M64 41l-9 3') },
      { name: '선인장', color: '#4caf50', draw: (c, e) => `<path d="M34 104V36a16 16 0 0 1 32 0v68z" fill="${c}"/><path d="M34 78H22q-8 0-8-9V56a5 5 0 0 1 11 0v11h9zM66 70h10V52a5 5 0 0 1 11 0v18q0 11-11 11H66z" fill="${c}"/>` + e(43, 57, 48) + smile(58) + `<path d="M42 20q-8-8 2-10 2-9 9-3 9-3 7 6 6 8-4 8z" fill="#ff7fb0"/>` + line('M44 78v7M56 88v6M50 72v5', 3) },
      { name: '바텐더', color: '#8e5bd0', draw: (c, e) => body('#fff6e6') + `<path d="M32 104V80l18 18 18-18v24z" fill="${c}"/><path d="M50 82l-11-6v12zM50 82l11-6v12z" fill="#201418"/>` + head('#c98d62') + e(42, 58, 50) + line('M50 60q-8-4-16 3M50 60q8-4 16 3', 5) + `<path d="M27 46q2-22 23-22t23 22q-12-12-23-12t-23 12z" fill="#2c1c18"/>` },
      { name: '광부', color: '#f2a02e', draw: (c, e) => body('#4f6b8a') + head() + `<path d="M27 54q23 6 46 0-1 34-23 38-22-4-23-38z" fill="#d9d4cc"/>` + e(42, 58, 49) + flat(66) + `<path d="M22 42q0-28 28-28t28 28z" fill="${c}"/><circle cx="50" cy="28" r="9" fill="#fff7b8"/>` },
      { name: '도박사', color: '#16a08c', draw: (c) => body(c) + head('#e9b089') + `<path d="M36 46h13v10H36zM52 46h13v10H52z" fill="#201418"/>` + line('M48 49h5') + line('M42 65q9 4 15-3') + `<path d="M22 38h56l-10-6V8H32v24z" fill="#28384a"/><path d="M32 26h36v7H32z" fill="${c}"/><rect x="58" y="8" width="13" height="18" rx="2" fill="#fff" transform="rotate(16 64 17)"/><path d="M66 13l4 5-5 4-3-5z" fill="#d63a34" stroke="none"/>` },
      { name: '장의사', color: '#7d8aa0', draw: (c, e) => body('#2b2f3a') + `<ellipse cx="50" cy="54" rx="19" ry="27" fill="#dfe4dc"/>` + e(43, 57, 52) + line('M36 44l9-3M64 44l-9-3M44 70h12') + `<path d="M24 32h52l-9-5L65 2H35l-2 25z" fill="${c}"/><path d="M34 19h32v8H34z" fill="#2b2f3a"/>` },
      { name: '황소', color: '#a5583a', draw: (c, e) => body(c) + `<path d="M26 36Q6 34 8 14q10 12 24 12zM74 36q20-2 18-22-10 12-24 12z" fill="#fff0d0"/><path d="M27 30q23-12 46 0l-4 34H31z" fill="${c}"/>` + e(40, 60, 46) + `<ellipse cx="50" cy="68" rx="21" ry="14" fill="#e8b79a"/><circle cx="43" cy="66" r="2.5"/><circle cx="57" cy="66" r="2.5"/><path d="M43 73a7 7 0 0 0 14 0" fill="none" stroke="#ffd23a" stroke-width="5"/>` },
    ],
  },
  {
    id: 'station', name: '고장난 우주정거장', desc: '산소도 농담도 바닥난 궤도 위',
    gun: `<path d="M20 40h18l-6 28H12z" fill="#3d4a78"/><path d="M8 18h40l6 6v12l-6 8H8q-6-13 0-26z" fill="#e8f0ff"/><path d="M54 24h16v12H54z" fill="#5ee0d0"/><circle cx="76" cy="30" r="8" fill="#ff5fa2"/><path d="M26 20v22M36 20v22" stroke="#ff5fa2" stroke-width="5"/>`,
    chars: [
      { name: '함장', color: '#ff8a3d', draw: (c, e) => body('#f4f6ff') + `<circle cx="50" cy="48" r="33" fill="#f4f6ff"/><rect x="24" y="30" width="52" height="38" rx="18" fill="${SKIN}"/>` + e(42, 58, 48) + smile(57) + `<path d="M42 82h16v12H42z" fill="${c}"/><path d="M46 15V4h8v11z" fill="${c}"/>` },
      { name: '외계인', color: '#7ed957', draw: (c, e) => body('#46505f') + `<path d="M50 12c30 0 36 26 26 44-7 13-17 22-26 22s-19-9-26-22C14 38 20 12 50 12z" fill="${c}"/><ellipse cx="37" cy="46" rx="9" ry="13" fill="#14101c" transform="rotate(-24 37 46)"/><ellipse cx="63" cy="46" rx="9" ry="13" fill="#14101c" transform="rotate(24 63 46)"/>` + e(37, 63, 45, 0) + line('M45 67h10') },
      { name: '로봇', color: '#5aa9e6', draw: (c, e) => `<path d="M22 104V82h56v22z" fill="${c}"/><rect x="22" y="26" width="56" height="50" rx="8" fill="#cbd6e2"/><rect x="29" y="34" width="42" height="20" rx="5" fill="#1d2a44"/>` + `<g style="--eye:#5ef0ff">${e(41, 59, 44)}</g>` + line('M36 64h28M43 60v8M50 60v8M57 60v8', 3) + line('M50 26V12') + `<circle cx="50" cy="10" r="6" fill="#ff5a5a"/><path d="M14 42h8v18h-8zM78 42h8v18h-8z" fill="${c}"/>` },
      { name: '문어', color: '#e255a1', draw: (c, e) => `<path d="M18 48a32 34 0 0 1 64 0q0 14-6 22 4 14 16 14-4 12-18 6-2 14-12 12-6-3-5-12-4 14-14 0 0 10-6 12-10 1-11-12-14 6-18-6 12 0 16-14-6-8-6-22z" fill="${c}"/>` + e(39, 61, 50, 6) + `<ellipse cx="50" cy="65" rx="6" ry="5" fill="#7d1f55"/><circle cx="34" cy="28" r="4" fill="#ffb3da" stroke="none"/><circle cx="47" cy="21" r="3" fill="#ffb3da" stroke="none"/>` },
      { name: '우주냥', color: '#ffd166', draw: (c, e) => body('#6b5bd6') + `<path d="M22 58L20 18l19 13h22l19-13-2 40q-6 20-28 20T22 58z" fill="${c}"/>` + e(38, 62, 50, 5) + `<path d="M46 58h8l-4 5z" fill="#ff7f8e"/>` + line('M50 63q-4 6-9 2M50 63q4 6 9 2M26 58l-14-3M26 64l-13 4M74 58l14-3M74 64l13 4', 3) + line('M43 34v7M50 33v9M57 34v7', 4) },
      { name: '슬라임', color: '#3ddbc1', draw: (c, e) => `<path d="M10 104q-2-20 8-32 6-52 32-52t32 52q10 12 8 32z" fill="${c}"/><circle cx="34" cy="80" r="6" fill="#b5fff2" stroke="none"/><circle cx="66" cy="88" r="4" fill="#b5fff2" stroke="none"/><path d="M34 38q4-9 12-10" fill="none" stroke="#dffff9" stroke-width="6"/>` + e(41, 61, 54, 6) + `<path d="M40 66h22q-2 13-11 13t-11-13z" fill="#0f6b60"/>` },
      { name: '뇌박사', color: '#ff9eb5', draw: (c, e) => body('#f4f6ff') + `<path d="M28 50h44l-6 28H34z" fill="${SKIN}"/><path d="M22 48q-6-14 8-20 2-14 16-12 12-8 20 4 14 2 12 14 6 8-4 14z" fill="${c}"/>` + line('M36 44q-4-10 6-12M50 46V24M64 44q4-10-6-12', 3) + e(42, 58, 57) + `<circle cx="42" cy="57" r="8" fill="none"/><circle cx="58" cy="57" r="8" fill="none"/>` + flat(71) },
      { name: '운석이', color: '#9b8579', draw: (c, e) => `<path d="M18 44l12-22 24-8 22 12 10 26-8 28-24 14-26-6-14-20z" fill="${c}"/><circle cx="66" cy="32" r="7" fill="#6f5c52"/><circle cx="30" cy="66" r="5" fill="#6f5c52"/><circle cx="68" cy="76" r="4" fill="#6f5c52"/>` + e(40, 60, 50, 5) + line('M32 40l13 5M68 42l-11 4', 5) + line('M42 67q8-7 16 0') },
    ],
  },
  {
    id: 'manor', name: '귀신의 저택', desc: '자정이 지나면 손님이 늘어나는 집',
    gun: `<path d="M8 42q-4 20 6 26l16-3q-6-12 4-25z" fill="#5a3322"/><path d="M8 28q10-10 30-8h38l8-5v22l-8-4H40l-6 8H12q-8-6-4-13z" fill="#c9a04a"/><path d="M30 20q-2-12 9-12l2 12z" fill="#7d5fc4"/>`,
    chars: [
      { name: '백작', color: '#c9283e', draw: (c, e) => `<path d="M8 104l10-44 32 22 32-22 10 44z" fill="${c}"/>` + head('#e9e4f2') + `<path d="M25 52q-2-30 25-30t25 30q-4-14-12-15l-13 9-13-9q-8 1-12 15z" fill="#201824"/>` + e(41, 59, 54) + line('M41 65h18') + `<path d="M43 66h5l-2.500 7zM52 66h5l-2.500 7z" fill="#fff" stroke-width="2"/>` },
      { name: '호박이', color: '#ff8c1a', draw: (c, e) => body('#3f5d36') + `<path d="M50 28c12-8 36-2 36 24S66 82 50 78C34 82 14 78 14 52s24-32 36-24z" fill="${c}"/><path d="M47 28q-2-14 9-18l5 6q-7 4-5 12z" fill="#4f7a3a"/>` + line('M50 28q-14 22 0 50M50 28q14 22 0 50', 2) + e(36, 64, 46, 6) + `<path d="M28 58l8 4 6-3 8 4 8-4 6 3 8-4q-6 16-22 16T28 58z" fill="#5a1f00"/>` },
      { name: '꼬마유령', color: '#e8ecff', draw: (c, e) => `<path d="M20 100V46a30 32 0 0 1 60 0v54l-10-9-10 9-10-9-10 9-10-9z" fill="${c}"/>` + e(40, 60, 46, 6) + `<ellipse cx="50" cy="63" rx="6" ry="8" fill="#14101c"/><circle cx="31" cy="57" r="5" fill="#ffb3c7" stroke="none"/><circle cx="69" cy="57" r="5" fill="#ffb3c7" stroke="none"/>` },
      { name: '미라', color: '#d9c79a', draw: (c, e) => body(c) + `<ellipse cx="50" cy="48" rx="26" ry="30" fill="${c}"/><path d="M26 40h48v14H26z" fill="#2c2430"/><g style="--eye:#ffe14d">${e(41, 59, 47)}</g>` + line('M28 32l42-8M25 62l50-4M32 72l38-6M20 88l58 8M74 60l12 14', 3) },
      { name: '마녀', color: '#8d4fd6', draw: (c, e) => body(c) + `<path d="M24 84V46h52v38z" fill="#ff8c1a"/>` + head('#a9d68a', 22) + e(42, 58, 52) + `<path d="M50 54l6 9h-7z" fill="#8fbd70" stroke-width="3"/>` + smile(67, 6) + `<path d="M10 40q40 10 80 0l-22-8L56 2 46 10 32 32z" fill="${c}"/><path d="M33 29q17 5 34 0l2 7q-19 5-39 0z" fill="#ffd23a"/>` },
      { name: '늑대인간', color: '#6f7f99', draw: (c, e) => body('#8a3b2e') + `<path d="M20 56l-2-42 20 14h24l20-14-2 42 6 8-12 2-10 12H36L26 66l-12-2z" fill="${c}"/><path d="M38 58q12-8 24 0l-4 16H42z" fill="#d9dfe8"/><g style="--eye:#ffd23a">${e(38, 62, 46, 5)}</g><path d="M45 56h10l-5 6z" fill="#14101c"/>` + line('M43 68l4 4 3-4 3 4 4-4', 3) },
      { name: '해골', color: '#f6f1df', draw: (c, e) => body('#30323f') + `<path d="M22 46a28 29 0 0 1 56 0q0 14-9 18v12H31V64q-9-4-9-18z" fill="${c}"/><circle cx="38" cy="48" r="9" fill="#14101c"/><circle cx="62" cy="48" r="9" fill="#14101c"/><g style="--eye:#7de8ff">${e(38, 62, 48)}</g><path d="M50 56l4 7h-8z" fill="#14101c"/>` + line('M41 68v8M50 68v8M59 68v8', 3) },
      { name: '프랑켄', color: '#5fa86a', draw: (c, e) => body('#4a4458') + `<path d="M27 28h46v44l-8 8H35l-8-8z" fill="${c}"/><path d="M24 36V16h52v20l-8-6-8 6-10-6-10 6-8-6z" fill="#1d1a26"/><path d="M17 58h10v9H17zM73 58h10v9H73z" fill="#aab4c2"/>` + e(41, 59, 49) + line('M34 41h32', 5) + flat(66) + line('M62 56v12M58 60h8', 2.5) },
    ],
  },
]

/** 캐릭터 그림. out이면 눈이 X가 된다. */
export function face(theme: number, char: number, out = false): string {
  const c = THEMES[theme].chars[char]
  const eyes: Eyes = (x1, x2, y, r = 4) =>
    [x1, x2].map((x) =>
      out
        ? `<path d="M${x - 5} ${y - 5}l10 10M${x + 5} ${y - 5}l-10 10" stroke="var(--eye,#14101c)" stroke-width="4"/>`
        : r ? `<circle cx="${x}" cy="${y}" r="${r}" fill="var(--eye,#14101c)" stroke="none"/><circle cx="${x + r / 3}" cy="${y - r / 3}" r="${r / 3}" fill="#fff" stroke="none"/>` : `<circle cx="${x + 3}" cy="${y - 5}" r="3" fill="#fff" stroke="none"/>`,
    ).join('')
  return `<svg class="face" viewBox="4 0 92 100" aria-hidden="true"><g stroke="#14101c" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">${c.draw(c.color, eyes)}</g></svg>`
}
export const gun = (theme: number) =>
  `<svg class="gun" viewBox="0 0 90 74" aria-hidden="true"><g stroke="#14101c" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">${THEMES[theme].gun}</g></svg>`
