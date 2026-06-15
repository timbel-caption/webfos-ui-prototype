// 캡션 송출 로그(EUC-KR) 텍스트를 개행 단위 자막 그룹으로 변환한다.
//
// 로그 한 줄 예:
//   2026-05-09 오후 08:00:03.060: [CAPTION][좌측에 ] --> OK
//   2026-05-09 오후 08:00:03.481: [CAPTION][NEW LINE(1)] --> OK   (개행 마커)
//   2026-05-09 오후 08:00:03.490: 02-05-1E-42-...-03              (HEX 라인, 무시)
//
// 규칙(사용자 확정):
//  - [CAPTION][...] --> OK 패턴만 추출, HEX 라인 등은 무시
//  - NEW LINE(n) 은 그룹 구분(flush). 마커 자신의 시각은 사용하지 않음
//  - 마커 사이의 캡션 텍스트를 하이픈/공백 포함 무손실로 이어붙여 한 줄을 만든다
//  - 그룹 시각 = 그 그룹의 첫 캡션 시각
//  - timeMs 는 날짜+시각을 환산한 절대 ms(파일 경계/자정을 넘겨도 안전)

const CAPTION_RE =
  /^(\d{4})-(\d{2})-(\d{2})\s+(오전|오후)\s+(\d{1,2}):(\d{2}):(\d{2})\.(\d{3}):\s*\[CAPTION\]\[([\s\S]*)\]\s*-->\s*OK\s*$/
const NEWLINE_RE = /^NEW LINE\(\d+\)$/

function pad(n, len = 2) {
  return String(n).padStart(len, '0')
}

// 절대 ms 환산 (로컬 타임존 기준). 시각 차 계산용이라 타임존은 무관.
function toAbsoluteMs(year, month, day, ampm, hh, mm, ss, ms) {
  let hour = hh
  if (ampm === '오후' && hour < 12) hour += 12
  if (ampm === '오전' && hour === 12) hour = 0
  return new Date(year, month - 1, day, hour, mm, ss, ms).getTime()
}

function timeLabelOf(absMs) {
  const d = new Date(absMs)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`
}

// 단일 파일 텍스트 → 그룹 배열. 각 항목: { timeMs, timeLabel, text }
export function parseCaptionLog(text) {
  const groups = []
  let current = null

  const lines = String(text).split(/\r?\n/)
  for (const line of lines) {
    const m = CAPTION_RE.exec(line)
    if (!m) continue // HEX 라인 등 캡션이 아닌 줄은 무시

    const [, y, mo, d, ampm, hh, mm, ss, ms, inner] = m

    if (NEWLINE_RE.test(inner)) {
      // 개행 마커: 현재 그룹 flush
      if (current) {
        groups.push(current)
        current = null
      }
      continue
    }

    const absMs = toAbsoluteMs(+y, +mo, +d, ampm, +hh, +mm, +ss, +ms)
    if (!current) {
      current = { timeMs: absMs, timeLabel: timeLabelOf(absMs), text: '' }
    }
    current.text += inner // 무손실 누적 (trim/하이픈 제거 금지)
  }

  if (current) groups.push(current)
  return groups
}

// 여러 파일을 입력 순서대로 파싱해 이어붙인다. files: [{ name, text }]
export function parseCaptionFiles(files) {
  const groups = []
  for (const f of files) {
    const parsed = parseCaptionLog(f.text)
    for (const g of parsed) groups.push(g)
  }
  return groups
}
