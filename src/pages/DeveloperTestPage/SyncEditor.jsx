import { useEffect, useMemo, useRef, useState } from 'react'
import { useToast } from '../../contexts/ToastContext'
import { parseSrt, buildSyncedSrt } from './buildSrt'
import { convertToMp4 } from './ffmpegClient'
import './styles.css'

function fmt(ms) {
  if (ms == null || Number.isNaN(ms)) return '--:--'
  const sign = ms < 0 ? '-' : ''
  let t = Math.abs(Math.round(ms))
  const h = Math.floor(t / 3600000)
  t -= h * 3600000
  const m = Math.floor(t / 60000)
  t -= m * 60000
  const s = Math.floor(t / 1000)
  const msec = t - s * 1000
  const mm = String(m).padStart(2, '0')
  const ss = String(s).padStart(2, '0')
  const mss = String(msec).padStart(3, '0')
  return `${sign}${h > 0 ? h + ':' : ''}${mm}:${ss}.${mss}`
}

function fmtOffset(ms) {
  const sign = ms > 0 ? '+' : ms < 0 ? '-' : ''
  return `${sign}${Math.abs(ms)} ms`
}

const STEPS = [-1000, -100, -10, 10, 100, 1000]

function SyncEditor() {
  const { showToast } = useToast()
  const videoRef = useRef(null)
  const videoInputRef = useRef(null)
  const srtInputRef = useRef(null)
  const lastTickRef = useRef(0)

  const [videoUrl, setVideoUrl] = useState(null)
  const [videoName, setVideoName] = useState('')
  const [cues, setCues] = useState([])
  const [srtName, setSrtName] = useState('')
  const [offsetMs, setOffsetMs] = useState(0)
  const [currentMs, setCurrentMs] = useState(0)
  const [converting, setConverting] = useState(false)
  const [convText, setConvText] = useState('')
  const [convPct, setConvPct] = useState(0)

  // objectURL 정리
  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl)
    }
  }, [videoUrl])

  // 재생 위치 추적(과도한 렌더 방지: 약 30ms 간격으로만 갱신)
  useEffect(() => {
    if (!videoUrl) return
    let raf
    const loop = () => {
      const v = videoRef.current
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
  }, [videoUrl])

  const handleVideo = async (file) => {
    if (!file) return
    try {
      let useFile = file
      const isMp4 = /\.mp4$/i.test(file.name) || file.type === 'video/mp4'
      if (!isMp4) {
        // AVI 등 비-MP4 → mp4 변환(리먹스 우선 → 실패 시 재인코딩)
        setConverting(true)
        setConvText(`${file.name} → MP4 변환 중…`)
        setConvPct(0)
        const blob = await convertToMp4({
          file,
          onProgress: (e) => {
            const p = Math.round((e?.progress || 0) * 100)
            setConvPct(Math.max(0, Math.min(100, p)))
          },
        })
        useFile = new File([blob], file.name.replace(/\.[^.]+$/, '') + '.mp4', {
          type: 'video/mp4',
        })
      }
      if (videoUrl) URL.revokeObjectURL(videoUrl)
      setVideoUrl(URL.createObjectURL(useFile))
      setVideoName(useFile.name)
    } catch (err) {
      console.error(err)
      showToast(err?.message || '영상 변환에 실패했습니다.', 'error')
    } finally {
      setConverting(false)
      setConvText('')
      setConvPct(0)
      if (videoInputRef.current) videoInputRef.current.value = ''
    }
  }

  const handleSrt = async (file) => {
    if (!file) return
    try {
      const text = await file.text()
      const parsed = parseSrt(text)
      if (parsed.length === 0) {
        showToast('SRT에서 자막을 찾지 못했습니다.', 'error')
        return
      }
      setCues(parsed)
      setSrtName(file.name)
      setOffsetMs(0)
      showToast(`${parsed.length}개 자막을 불러왔습니다.`, 'success')
    } catch (err) {
      showToast(err?.message || 'SRT를 읽지 못했습니다.', 'error')
    }
  }

  // 오프셋 적용된 현재 자막
  const currentCue = useMemo(() => {
    const t = currentMs - offsetMs // 비교는 원본 cue 기준으로 역보정
    for (const c of cues) {
      if (t >= c.startMs && t <= c.endMs) return c
    }
    return null
  }, [cues, currentMs, offsetMs])

  const nudgeOffset = (delta) => setOffsetMs((v) => v + delta)
  const nudgeVideo = (deltaSec) => {
    const v = videoRef.current
    if (!v) return
    v.currentTime = Math.max(0, (v.currentTime || 0) + deltaSec)
  }

  const handleExport = () => {
    if (cues.length === 0) {
      showToast('먼저 SRT를 불러오세요.', 'error')
      return
    }
    const srt = buildSyncedSrt(cues, offsetMs)
    const base = srtName.replace(/\.[^.]+$/, '') || 'subtitle'
    const blob = new Blob([srt], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${base}_synced.srt`
    a.click()
    URL.revokeObjectURL(url)
    showToast('SRT 내보내기 완료', 'success')
  }

  return (
    <div className="se">
      <section className="dt-section">
        <div className="dt-section-head">
          <h2>싱크 편집 (영상 + SRT)</h2>
          <p className="dt-help">
            영상(MP4/AVI)과 SRT를 불러와 영상 위에 자막을 보면서 전체 싱크를 ms 단위로 밀거나 당겨
            맞춘 뒤 SRT로 내보냅니다. AVI는 불러올 때 자동으로 MP4로 변환됩니다. (+) 값은 자막을
            늦게(뒤로), (−) 값은 빠르게(앞으로) 이동시킵니다.
          </p>
        </div>

        <div className="dt-toolbar">
          <input
            ref={videoInputRef}
            type="file"
            accept="video/mp4,video/*"
            className="dt-file-input"
            onChange={(e) => handleVideo(e.target.files?.[0])}
          />
          <button
            className="btn btn-primary"
            disabled={converting}
            onClick={() => videoInputRef.current?.click()}
          >
            영상 불러오기 (MP4/AVI)
          </button>
          <input
            ref={srtInputRef}
            type="file"
            accept=".srt,.vtt,text/plain"
            className="dt-file-input"
            onChange={(e) => handleSrt(e.target.files?.[0])}
          />
          <button
            className="btn btn-secondary"
            disabled={converting}
            onClick={() => srtInputRef.current?.click()}
          >
            자막(SRT) 불러오기
          </button>
          {(videoName || srtName) && (
            <span className="dt-help dt-inline-help">
              {videoName || '영상 없음'} · {srtName ? `${srtName} (${cues.length})` : '자막 없음'}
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
      </section>

      {videoUrl && (
        <section className="dt-section">
          <div className="se-stage">
            <video
              key={videoUrl}
              ref={videoRef}
              className="se-video"
              src={videoUrl}
              controls
            />
            {currentCue && (
              <div className="se-caption">{currentCue.text}</div>
            )}
          </div>

          <div className="se-videobar">
            <button className="btn btn-secondary btn-sm" onClick={() => nudgeVideo(-0.5)}>
              ◀◀ 500ms
            </button>
            <button className="btn btn-secondary btn-sm" onClick={() => nudgeVideo(-0.1)}>
              ◀ 100ms
            </button>
            <button className="btn btn-secondary btn-sm" onClick={() => nudgeVideo(0.1)}>
              100ms ▶
            </button>
            <button className="btn btn-secondary btn-sm" onClick={() => nudgeVideo(0.5)}>
              500ms ▶▶
            </button>
            <span className="se-now">영상 위치 {fmt(currentMs)}</span>
          </div>
        </section>
      )}

      {cues.length > 0 && (
        <section className="dt-section">
          <div className="dt-section-head">
            <h2>싱크 조정</h2>
          </div>

          <div className="se-offset">
            <span className="se-offset-label">현재 오프셋</span>
            <span className="se-offset-val">{fmtOffset(offsetMs)}</span>
            <button className="btn btn-secondary btn-sm" onClick={() => setOffsetMs(0)}>
              0으로
            </button>
          </div>

          <div className="se-steps">
            {STEPS.map((d) => (
              <button
                key={d}
                className="btn btn-secondary btn-sm"
                onClick={() => nudgeOffset(d)}
              >
                {d > 0 ? `+${d}` : d} ms
              </button>
            ))}
          </div>

          <div className="dt-toolbar">
            <label className="dt-field">
              <span>오프셋 직접 입력 (ms)</span>
              <input
                type="number"
                step="10"
                value={offsetMs}
                onChange={(e) => setOffsetMs(Number(e.target.value) || 0)}
              />
            </label>
            <button className="btn btn-primary" onClick={handleExport}>
              SRT 내보내기
            </button>
            <span className="dt-help dt-inline-help">
              미리보기 자막은 오프셋이 실시간 반영됩니다. 내보내면 모든 자막 시각에 오프셋이
              적용됩니다(음수 시각은 0으로 보정).
            </span>
          </div>
        </section>
      )}
    </div>
  )
}

export default SyncEditor
