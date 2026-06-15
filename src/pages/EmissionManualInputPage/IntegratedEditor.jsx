import { useEffect, useMemo, useRef, useState } from 'react'
import { useToast } from '../../contexts/ToastContext'
import { parseCaptionFiles } from './parseCaptionLog'
import { buildSrt, parseSrt, buildSyncedSrt } from './buildSrt'
import { trimConcat, convertToMp4, extractPcm } from './ffmpegClient'
import './styles.css'

const TAIL_MS = 3000 // 마지막 자막 고정 길이

let idSeq = 0
const nextId = () => `iclip_${++idSeq}`

const STEPS = [
  { n: 1, label: '영상 편집' },
  { n: 2, label: '자막 편집' },
  { n: 3, label: '싱크 편집' },
  { n: 4, label: 'PCM 변환' },
  { n: 5, label: '출력' },
]
const OFFSET_STEPS = [-1000, -100, -10, 10, 100, 1000]

function fmtSec(sec) {
  if (sec == null || Number.isNaN(sec)) return '--:--'
  const s = Math.max(0, sec)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = Math.floor(s % 60)
  const ms = Math.round((s - Math.floor(s)) * 1000)
  const mm = String(m).padStart(2, '0')
  const sss = String(ss).padStart(2, '0')
  const msss = String(ms).padStart(3, '0')
  return `${h > 0 ? h + ':' : ''}${mm}:${sss}.${msss}`
}

