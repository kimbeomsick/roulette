// 첫 화면에 보여줄 빌드 시각. 배포는 push할 때마다 새로 빌드하므로 마지막 업데이트 시각과 같다.
const built = new Date().toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
export default { base: './', define: { __BUILT__: JSON.stringify(built) } }
