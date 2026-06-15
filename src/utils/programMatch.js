// 프로그램명 자동 매핑 규칙(서버 schedules.service.ts matchProgramByName 와 동일).
// 입력값이 프로그램명으로 시작(접두)하고 그 다음 글자가 단어 경계(끝 또는 한글/영문이 아닌
// 문자)인 후보 중, 이름이 가장 긴 프로그램을 선택. 매핑 없으면 null.
// 예) "무한도전 500회 특집" → "무한도전". "무한"만 있으면 다음 글자 "도"(한글)라 미매칭.
export function matchProgram(name, programs) {
  const text = (name || '').trim()
  if (!text || !Array.isArray(programs)) return null
  const lower = text.toLowerCase()
  let best = null
  for (const p of programs) {
    const pname = (p?.name || '').trim()
    if (!pname) continue
    if (!lower.startsWith(pname.toLowerCase())) continue
    const next = text.charAt(pname.length) // '' if end
    const boundaryOk = next === '' || !/[가-힣A-Za-z]/.test(next)
    if (!boundaryOk) continue
    if (!best || pname.length > best.name.length) best = p
  }
  return best
}