function fmtOffset(ms) {
  const sign = ms > 0 ? '+' : ms < 0 ? '-' : ''
  return `${sign}${Math.abs(ms)} ms`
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

function IntegratedEditor() {
  const { showToast } = useToast()

  const [step, setStep] = useState(1)

  // 1단계 - 영상
  const vInputRef = useRef(null)
  const vVideoRef = useRef(null)
  const [clips, setClips] = useState([]) // [{id,file,url,name,duration}]
  const [selVidId, setSelVidId] = useState(null)
  const [vPreview, setVPreview] = useState(0)
  const [vStart, setVStart] = useState(null)
  const [vEnd, setVEnd] = useState(null)
  const [converting, setConverting] = useState(false)
  const [convText, setConvText] = useState('')
  const [convPct, setConvPct] = useState(0)

  // 2단계 - 자막(캡션 로그)
  const capInputRef = useRef(null)
  const [capFiles, setCapFiles] = useState([]) // [{name,text}]
  const [capEncoding, setCapEncoding] = useState('euc-kr')
  const [capStartIdx, setCapStartIdx] = useState(null)
  const [capEndIdx, setCapEndIdx] = useState(null)

  // 산출물
  const [building, setBuilding] = useState(false)
  const [buildPct, setBuildPct] = useState(0)
  const [editedBlob, setEditedBlob] = useState(null)
  const [editedUrl, setEditedUrl] = useState(null)
  const [cues, setCues] = useState([])

  // PCM 변환 산출물
  const [pcmBlob, setPcmBlob] = useState(null)
  const [pcmBusy, setPcmBusy] = useState(false)
  const [pcmPct, setPcmPct] = useState(0)

  // 3단계 - 싱크
  const sVideoRef = useRef(null)
  const lastTickRef = useRef(0)
  const [offsetMs, setOffsetMs] = useState(0)
  const [currentMs, setCurrentMs] = useState(0)

  // 정리
  useEffect(() => {
    return () => {
      clips.forEach((c) => URL.revokeObjectURL(c.url))
      if (editedUrl) URL.revokeObjectURL(editedUrl)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ---- 1단계 파생값 ----
  const voffsets = useMemo(() => {
    const arr = []
    let acc = 0
    for (const c of clips) {
      arr.push(acc)
      acc += c.duration || 0
    }
    return arr
  }, [clips])
  const vtotal = useMemo(() => clips.reduce((s, c) => s + (c.duration || 0), 0), [clips])
  const selVidIndex = clips.findIndex((c) => c.id === selVidId)
  const selVid = selVidIndex >= 0 ? clips[selVidIndex] : null
  const vPreviewGlobal = selVidIndex >= 0 ? voffsets[selVidIndex] + vPreview : 0

  const vranges = useMemo(() => {
    if (vStart == null || vEnd == null || vEnd - vStart <= 0.02) return []
    const out = []
    clips.forEach((c, i) => {
      const cs = voffsets[i]
      const inSec = Math.max(0, vStart - cs)
      const outSec = Math.min(c.duration || 0, vEnd - cs)
      if (outSec - inSec > 0.02) {
        const full = inSec <= 0.02 && outSec >= (c.duration || 0) - 0.02
        out.push({ index: i, inSec, outSec, full })
      }
    })
    return out
  }, [clips, voffsets, vStart, vEnd])
  const vRangeValid = vranges.length > 0

  // ---- 2단계 파생값 ----
  const groups = useMemo(() => parseCaptionFiles(capFiles), [capFiles])
  const capValid =
    groups.length > 0 &&
    capStartIdx != null &&
    capEndIdx != null &&
    capStartIdx <= capEndIdx

  // ---- 3단계 재생 추적 ----
  useEffect(() => {
    if (step !== 3 || !editedUrl) return
    let raf
    const loop = () => {
      const v = sVideoRef.current
      if (v) {
        const ms = v.currentTime * 1000
        if (Math.abs(ms - lastTickRef.current) >= 30) {
          lastTickRef.current = ms
          setCurrentMs(ms)
        }
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [step, editedUrl])

  const currentCue = useMemo(() => {
    const t = currentMs - offsetMs
    for (const c of cues) if (t >= c.startMs && t <= c.endMs) return c
    return null
  }, [cues, currentMs, offsetMs])

  // ---- PCM 변환 실행 ----
  const runPcm = async () => {
    if (!editedBlob || pcmBusy) return
    setPcmBusy(true)
    setPcmPct(0)
    try {
      const blob = await extractPcm({
        blob: editedBlob,
        onProgress: (e) => setPcmPct(Math.max(0, Math.min(100, Math.round((e?.progress || 0) * 100)))),
      })
      setPcmBlob(blob)
    } catch (err) {
      console.error(err)
      showToast(err?.message || 'PCM 변환에 실패했습니다.', 'error')
    } finally {
      setPcmBusy(false)
      setPcmPct(0)
    }
  }

  // 4단계 진입 시 PCM 자동 변환(아직 없을 때)
  useEffect(() => {
    if (step === 4 && editedBlob && !pcmBlob && !pcmBusy) runPcm()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, editedBlob])

  // ---- 편집본 무효화 ----
  const clearEdited = () => {
    if (editedUrl) URL.revokeObjectURL(editedUrl)
    setEditedBlob(null)
    setEditedUrl(null)
    setCues([])
    setOffsetMs(0)
    setCurrentMs(0)
    setPcmBlob(null)
  }

  // ---- 1단계 핸들러 ----
  const handleVideoFiles = async (list) => {
    const picked = Array.from(list || [])
    if (picked.length === 0) return
    const added = []
    try {
      for (const file of picked) {
        let useFile = file
        let name = file.name
        const isMp4 = /\.mp4$/i.test(name) || file.type === 'video/mp4'
        if (!isMp4) {
          setConverting(true)
          setConvText(`${name} → MP4 변환 중…`)
          setConvPct(0)
          const blob = await convertToMp4({
            file,
            onProgress: (e) => setConvPct(Math.max(0, Math.min(100, Math.round((e?.progress || 0) * 100)))),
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
      showToast(err?.message || 'MP4 변환에 실패했습니다.', 'error')
    } finally {
      setConverting(false)
      setConvText('')
      setConvPct(0)
      if (vInputRef.current) vInputRef.current.value = ''
    }
    if (added.length === 0) return
    setClips((prev) => {
      const next = [...prev, ...added]
      if (selVidId == null) setSelVidId(next[0].id)
      return next
    })
    setVStart(null)
    setVEnd(null)
  }

  const removeClip = (id) => {
    setClips((prev) => {
      const t = prev.find((c) => c.id === id)
      if (t) URL.revokeObjectURL(t.url)
      const next = prev.filter((c) => c.id !== id)
      if (selVidId === id) setSelVidId(next[0]?.id ?? null)
      return next
    })
    setVStart(null)
    setVEnd(null)
  }

  const moveClip = (index, dir) => {
    setClips((prev) => {
      const next = [...prev]
      const j = index + dir
      if (j < 0 || j >= next.length) return prev
      ;[next[index], next[j]] = [next[j], next[index]]
      return next
    })
    setVStart(null)
    setVEnd(null)
  }

  const nudge = (ref, deltaSec) => {
    const v = ref.current
    if (!v) return
    v.currentTime = Math.max(0, (v.currentTime || 0) + deltaSec)
  }

  const markVStart = () => {
    if (selVidIndex < 0) return
    const t = voffsets[selVidIndex] + (vVideoRef.current?.currentTime || 0)
    setVStart(t)
    if (vEnd != null && t >= vEnd) setVEnd(null)
  }
  const markVEnd = () => {
    if (selVidIndex < 0) return
    const t = voffsets[selVidIndex] + (vVideoRef.current?.currentTime || 0)
    if (vStart != null && t <= vStart) {
      showToast('종료점은 시작점보다 뒤여야 합니다.', 'error')
      return
    }
    setVEnd(t)
  }

  // ---- 2단계 핸들러 ----
  const handleCapFiles = async (list) => {
    const picked = Array.from(list || [])
    if (picked.length === 0) return
    try {
      const decoded = []
      for (const file of picked) {
        const buf = await file.arrayBuffer()
        const text = new TextDecoder(capEncoding).decode(buf)
        decoded.push({ name: file.name, text })
      }
      setCapFiles((prev) => [...prev, ...decoded])
      setCapStartIdx(null)
      setCapEndIdx(null)
    } catch (err) {
      showToast(err?.message || '파일을 읽지 못했습니다.', 'error')
    } finally {
      if (capInputRef.current) capInputRef.current.value = ''
    }
  }
  const removeCapFile = (index) => {
    setCapFiles((prev) => prev.filter((_, i) => i !== index))
    setCapStartIdx(null)
    setCapEndIdx(null)
  }
  const handleRowClick = (index) => {
    if (capStartIdx == null || (capStartIdx != null && capEndIdx != null)) {
      setCapStartIdx(index)
      setCapEndIdx(null)
      return
    }
    if (index < capStartIdx) {
      setCapStartIdx(index)
      setCapEndIdx(null)
      return
    }
    setCapEndIdx(index)
  }

  // ---- 네비게이션 ----
  const goToSync = async () => {
    if (!capValid) return
    const srt = buildSrt(groups, capStartIdx, capEndIdx, 0, TAIL_MS)
    const parsedCues = parseSrt(srt)
    setBuilding(true)
    setBuildPct(0)
    try {
      const blob = await trimConcat({
        files: clips.map((c) => c.file),
        ranges: vranges,
        onProgress: (e) => setBuildPct(Math.max(0, Math.min(100, Math.round((e?.progress || 0) * 100)))),
      })
      if (editedUrl) URL.revokeObjectURL(editedUrl)
      const url = URL.createObjectURL(blob)
      setEditedBlob(blob)
      setEditedUrl(url)
      setCues(parsedCues)
      setOffsetMs(0)
      setCurrentMs(0)
      setStep(3)
    } catch (err) {
      console.error(err)
      showToast(err?.message || '편집본 영상 생성에 실패했습니다.', 'error')
    } finally {
      setBuilding(false)
      setBuildPct(0)
    }
  }

  const goNext = () => {
    if (step === 1 && vRangeValid) setStep(2)
    else if (step === 2 && capValid) goToSync()
    else if (step === 3) setStep(4)
    else if (step === 4 && pcmBlob) setStep(5)
  }
  const goPrev = () => {
    if (step === 5) setStep(4)
    else if (step === 4) setStep(3)
    else if (step === 3) {
      clearEdited()
      setStep(2)
    } else if (step === 2) setStep(1)
  }

  const nextDisabled =
    converting ||
    building ||
    pcmBusy ||
    (step === 1 && !vRangeValid) ||
    (step === 2 && !capValid) ||
    (step === 4 && !pcmBlob) ||
    step === 5

  // ---- 출력 ----
  const download = (blob, filename) => {
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
  }
  const baseName = clips[0]?.name?.replace(/\.[^.]+$/, '') || 'output'
  const downloadMp4 = () => {
    if (editedBlob) download(editedBlob, `${baseName}_edited.mp4`)
  }
  const downloadSrt = () => {
    const srt = buildSyncedSrt(cues, offsetMs)
    download(new Blob([srt], { type: 'text/plain;charset=utf-8' }), `${baseName}_synced.srt`)
  }
  const downloadPcm = () => {
    if (pcmBlob) download(pcmBlob, `${baseName}.pcm`)
  }
  const downloadAll = () => {
    downloadMp4()
    downloadSrt()
    downloadPcm()
    showToast('MP4 · SRT · PCM 다운로드를 시작했습니다.', 'success')
  }

  const capSelCount =
    capValid ? capEndIdx - capStartIdx + 1 : 0

  return (
    <div className="ie">
      {/* 단계 인디케이터 */}
      <div className="ie-steps">
        {STEPS.map((s) => (
          <div key={s.n} className={`ie-step${step === s.n ? ' active' : ''}${step > s.n ? ' done' : ''}`}>
            <span className="ie-step-num">{s.n}</span>
            <span className="ie-step-label">{s.label}</span>
          </div>
        ))}
      </div>

      {building && (
        <div className="ie-building">
          <span className="dt-help">편집본 영상 생성 중… {buildPct}%</span>
          <div className="ve-progress">
            <div className="ve-progress-bar" style={{ width: `${buildPct}%` }} />
          </div>
        </div>
      )}

      {/* ===== 1단계: 영상 편집 ===== */}
      {step === 1 && (
        <section className="dt-section">
          <div className="dt-section-head">
            <h2>1. 영상 편집 — 시작/종료점 지정</h2>
            <p className="dt-help">
              영상(MP4/AVI)을 순서대로 추가하고, 재생하며 전체 타임라인 기준 시작점·종료점을
              지정하세요. AVI는 자동으로 MP4로 변환됩니다. (여기서는 내보내지 않습니다.)
            </p>
          </div>

          <div className="dt-toolbar">
            <input
              ref={vInputRef}
              type="file"
              accept="video/mp4,video/*"
              multiple
              className="dt-file-input"
              onChange={(e) => handleVideoFiles(e.target.files)}
            />
            <button className="btn btn-primary" disabled={converting} onClick={() => vInputRef.current?.click()}>
              영상 추가
            </button>
            {clips.length > 0 && (
              <span className="dt-help dt-inline-help">클립 {clips.length}개 · 총 {fmtSec(vtotal)}</span>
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
                  className={`ve-clip${c.id === selVidId ? ' active' : ''}`}
                  onClick={() => {
                    setSelVidId(c.id)
                    setVPreview(0)
                  }}
                >
                  <span className="dt-file-order">{i + 1}</span>
                  <span className="ve-clip-name">{c.name}</span>
                  <span className="ve-clip-meta">{fmtSec(c.duration)} · 시작 {fmtSec(voffsets[i])}</span>
                  <span className="ve-clip-actions" onClick={(e) => e.stopPropagation()}>
                    <button className="dt-icon-btn" disabled={i === 0 || converting} onClick={() => moveClip(i, -1)}>↑</button>
                    <button className="dt-icon-btn" disabled={i === clips.length - 1 || converting} onClick={() => moveClip(i, 1)}>↓</button>
                    <button className="dt-icon-btn danger" disabled={converting} onClick={() => removeClip(c.id)}>&times;</button>
                  </span>
                </li>
              ))}
            </ul>
          )}

          {selVid && (
            <>
              <video
                key={selVid.id}
                ref={vVideoRef}
                className="ve-video"
                src={selVid.url}
                controls
                onTimeUpdate={(e) => setVPreview(e.target.currentTime)}
              />
              <div className="ve-mark-bar">
                <span className="ve-now">
                  현재 위치: <strong>{fmtSec(vPreviewGlobal)}</strong>
                </span>
                <div className="ve-mark-actions">
                  <button className="btn btn-secondary btn-sm" onClick={() => nudge(vVideoRef, -0.5)}>◀◀ 500ms</button>
                  <button className="btn btn-secondary btn-sm" onClick={() => nudge(vVideoRef, -0.1)}>◀ 100ms</button>
                  <button className="btn btn-secondary btn-sm" onClick={() => nudge(vVideoRef, 0.1)}>100ms ▶</button>
                  <button className="btn btn-secondary btn-sm" onClick={() => nudge(vVideoRef, 0.5)}>500ms ▶▶</button>
                  <span className="ve-mark-sep" />
                  <button className="btn btn-secondary btn-sm" onClick={markVStart}>시작점 지정</button>
                  <button className="btn btn-secondary btn-sm" onClick={markVEnd}>종료점 지정</button>
                </div>
              </div>
              <div className="ve-range">
                <div className="ve-range-item">
                  <span className="ve-range-label">시작점</span>
                  <span className="ve-range-val">{vStart != null ? fmtSec(vStart) : '미지정'}</span>
                </div>
                <div className="ve-range-item">
                  <span className="ve-range-label">종료점</span>
                  <span className="ve-range-val">{vEnd != null ? fmtSec(vEnd) : '미지정'}</span>
                </div>
                <div className="ve-range-item">
                  <span className="ve-range-label">선택 길이</span>
                  <span className="ve-range-val">{vRangeValid ? fmtSec(vEnd - vStart) : '-'}</span>
                </div>
              </div>
            </>
          )}
        </section>
      )}

      {/* ===== 2단계: 자막 편집 ===== */}
      {step === 2 && (
        <section className="dt-section">
          <div className="dt-section-head">
            <h2>2. 자막 편집 — 시작/끝행 지정</h2>
            <p className="dt-help">
              캡션 로그(.txt/.log)를 추가하고 변환된 목록에서 시작행과 끝행을 클릭해 지정하세요.
              자막 시작시간은 00:00:00으로 고정됩니다. (여기서는 내보내지 않습니다.)
            </p>
          </div>

          <div className="dt-toolbar">
            <label className="dt-field">
              <span>인코딩</span>
              <select value={capEncoding} onChange={(e) => setCapEncoding(e.target.value)}>
                <option value="euc-kr">EUC-KR (CP949)</option>
                <option value="utf-8">UTF-8</option>
              </select>
            </label>
            <input
              ref={capInputRef}
              type="file"
              accept=".txt,.log"
              multiple
              className="dt-file-input"
              onChange={(e) => handleCapFiles(e.target.files)}
            />
            <button className="btn btn-primary" onClick={() => capInputRef.current?.click()}>캡션 로그 추가</button>
            {capFiles.length > 0 && (
              <button className="btn btn-secondary" onClick={() => { setCapFiles([]); setCapStartIdx(null); setCapEndIdx(null) }}>
                전체 초기화
              </button>
            )}
          </div>

          {capFiles.length > 0 && (
            <ul className="dt-file-list">
              {capFiles.map((f, i) => (
                <li key={`${f.name}-${i}`}>
                  <span className="dt-file-order">{i + 1}</span>
                  <span className="dt-file-name">{f.name}</span>
                  <button className="dt-file-remove" onClick={() => removeCapFile(i)} title="제거">&times;</button>
                </li>
              ))}
            </ul>
          )}

          {groups.length > 0 && (
            <>
              <div className="dt-select-bar">
                <span>
                  선택 구간: {capStartIdx != null ? `${capStartIdx + 1}번` : '시작행 미지정'}
                  {' → '}
                  {capEndIdx != null ? `${capEndIdx + 1}번` : '끝행 미지정'}
                  {capSelCount > 0 && ` (${capSelCount}줄)`}
                </span>
                {(capStartIdx != null || capEndIdx != null) && (
                  <button className="btn btn-secondary btn-sm" onClick={() => { setCapStartIdx(null); setCapEndIdx(null) }}>
                    선택 초기화
                  </button>
                )}
              </div>
              <div className="dt-table-wrap">
                <table className="dt-table">
                  <thead>
                    <tr>
                      <th className="dt-col-num">#</th>
                      <th className="dt-col-time">시간</th>
                      <th>자막</th>
                    </tr>
                  </thead>
                  <tbody>
                    {groups.map((g, i) => {
                      const inRange = capStartIdx != null && capEndIdx != null && i >= capStartIdx && i <= capEndIdx
                      const isStart = i === capStartIdx
                      const isEnd = i === capEndIdx
                      return (
                        <tr
                          key={i}
                          className={`dt-row${inRange ? ' in-range' : ''}${isStart ? ' is-start' : ''}${isEnd ? ' is-end' : ''}`}
                          onClick={() => handleRowClick(i)}
                        >
                          <td className="dt-col-num">
                            {i + 1}
                            {isStart && <span className="dt-badge start">시작</span>}
                            {isEnd && <span className="dt-badge end">끝</span>}
                          </td>
                          <td className="dt-col-time">{g.timeLabel}</td>
                          <td className="dt-text">{g.text}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}

      {/* ===== 3단계: 싱크 편집 ===== */}
      {step === 3 && (
        <section className="dt-section">
          <div className="dt-section-head">
            <h2>3. 싱크 편집 — 편집본 영상에 자막 맞추기</h2>
            <p className="dt-help">
              1단계에서 편집한 영상에 2단계 자막을 얹어 재생합니다. ms 단위로 자막을 밀거나(+) 당겨(−)
              싱크를 맞추세요.
            </p>
          </div>

          {editedUrl && (
            <>
              <div className="se-stage">
                <video key={editedUrl} ref={sVideoRef} className="se-video" src={editedUrl} controls />
                {currentCue && <div className="se-caption">{currentCue.text}</div>}
              </div>
              <div className="se-videobar">
                <button className="btn btn-secondary btn-sm" onClick={() => nudge(sVideoRef, -0.5)}>◀◀ 500ms</button>
                <button className="btn btn-secondary btn-sm" onClick={() => nudge(sVideoRef, -0.1)}>◀ 100ms</button>
                <button className="btn btn-secondary btn-sm" onClick={() => nudge(sVideoRef, 0.1)}>100ms ▶</button>
                <button className="btn btn-secondary btn-sm" onClick={() => nudge(sVideoRef, 0.5)}>500ms ▶▶</button>
                <span className="se-now">영상 위치 {fmtSec(currentMs / 1000)}</span>
              </div>

              <div className="se-offset">
                <span className="se-offset-label">현재 오프셋</span>
                <span className="se-offset-val">{fmtOffset(offsetMs)}</span>
                <button className="btn btn-secondary btn-sm" onClick={() => setOffsetMs(0)}>0으로</button>
              </div>
              <div className="se-steps">
                {OFFSET_STEPS.map((d) => (
                  <button key={d} className="btn btn-secondary btn-sm" onClick={() => setOffsetMs((v) => v + d)}>
                    {d > 0 ? `+${d}` : d} ms
                  </button>
                ))}
              </div>
              <label className="dt-field">
                <span>오프셋 직접 입력 (ms)</span>
                <input type="number" step="10" value={offsetMs} onChange={(e) => setOffsetMs(Number(e.target.value) || 0)} />
              </label>
            </>
          )}
        </section>
      )}

      {/* ===== 4단계: PCM 변환 ===== */}
      {step === 4 && (
        <section className="dt-section">
          <div className="dt-section-head">
            <h2>4. PCM 변환 — 편집본 오디오 추출</h2>
            <p className="dt-help">
              편집된 영상의 오디오를 <strong>16kHz · 모노 · 16-bit PCM(헤더 없는 raw 바이트, s16le)</strong>로
              변환합니다. 4단계 진입 시 자동 변환됩니다.
            </p>
          </div>

          {pcmBusy && (
            <div className="ie-building">
              <span className="dt-help">PCM 변환 중… {pcmPct}%</span>
              <div className="ve-progress">
                <div className="ve-progress-bar" style={{ width: `${pcmPct}%` }} />
              </div>
            </div>
          )}

          <div className="ve-range">
            <div className="ve-range-item">
              <span className="ve-range-label">상태</span>
              <span className="ve-range-val">{pcmBusy ? '변환 중' : pcmBlob ? '완료' : '대기'}</span>
            </div>
            <div className="ve-range-item">
              <span className="ve-range-label">PCM 크기</span>
              <span className="ve-range-val">{pcmBlob ? fmtBytes(pcmBlob.size) : '-'}</span>
            </div>
            <div className="ve-range-item">
              <span className="ve-range-label">포맷</span>
              <span className="ve-range-val">16kHz / mono / s16le</span>
            </div>
          </div>

          <div className="dt-toolbar">
            <button
              className="btn btn-secondary"
              disabled={!editedBlob || pcmBusy}
              onClick={() => {
                setPcmBlob(null)
                runPcm()
              }}
            >
              {pcmBlob ? '재변환' : 'PCM 변환'}
            </button>
            <span className="dt-help dt-inline-help">
              변환이 완료되면 다음(출력)으로 진행할 수 있습니다.
            </span>
          </div>
        </section>
      )}

      {/* ===== 5단계: 출력 ===== */}
      {step === 5 && (
        <section className="dt-section">
          <div className="dt-section-head">
            <h2>5. 출력 — MP4 · SRT · PCM 다운로드</h2>
          </div>
          <div className="ve-range">
            <div className="ve-range-item">
              <span className="ve-range-label">편집 영상 길이</span>
              <span className="ve-range-val">{vRangeValid ? fmtSec(vEnd - vStart) : '-'}</span>
            </div>
            <div className="ve-range-item">
              <span className="ve-range-label">자막 수</span>
              <span className="ve-range-val">{cues.length}개</span>
            </div>
            <div className="ve-range-item">
              <span className="ve-range-label">싱크 오프셋</span>
              <span className="ve-range-val">{fmtOffset(offsetMs)}</span>
            </div>
            <div className="ve-range-item">
              <span className="ve-range-label">PCM 크기</span>
              <span className="ve-range-val">{pcmBlob ? fmtBytes(pcmBlob.size) : '-'}</span>
            </div>
          </div>
          <div className="dt-toolbar">
            <button className="btn btn-primary" disabled={!editedBlob} onClick={downloadAll}>모두 다운로드</button>
            <button className="btn btn-secondary" disabled={!editedBlob} onClick={downloadMp4}>MP4만</button>
            <button className="btn btn-secondary" disabled={cues.length === 0} onClick={downloadSrt}>SRT만</button>
            <button className="btn btn-secondary" disabled={!pcmBlob} onClick={downloadPcm}>PCM만</button>
            <span className="dt-help dt-inline-help">
              파일명: {baseName}_edited.mp4 · {baseName}_synced.srt · {baseName}.pcm
            </span>
          </div>
        </section>
      )}

      {/* 네비게이션 */}
      <div className="ie-nav">
        <button className="btn btn-secondary" disabled={step === 1 || converting || building || pcmBusy} onClick={goPrev}>
          이전
        </button>
        {step < 5 && (
          <button className="btn btn-primary" disabled={nextDisabled} onClick={goNext}>
            {step === 2
              ? building
                ? `생성 중… ${buildPct}%`
                : '다음 (편집본 생성)'
              : step === 4 && pcmBusy
                ? `변환 중… ${pcmPct}%`
                : '다음'}
          </button>
        )}
      </div>
    </div>
  )
}

export default IntegratedEditor
