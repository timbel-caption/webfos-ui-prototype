// 변환된 자막 그룹 → SRT 문자열 생성.
//
// - 선택 구간 [startIdx, endIdx] 의 그룹만 출력
// - 시작행이 사용자가 지정한 시작 시각(startMs)에 오도록 전체를 offset 이동
// - 각 자막 종료 = 다음 자막 시작, 마지막 자막 종료 = 시작 + tailMs(기본 3초)

const SRT_TIME_RE = /^(\d{1,2}):(\d{2}):(\d{2})[.,](\d{1,3})$/

// "HH:MM:SS,mmm" 또는 "HH:MM:SS.mmm" → ms. 형식 불일치 시 null.
export function parseSrtTime(str) {
  const m = SRT_TIME_RE.exec(String(str).trim())
  if (!m) return null
  const [, hh, mm, ss, ms] = m
  return (
    +hh * 3600000 +
    +mm * 60000 +
    +ss * 1000 +
    +ms.padEnd(3, '0')
  )
}

function pad(n, len = 2) {
  return String(n).padStart(len, '0')
}

// ms → "HH:MM:SS,mmm" (SRT 포맷). 음수는 0으로 클램프.
export function formatSrtTime(ms) {
  let t = Math.max(0, Math.round(ms))
  const h = Math.floor(t / 3600000)
  t -= h * 3600000
  const m = Math.floor(t / 60000)
  t -= m * 60000
  const s = Math.floor(t / 1000)
  const msec = t - s * 1000
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(msec, 3)}`
}

// SRT 텍스트 → cue 배열 [{ startMs, endMs, text }]
export function parseSrt(text) {
  const cues = []
  const blocks = String(text).replace(/\r\n/g, '\n').split(/\n\s*\n/)
  for (const block of blocks) {
    const lines = block.split('\n')
    const arrowIdx = lines.findIndex((l) => l.includes('-->'))
    if (arrowIdx < 0) continue
    const [left, right = ''] = lines[arrowIdx].split('-->')
    const startMs = parseSrtTime(left.trim())
    const endMs = parseSrtTime(right.trim().split(/\s+/)[0]) // 우측 위치정보(X1:..) 무시
    if (startMs == null || endMs == null) continue
    const cueText = lines.slice(arrowIdx + 1).join('\n').trim()
    cues.push({ startMs, endMs, text: cueText })
  }
  return cues
}

// cue 배열 + 오프셋(ms) → SRT 문자열. 음수 시각은 0으로 클램프.
export function buildSyncedSrt(cues, offsetMs = 0) {
  if (!cues || cues.length === 0) return ''
  return (
    cues
      .map((c, i) => {
        const s = Math.max(0, c.startMs + offsetMs)
        const e = Math.max(0, c.endMs + offsetMs)
        return `${i + 1}\n${formatSrtTime(s)} --> ${formatSrtTime(e)}\n${c.text}`
      })
      .join('\n\n') + '\n'
  )
}

export function buildSrt(groups, startIdx, endIdx, startMs, tailMs = 3000) {
  if (!groups || groups.length === 0) return ''
  if (startIdx == null || endIdx == null) return ''
  if (startIdx < 0 || endIdx >= groups.length || startIdx > endIdx) return ''
  if (startMs == null || Number.isNaN(startMs)) return ''

  const offset = startMs - groups[startIdx].timeMs
  const blocks = []

  for (let i = startIdx; i <= endIdx; i++) {
    const seq = i - startIdx + 1
    const start = groups[i].timeMs + offset
    let end
    if (i < endIdx) {
      end = groups[i + 1].timeMs + offset
      if (end <= start) end = start + tailMs // 시각 역전 보정
    } else {
      end = start + tailMs
    }
    blocks.push(
      `${seq}\n${formatSrtTime(start)} --> ${formatSrtTime(end)}\n${groups[i].text}`
    )
  }

  // SRT 는 블록 사이 빈 줄, 마지막 개행으로 끝맺음
  return blocks.join('\n\n') + '\n'
}
