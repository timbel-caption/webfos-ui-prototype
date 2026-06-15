import { useMemo, useRef, useState } from 'react'
import { useToast } from '../../contexts/ToastContext'
import { parseCaptionFiles } from './parseCaptionLog'
import { buildSrt, parseSrtTime } from './buildSrt'
import VideoEditor from './VideoEditor'
import SyncEditor from './SyncEditor'
import IntegratedEditor from './IntegratedEditor'
import './styles.css'

const TAIL_MS = 3000 // 마지막 자막 고정 길이(3초)

function DeveloperTestPage() {
  const { showToast } = useToast()
  const fileInputRef = useRef(null)

  const [activeTab, setActiveTab] = useState('integrated') // 'integrated' | 'video' | 'subtitle' | 'sync'
  const [encoding, setEncoding] = useState('euc-kr')
  const [files, setFiles] = useState([]) // [{ name, text }] 입력 순서 유지
  const [startIdx, setStartIdx] = useState(null)
  const [endIdx, setEndIdx] = useState(null)
  const [startTimeStr, setStartTimeStr] = useState('00:00:00,000')

  // 파일들을 입력 순서대로 파싱해 이어붙인 자막 그룹
  const groups = useMemo(() => parseCaptionFiles(files), [files])

  const startMs = parseSrtTime(startTimeStr)
  const rangeValid =
    groups.length > 0 &&
    startIdx != null &&
    endIdx != null &&
    startIdx <= endIdx &&
    startMs != null

  const srtText = useMemo(() => {
    if (!rangeValid) return ''
    return buildSrt(groups, startIdx, endIdx, startMs, TAIL_MS)
  }, [groups, startIdx, endIdx, startMs, rangeValid])

  const resetSelection = () => {
    setStartIdx(null)
    setEndIdx(null)
  }

  const handleFiles = async (fileList) => {
    const picked = Array.from(fileList || [])
    if (picked.length === 0) return
    try {
      const decoded = []
      for (const file of picked) {
        const buf = await file.arrayBuffer()
        const text = new TextDecoder(encoding).decode(buf)
        decoded.push({ name: file.name, text })
      }
      // 입력 순서대로 append (여러 번 나눠 추가 가능)
      setFiles((prev) => [...prev, ...decoded])
      resetSelection()
      showToast(`${decoded.length}개 파일을 불러왔습니다.`, 'success')
    } catch (err) {
      showToast(err?.message || '파일을 읽지 못했습니다.', 'error')
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const removeFile = (index) => {
    setFiles((prev) => prev.filter((_, i) => i !== index))
    resetSelection()
  }

  const clearFiles = () => {
    setFiles([])
    resetSelection()
  }

  // 행 클릭: start 미설정→start, start만→end(>=start 보정), 둘 다→start 재설정
  const handleRowClick = (index) => {
    if (startIdx == null || (startIdx != null && endIdx != null)) {
      setStartIdx(index)
      setEndIdx(null)
      return
    }
    if (index < startIdx) {
      setStartIdx(index)
      setEndIdx(null)
      return
    }
    setEndIdx(index)
  }

  const fileCounts = useMemo(() => {
    // 파일별 자막(그룹) 개수
    return files.map((f) => parseCaptionFiles([f]).length)
  }, [files])

  const handleDownload = () => {
    if (!srtText) {
      showToast('먼저 시작행/마지막행과 시작 시간을 지정하세요.', 'error')
      return
    }
    const baseName = files[0]?.name?.replace(/\.[^.]+$/, '') || 'subtitle'
    const blob = new Blob([srtText], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${baseName}.srt`
    a.click()
    URL.revokeObjectURL(url)
  }

  const selectedCount = rangeValid ? endIdx - startIdx + 1 : 0

  return (
    <div className="developer-test-page">
      <header className="developer-test-header">
        <div className="developer-test-title">
          <span className="developer-test-breadcrumb">설정</span>
          <h1>개발자 테스트</h1>
        </div>
      </header>

      <div className="dt-tabs">
        <button
          className={`dt-tab${activeTab === 'integrated' ? ' active' : ''}`}
          onClick={() => setActiveTab('integrated')}
        >
          통합
        </button>
        <button
          className={`dt-tab${activeTab === 'video' ? ' active' : ''}`}
          onClick={() => setActiveTab('video')}
        >
          영상 편집
        </button>
        <button
          className={`dt-tab${activeTab === 'subtitle' ? ' active' : ''}`}
          onClick={() => setActiveTab('subtitle')}
        >
          자막 편집
        </button>
        <button
          className={`dt-tab${activeTab === 'sync' ? ' active' : ''}`}
          onClick={() => setActiveTab('sync')}
        >
          싱크 편집
        </button>
      </div>

      {activeTab === 'integrated' && <IntegratedEditor />}

      {activeTab === 'video' && <VideoEditor />}

      {activeTab === 'sync' && <SyncEditor />}

      {activeTab === 'subtitle' && (
        <>
      {/* 1. 파일 열기 */}
      <section className="dt-section">
        <div className="dt-section-head">
          <h2>캡션 로그 → SRT 변환</h2>
          <p className="dt-help">
            캡션 송출 로그(.txt/.log)를 열어 자막을 추출하고 SRT로 내보냅니다. 여러 파일을
            연속으로 추가하면 입력 순서(=시간순)대로 이어집니다.
          </p>
        </div>

        <div className="dt-toolbar">
          <label className="dt-field">
            <span>인코딩</span>
            <select value={encoding} onChange={(e) => setEncoding(e.target.value)}>
              <option value="euc-kr">EUC-KR (CP949)</option>
              <option value="utf-8">UTF-8</option>
            </select>
          </label>

          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.log"
            multiple
            className="dt-file-input"
            onChange={(e) => handleFiles(e.target.files)}
          />
          <button className="btn btn-primary" onClick={() => fileInputRef.current?.click()}>
            파일 추가
          </button>
          {files.length > 0 && (
            <button className="btn btn-secondary" onClick={clearFiles}>
              전체 초기화
            </button>
          )}
        </div>

        {files.length > 0 && (
          <ul className="dt-file-list">
            {files.map((f, i) => (
              <li key={`${f.name}-${i}`}>
                <span className="dt-file-order">{i + 1}</span>
                <span className="dt-file-name">{f.name}</span>
                <span className="dt-file-count">{fileCounts[i]}줄</span>
                <button className="dt-file-remove" onClick={() => removeFile(i)} title="제거">
                  &times;
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 2. 변환 목록 + 행 선택 */}
      {groups.length > 0 && (
        <section className="dt-section">
          <div className="dt-section-head">
            <h2>변환 결과 ({groups.length}줄)</h2>
            <p className="dt-help">
              행을 클릭해 시작행과 마지막행을 지정하세요. (클릭 1회: 시작행, 2회: 마지막행, 다시
              클릭: 시작행 재지정)
            </p>
          </div>

          <div className="dt-select-bar">
            <span>
              선택 구간:{' '}
              {startIdx != null ? `${startIdx + 1}번` : '시작행 미지정'}
              {' → '}
              {endIdx != null ? `${endIdx + 1}번` : '마지막행 미지정'}
              {selectedCount > 0 && ` (${selectedCount}줄)`}
            </span>
            {(startIdx != null || endIdx != null) && (
              <button className="btn btn-secondary btn-sm" onClick={resetSelection}>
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
                  const inRange =
                    startIdx != null && endIdx != null && i >= startIdx && i <= endIdx
                  const isStart = i === startIdx
                  const isEnd = i === endIdx
                  return (
                    <tr
                      key={i}
                      className={`dt-row${inRange ? ' in-range' : ''}${
                        isStart ? ' is-start' : ''
                      }${isEnd ? ' is-end' : ''}`}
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
        </section>
      )}

      {/* 3. SRT 설정 + 미리보기 */}
      {groups.length > 0 && (
        <section className="dt-section">
          <div className="dt-section-head">
            <h2>SRT 출력</h2>
          </div>

          <div className="dt-toolbar">
            <label className="dt-field">
              <span>시작행 시작 시간</span>
              <input
                type="text"
                value={startTimeStr}
                placeholder="00:00:00,000"
                className={startMs == null ? 'invalid' : ''}
                onChange={(e) => setStartTimeStr(e.target.value)}
              />
            </label>
            <span className="dt-help dt-inline-help">
              형식 HH:MM:SS,mmm · 마지막 자막 길이는 3초 고정
            </span>
            <button className="btn btn-primary" disabled={!srtText} onClick={handleDownload}>
              SRT 다운로드
            </button>
          </div>

          <div className="dt-preview-head">SRT 미리보기</div>
          <pre className="dt-preview">
            {srtText ||
              '시작행/마지막행을 지정하고 시작 시간을 올바르게 입력하면 미리보기가 표시됩니다.'}
          </pre>
        </section>
      )}
        </>
      )}
    </div>
  )
}

export default DeveloperTestPage
