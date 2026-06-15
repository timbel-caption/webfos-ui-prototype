import { useEffect, useMemo, useRef, useState } from 'react'
import { useToast } from '../../contexts/ToastContext'
import { trimConcat, convertToMp4 } from './ffmpegClient'
import './styles.css'

const SIZE_WARN_BYTES = 1.5 * 1024 * 1024 * 1024 // 1.5GB 이상이면 경고

let idSeq = 0
const nextId = () => `clip_${++idSeq}`

function fmt(sec) {
  if (sec == null || Number.isNaN(sec)) return '--:--'
  const s = Math.max(0, sec)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = Math.floor(s % 60)
  const ms = Math.round((s - Math.floor(s)) * 1000)
  const mm = String(m).padStart(2, '0')
  const sss = String(ss).padStart(2, '0')
  const msss = String(ms).padStart(3, '0')
  return h > 0 ? `${h}:${mm}:${sss}.${msss}` : `${mm}:${sss}.${msss}`
}

function fmtBytes(n) {
  if (n == null) return '-'
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`
}

function readDuration(url) {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video')
    v.preload = 'metadata'
    v.onloadedmetadata = () => resolve(v.duration)
    v.onerror = () => reject(new Error('메타데이터 읽기 실패'))
    v.src = url
  })
}

function VideoEditor() {
  const { showToast } = useToast()
  const fileInputRef = useRef(null)
  const videoRef = useRef(null)

  const [clips, setClips] = useState([]) // [{ id, file, url, name, duration }]
  const [selectedId, setSelectedId] = useState(null)
  const [previewTime, setPreviewTime] = useState(0)
  const [startSec, setStartSec] = useState(null)
  const [endSec, setEndSec] = useState(null)
  const [processing, setProcessing] = useState(false)
  const [progress, setProgress] = useState(0)
  const [converting, setConverting] = useState(false)
  const [convText, setConvText] = useState('')
  const [convPct, setConvPct] = useState(0)

  // 언마운트 시 objectURL 정리
  useEffect(() => {
    return () => {
      clips.forEach((c) => URL.revokeObjectURL(c.url))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const offsets = useMemo(() => {
    const arr = []
    let acc = 0
    for (const c of clips) {
      arr.push(acc)
      acc += c.duration || 0
    }
    return arr
  }, [clips])

  const total = useMemo(
    () => clips.reduce((s, c) => s + (c.duration || 0), 0),
    [clips]
  )

  const selectedIndex = clips.findIndex((c) => c.id === selectedId)
  const selectedClip = selectedIndex >= 0 ? clips[selectedIndex] : null
  const previewGlobal =
    selectedIndex >= 0 ? offsets[selectedIndex] + previewTime : 0

  const ranges = useMemo(() => {
    if (startSec == null || endSec == null || endSec - startSec <= 0.02) return []
    const out = []
    clips.forEach((c, i) => {
      const cs = offsets[i]
      const inSec = Math.max(0, startSec - cs)
      const outSec = Math.min(c.duration || 0, endSec - cs)
      if (outSec - inSec > 0.02) {
        const full = inSec <= 0.02 && outSec >= (c.duration || 0) - 0.02
        out.push({ index: i, inSec, outSec, full })
      }
    })
    return out
  }, [clips, offsets, startSec, endSec])

  const estBytes = useMemo(() => {
    let b = 0
    for (const r of ranges) {
      const c = clips[r.index]
      const dur = c.duration || 0
      if (dur <= 0) continue
      b += c.file.size * ((r.outSec - r.inSec) / dur)
    }
    return b
  }, [ranges, clips])

  const rangeValid = ranges.length > 0
  const tooBig = estBytes > SIZE_WARN_BYTES
  const busy = processing || converting

  const resetSelection = () => {
    setStartSec(null)
    setEndSec(null)
  }

  const handleFiles = async (list) => {
    const picked = Array.from(list || [])
    if (picked.length === 0) return
    const added = []
    try {
      for (const file of picked) {
        let useFile = file
        let name = file.name
        const isMp4 = /\.mp4$/i.test(name) || file.type === 'video/mp4'
        if (!isMp4) {
          // AVI 등 비-MP4 → mp4로 변환(리먹스 우선 → 실패 시 재인코딩)
          setConverting(true)
          setConvText(`${name} → MP4 변환 중…`)
          setConvPct(0)
          const blob = await convertToMp4({
            file,
            onProgress: (e) => {
              const p = Math.round((e?.progress || 0) * 100)
              setConvPct(Math.max(0, Math.min(100, p)))
            },
          })
          name = name.replace(/\.[^.]+$/, '') + '.mp4'
          useFile = new File([blob], name, { type: 'video/mp4' })
        }
        const url = URL.createObjectURL(useFile)
        let duration = 0
        try {
          duration = await readDuration(url)
        } catch {
          showToast(`${name} 메타데이터를 읽지 못했습니다.`, 'error')
        }
        added.push({ id: nextId(), file: useFile, url, name, duration })
      }
    } catch (err) {
      console.error(err)
      showToast(err?.message || 'MP4 변환에 실패했습니다.', 'error')
    } finally {
      setConverting(false)
      setConvText('')
      setConvPct(0)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }

    if (added.length === 0) return
    setClips((prev) => {
      const next = [...prev, ...added]
      if (selectedId == null && next.length > 0) setSelectedId(next[0].id)
      return next
    })
    resetSelection()
  }

  const removeClip = (id) => {
    setClips((prev) => {
      const target = prev.find((c) => c.id === id)
      if (target) URL.revokeObjectURL(target.url)
      const next = prev.filter((c) => c.id !== id)
      if (selectedId === id) setSelectedId(next[0]?.id ?? null)
      return next
    })
    resetSelection()
  }

  const clearClips = () => {
    clips.forEach((c) => URL.revokeObjectURL(c.url))
    setClips([])
    setSelectedId(null)
    resetSelection()
  }

  const moveClip = (index, dir) => {
    setClips((prev) => {
      const next = [...prev]
      const j = index + dir
      if (j < 0 || j >= next.length) return prev
      ;[next[index], next[j]] = [next[j], next[index]]
      return next
    })
    resetSelection()
  }

  // 미리보기 영상을 delta(초)만큼 앞/뒤로 이동
  const nudge = (delta) => {
    const v = videoRef.current
    if (!v) return
    const dur = selectedClip?.duration || v.duration || 0
    const t = Math.min(Math.max(0, (v.currentTime || 0) + delta), dur)
    v.currentTime = t
    setPreviewTime(t)
  }

  const markStart = () => {
    if (selectedIndex < 0) return
    const t = offsets[selectedIndex] + (videoRef.current?.currentTime || 0)
    setStartSec(t)
    if (endSec != null && t >= endSec) setEndSec(null)
  }

  const markEnd = () => {
    if (selectedIndex < 0) return
    const t = offsets[selectedIndex] + (videoRef.current?.currentTime || 0)
    if (startSec != null && t <= startSec) {
      showToast('종료점은 시작점보다 뒤여야 합니다.', 'error')
      return
    }
    setEndSec(t)
  }

  const handleExport = async () => {
    if (!rangeValid) {
      showToast('시작점과 종료점을 지정하세요.', 'error')
      return
    }
    setProcessing(true)
    setProgress(0)
    try {
      const blob = await trimConcat({
        files: clips.map((c) => c.file),
        ranges,
        onProgress: (e) => {
          const p = Math.round((e?.progress || 0) * 100)
          setProgress(Math.max(0, Math.min(100, p)))
        },
      })
      const base = clips[0]?.name?.replace(/\.[^.]+$/, '') || 'video'
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${base}_edited.mp4`
      a.click()
      URL.revokeObjectURL(url)
      showToast(`내보내기 완료 (${fmtBytes(blob.size)})`, 'success')
    } catch (err) {
      console.error(err)
      showToast(err?.message || '내보내기에 실패했습니다.', 'error')
    } finally {
      setProcessing(false)
    }
  }

  return (
    <div className="ve">
      <section className="dt-section">
        <div className="dt-section-head">
          <h2>영상 편집 (MP4 트림·결합)</h2>
          <p className="dt-help">
            동일 코덱 MP4 여러 개를 추가해 순서대로 나열한 뒤, 영상을 보며 전체 타임라인 기준
            시작점·종료점을 지정해 하나의 MP4로 내보냅니다. 브라우저 자원만 사용(무손실 ·
            키프레임 단위 컷). AVI 등 MP4가 아닌 파일은 추가 시 자동으로 MP4로 변환됩니다(가능하면
            무손실 리먹스, 안 되면 재인코딩 — 장시간 영상은 느릴 수 있음).
          </p>
        </div>

        <div className="dt-toolbar">
          <input
            ref={fileInputRef}
            type="file"
            accept="video/mp4,video/*"
            multiple
            className="dt-file-input"
            onChange={(e) => handleFiles(e.target.files)}
          />
          <button
            className="btn btn-primary"
            disabled={processing || converting}
            onClick={() => fileInputRef.current?.click()}
          >
            파일 추가
          </button>
          {clips.length > 0 && (
            <button
              className="btn btn-secondary"
              disabled={processing || converting}
              onClick={clearClips}
            >
              전체 초기화
            </button>
          )}
          {clips.length > 0 && (
            <span className="dt-help dt-inline-help">
              클립 {clips.length}개 · 총 길이 {fmt(total)}
            </span>
          )}
        </div>

        {converting && (
          <div className="ve-conv">
            <span className="dt-help">{convText} {convPct}%</span>
            <div className="ve-progress">
              <div className="ve-progress-bar" style={{ width: `${convPct}%` }} />
            </div>
          </div>
        )}

        {clips.length > 0 && (
          <ul className="ve-clip-list">
            {clips.map((c, i) => (
              <li
                key={c.id}
                className={`ve-clip${c.id === selectedId ? ' active' : ''}`}
                onClick={() => {
                  setSelectedId(c.id)
                  setPreviewTime(0)
                }}
              >
                <span className="dt-file-order">{i + 1}</span>
                <span className="ve-clip-name">{c.name}</span>
                <span className="ve-clip-meta">
                  {fmt(c.duration)} · 시작 {fmt(offsets[i])}
                </span>
                <span className="ve-clip-actions" onClick={(e) => e.stopPropagation()}>
                  <button
                    className="dt-icon-btn"
                    disabled={i === 0 || busy}
                    onClick={() => moveClip(i, -1)}
                    title="위로"
                  >
                    ↑
                  </button>
                  <button
                    className="dt-icon-btn"
                    disabled={i === clips.length - 1 || busy}
                    onClick={() => moveClip(i, 1)}
                    title="아래로"
                  >
                    ↓
                  </button>
                  <button
                    className="dt-icon-btn danger"
                    disabled={busy}
                    onClick={() => removeClip(c.id)}
                    title="제거"
                  >
                    &times;
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {selectedClip && (
        <section className="dt-section">
          <div className="dt-section-head">
            <h2>미리보기 · 편집점 지정</h2>
            <p className="dt-help">
              클립을 재생/스크럽하며 위치를 맞춘 뒤 시작점/종료점을 지정하세요. 표시되는 시간은
              전체 타임라인 기준입니다.
            </p>
          </div>

          <video
            key={selectedClip.id}
            ref={videoRef}
            className="ve-video"
            src={selectedClip.url}
            controls
            onTimeUpdate={(e) => setPreviewTime(e.target.currentTime)}
          />

          <div className="ve-mark-bar">
            <span className="ve-now">
              현재 위치: <strong>{fmt(previewGlobal)}</strong>
              <span className="dt-help"> (클립 {selectedIndex + 1} · {fmt(previewTime)})</span>
            </span>
            <div className="ve-mark-actions">
              <button className="btn btn-secondary btn-sm" disabled={busy} onClick={() => nudge(-0.1)}>
                ◀ 100ms
              </button>
              <button className="btn btn-secondary btn-sm" disabled={busy} onClick={() => nudge(0.1)}>
                100ms ▶
              </button>
              <span className="ve-mark-sep" />
              <button className="btn btn-secondary btn-sm" disabled={busy} onClick={markStart}>
                시작점 지정
              </button>
              <button className="btn btn-secondary btn-sm" disabled={busy} onClick={markEnd}>
                종료점 지정
              </button>
            </div>
          </div>
        </section>
      )}

      {clips.length > 0 && (
        <section className="dt-section">
          <div className="dt-section-head">
            <h2>내보내기</h2>
          </div>

          <div className="ve-range">
            <div className="ve-range-item">
              <span className="ve-range-label">시작점</span>
              <span className="ve-range-val">{startSec != null ? fmt(startSec) : '미지정'}</span>
            </div>
            <div className="ve-range-item">
              <span className="ve-range-label">종료점</span>
              <span className="ve-range-val">{endSec != null ? fmt(endSec) : '미지정'}</span>
            </div>
            <div className="ve-range-item">
              <span className="ve-range-label">선택 길이</span>
              <span className="ve-range-val">
                {rangeValid ? fmt(endSec - startSec) : '-'}
              </span>
            </div>
            <div className="ve-range-item">
              <span className="ve-range-label">예상 크기</span>
              <span className="ve-range-val">{rangeValid ? fmtBytes(estBytes) : '-'}</span>
            </div>
            {(startSec != null || endSec != null) && (
              <button
                className="btn btn-secondary btn-sm"
                disabled={busy}
                onClick={resetSelection}
              >
                구간 초기화
              </button>
            )}
          </div>

          {tooBig && (
            <p className="ve-warn">
              ⚠ 예상 출력이 큽니다(약 {fmtBytes(estBytes)}). 출력은 메모리에 생성되므로 실패할 수
              있습니다. 구간을 줄여 보세요.
            </p>
          )}

          <div className="dt-toolbar">
            <button
              className="btn btn-primary"
              disabled={!rangeValid || busy}
              onClick={handleExport}
            >
              {processing ? `처리 중… ${progress}%` : 'MP4 내보내기'}
            </button>
            <span className="dt-help dt-inline-help">
              컷은 키프레임으로 스냅됩니다(프레임 정밀 아님). 모든 클립은 동일 코덱이어야 무손실
              결합됩니다.
            </span>
          </div>

          {processing && (
            <div className="ve-progress">
              <div className="ve-progress-bar" style={{ width: `${progress}%` }} />
            </div>
          )}
        </section>
      )}
    </div>
  )
}

export default VideoEditor
