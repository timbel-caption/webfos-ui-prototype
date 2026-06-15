import { useState, useEffect, useRef, useCallback } from 'react'
import {
  fetchChannelRecordings,
  fetchRecordingDownloadUrl,
  fetchCaptureAgentRecordingsLocal,
  deleteRecording,
  deleteCaptureAgentRecordingLocal,
} from '../../services/adminApi'

export default function RecordingsModal({
  channelCode, channelName, onClose,
  agentBaseUrl, agentAccessCode,
}) {
  const [recordings, setRecordings] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [playing, setPlaying] = useState(null)
  const [loadingUrl, setLoadingUrl] = useState(null)
  const [localPending, setLocalPending] = useState([])  // pending/failed entries only
  const [localError, setLocalError] = useState(null)
  const [actionBusy, setActionBusy] = useState(null)  // { id, kind } — download/delete 진행중
  const videoRef = useRef(null)

  const load = useCallback(async () => {
    if (!channelCode) return
    setLoading(true); setError(null); setLocalError(null)

    // 서버 DB 목록 + agent local index 병렬 조회.
    const serverP = fetchChannelRecordings(channelCode, { page: 1, page_size: 100 })
    const localP = agentBaseUrl
      ? fetchCaptureAgentRecordingsLocal(agentBaseUrl, agentAccessCode)
          .catch(e => { setLocalError(e.message || '에이전트 연결 실패'); return null })
      : Promise.resolve(null)

    try {
      const [serverData, localData] = await Promise.all([serverP, localP])
      setRecordings(serverData.recordings || [])
      setTotal(serverData.total || 0)
      if (localData && Array.isArray(localData.recordings)) {
        setLocalPending(localData.recordings.filter(r => r.status && r.status !== 'uploaded'))
      } else {
        setLocalPending([])
      }
    } catch (e) {
      setError(e.message || '녹화 목록 로드 실패')
    } finally {
      setLoading(false)
    }
  }, [channelCode, agentBaseUrl, agentAccessCode])

  useEffect(() => { load() }, [load])

  const handlePlay = async (rec) => {
    if (rec.status !== 'uploaded') return
    setLoadingUrl(rec.recording_id)
    try {
      const r = await fetchRecordingDownloadUrl(rec.recording_id)
      setPlaying({
        recordingId: rec.recording_id,
        url: r.download_url,
        fileName: rec.file_name,
        programName: rec.program_name,
        expiresAt: Date.now() + (r.expires_in || 3600) * 1000,
      })
    } catch (e) {
      setError(e.message || '재생 URL 발급 실패')
    } finally {
      setLoadingUrl(null)
    }
  }

  const handleDownload = async (rec) => {
    if (rec.status !== 'uploaded') return
    setActionBusy({ id: rec.recording_id, kind: 'download' })
    try {
      const r = await fetchRecordingDownloadUrl(rec.recording_id, { asAttachment: true })
      // 새 탭으로 열면 Content-Disposition: attachment 헤더 때문에 브라우저가 다운로드 시작.
      // <a download> 는 cross-origin 일 때 무시되므로 location 방식이 더 신뢰성 있음.
      const a = document.createElement('a')
      a.href = r.download_url
      a.rel = 'noopener'
      a.target = '_blank'
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
    } catch (e) {
      setError(e.message || '다운로드 URL 발급 실패')
    } finally {
      setActionBusy(null)
    }
  }

  const handleDeleteServer = async (rec) => {
    const label = rec.program_name || '(수동 녹화)'
    if (!window.confirm(`녹화 영상을 삭제하시겠습니까?\n\n${label}\n${rec.file_name}\n\n저장된 파일과 DB 기록이 모두 삭제됩니다 (복구 불가).`)) return
    setActionBusy({ id: rec.recording_id, kind: 'delete' })
    try {
      await deleteRecording(rec.recording_id)
      // 현재 재생 중인 게 삭제 대상이면 닫기
      if (playing?.recordingId === rec.recording_id) setPlaying(null)
      await load()
    } catch (e) {
      setError(e.message || '삭제 실패')
    } finally {
      setActionBusy(null)
    }
  }

  const handleDeleteLocal = async (rec) => {
    if (!agentBaseUrl) {
      setError('에이전트 URL 없음 — 로컬 파일 삭제 불가')
      return
    }
    if (!window.confirm(`업로드 안 된 로컬 파일을 삭제하시겠습니까?\n\n${rec.file_name}\n\n복구 불가.`)) return
    setActionBusy({ id: rec.file_name, kind: 'delete-local' })
    try {
      await deleteCaptureAgentRecordingLocal(agentBaseUrl, agentAccessCode, rec.file_name)
      await load()
    } catch (e) {
      setError(e.message || '로컬 파일 삭제 실패')
    } finally {
      setActionBusy(null)
    }
  }

  // presigned URL 만료 임박 시 재발급 + 현재 시점 복원
  useEffect(() => {
    if (!playing) return
    const ms = Math.max(playing.expiresAt - Date.now() - 60_000, 0)
    const t = setTimeout(async () => {
      try {
        const r = await fetchRecordingDownloadUrl(playing.recordingId)
        const cur = videoRef.current?.currentTime || 0
        setPlaying(p => p && p.recordingId === playing.recordingId
          ? { ...p, url: r.download_url, expiresAt: Date.now() + (r.expires_in || 3600) * 1000 }
          : p)
        if (videoRef.current) {
          videoRef.current.currentTime = cur
          videoRef.current.play().catch(() => {})
        }
      } catch { /* 다음 ▶ 재클릭으로 복구 */ }
    }, ms)
    return () => clearTimeout(t)
  }, [playing])

  const formatDuration = (sec) => {
    if (!sec || sec <= 0) return '-'
    const h = Math.floor(sec / 3600)
    const m = Math.floor((sec % 3600) / 60)
    const s = Math.floor(sec % 60)
    return h > 0 ? `${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`
                 : `${m}:${String(s).padStart(2,'0')}`
  }
  const formatSize = (bytes) => {
    if (!bytes) return '-'
    const mb = bytes / (1024 * 1024)
    return mb >= 1024 ? `${(mb/1024).toFixed(2)} GB` : `${mb.toFixed(1)} MB`
  }
  const formatTs = (iso) => iso ? new Date(iso).toLocaleString('ko-KR') : '-'

  return (
    <div className="wrm-rec-modal-overlay" onClick={onClose}>
      <div className="wrm-rec-modal" onClick={e => e.stopPropagation()}>
        <div className="wrm-rec-modal-header">
          <h2>녹화 영상 — {channelName}</h2>
          <div className="wrm-rec-modal-actions">
            <button onClick={load} disabled={loading} title="새로고침">↻</button>
            <button onClick={onClose} aria-label="close">×</button>
          </div>
        </div>

        <div className="wrm-rec-modal-body">
          {/* 왼쪽: 목록 (업로드 대기/실패 + 정상 녹화) */}
          <div className="wrm-rec-modal-list-pane">
            {/* 에이전트 로컬 — 업로드 대기/실패 (재생 불가, 정보용) */}
            {(localPending.length > 0 || localError) && (
              <div className="wrm-rec-local-section">
                <div className="wrm-rec-local-header">
                  업로드 대기 / 실패 — 에이전트 로컬
                  {localPending.length > 0 && <span className="wrm-rec-local-count">{localPending.length}</span>}
                </div>
                {localError ? (
                  <div className="wrm-rec-local-error">에이전트 조회 실패: {localError}</div>
                ) : (
                  <table className="wrm-rec-table wrm-rec-local-table">
                    <thead>
                      <tr>
                        <th>파일</th>
                        <th>상태</th>
                        <th>에러</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {localPending.map(r => (
                        <tr key={r.file_name}>
                          <td><code>{r.file_name}</code></td>
                          <td><span className={`wrm-rec-status ${r.status}`}>{r.status}</span></td>
                          <td className="wrm-rec-local-err">{r.last_error || '-'}</td>
                          <td>
                            <button
                              className="wrm-rec-icon-btn wrm-rec-delete-btn"
                              onClick={() => handleDeleteLocal(r)}
                              disabled={actionBusy?.id === r.file_name}
                              title="로컬 파일 삭제"
                            >
                              {actionBusy?.id === r.file_name && actionBusy?.kind === 'delete-local' ? '...' : '🗑'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            <div className="wrm-rec-modal-list">
              {loading && <div className="wrm-rec-empty">로딩 중...</div>}
              {error && <div className="wrm-rec-error">{error}</div>}
              {!loading && !error && recordings.length === 0 && (
                <div className="wrm-rec-empty">녹화된 영상이 없습니다</div>
              )}
              {!loading && !error && recordings.length > 0 && (
                <table className="wrm-rec-table">
                  <thead>
                    <tr>
                      <th></th>
                      <th>구분</th>
                      <th>녹화 시각</th>
                      <th>길이</th>
                      <th>용량</th>
                      <th>상태</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {recordings.map(r => {
                      const busy = actionBusy?.id === r.recording_id
                      return (
                      <tr
                        key={r.recording_id}
                        className={playing?.recordingId === r.recording_id ? 'playing' : ''}
                      >
                        <td>
                          <button
                            className="wrm-rec-play-btn"
                            onClick={() => handlePlay(r)}
                            disabled={r.status !== 'uploaded' || loadingUrl === r.recording_id || busy}
                            title={r.status === 'uploaded' ? '재생' : `재생 불가 (${r.status})`}
                          >
                            {loadingUrl === r.recording_id ? '...' : '▶'}
                          </button>
                        </td>
                        <td>{r.program_name ? r.program_name : <em>수동 녹화</em>}</td>
                        <td>{formatTs(r.recorded_started_at || r.created_at)}</td>
                        <td>{formatDuration(r.duration_sec)}</td>
                        <td>{formatSize(r.file_size)}</td>
                        <td><span className={`wrm-rec-status ${r.status}`}>{r.status}</span></td>
                        <td className="wrm-rec-row-actions">
                          <button
                            className="wrm-rec-icon-btn wrm-rec-download-btn"
                            onClick={() => handleDownload(r)}
                            disabled={r.status !== 'uploaded' || busy}
                            title={r.status === 'uploaded' ? '다운로드' : `다운로드 불가 (${r.status})`}
                          >
                            {busy && actionBusy?.kind === 'download' ? '...' : '⬇'}
                          </button>
                          <button
                            className="wrm-rec-icon-btn wrm-rec-delete-btn"
                            onClick={() => handleDeleteServer(r)}
                            disabled={busy}
                            title="삭제 (S3 + DB)"
                          >
                            {busy && actionBusy?.kind === 'delete' ? '...' : '🗑'}
                          </button>
                        </td>
                      </tr>
                      )
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {/* 오른쪽: 플레이어 */}
          <div className="wrm-rec-modal-player-pane">
            <div className="wrm-rec-modal-player">
              {playing ? (
                <>
                  <video
                    ref={videoRef}
                    key={playing.recordingId}
                    src={playing.url}
                    controls
                    autoPlay
                    onError={(e) => {
                      const code = e.currentTarget.error?.code
                      const msg = e.currentTarget.error?.message || ''
                      setError(`재생 실패 (code=${code} ${msg}) — URL: ${playing.url}`)
                      console.error('[RecordingsModal] video error', e.currentTarget.error, 'src=', playing.url)
                    }}
                    style={{ width: '100%', height: '100%', background: '#000' }}
                  />
                  <div className="wrm-rec-now-playing">
                    <strong>{playing.programName || '(수동 녹화)'}</strong> · {playing.fileName}
                  </div>
                </>
              ) : (
                <div className="wrm-rec-player-empty">목록에서 ▶ 를 눌러 재생하세요</div>
              )}
            </div>
          </div>
        </div>

        <div className="wrm-rec-modal-footer">총 {total}개</div>
      </div>
    </div>
  )
}
