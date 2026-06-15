import { useEffect, useRef, useCallback, useState } from 'react'
import { createPortal } from 'react-dom'
import { listPublicSchedules } from '../../../api/scheduleApi'
import { fetchScheduleLogs } from '../../../api/captionLogApi'
import './styles.css'

// YYYY-MM-DD 형식의 날짜 문자열 반환
function fmtDate(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${dd}`
}

function getDefaultDateRange() {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const from = new Date(today)
  from.setDate(today.getDate() - 29)
  return { dateFrom: fmtDate(from), dateTo: fmtDate(today) }
}

const PAGE_SIZE = 20

function WorkHistoryModal({ open, channelId, onApply, onClose }) {
  const [closing, setClosing] = useState(false)

  // 필터 상태
  const { dateFrom: defaultFrom, dateTo: defaultTo } = getDefaultDateRange()
  const [dateFrom, setDateFrom] = useState(defaultFrom)
  const [dateTo, setDateTo] = useState(defaultTo)
  const [programInput, setProgramInput] = useState('')
  const [programName, setProgramName] = useState('')
  const debounceRef = useRef(null)

  // 스케쥴 목록
  const [schedules, setSchedules] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loadingList, setLoadingList] = useState(false)
  const [listError, setListError] = useState(null)

  // 선택된 스케쥴 + caption
  const [selected, setSelected] = useState(null)
  const [captions, setCaptions] = useState([])
  const [captionTotal, setCaptionTotal] = useState(0)
  const [loadingCaptions, setLoadingCaptions] = useState(false)
  const [captionError, setCaptionError] = useState(null)

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  // --- 닫기 애니메이션 ---
  const handleClose = useCallback(() => {
    setClosing(true)
    setTimeout(() => {
      setClosing(false)
      onClose?.()
    }, 120)
  }, [onClose])

  // ESC 키
  useEffect(() => {
    if (!open) return
    const onKey = (e) => { if (e.key === 'Escape') handleClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, handleClose])

  // open 될 때 상태 초기화
  useEffect(() => {
    if (open) {
      const { dateFrom: df, dateTo: dt } = getDefaultDateRange()
      setDateFrom(df)
      setDateTo(dt)
      setProgramInput('')
      setProgramName('')
      setPage(1)
      setSelected(null)
      setCaptions([])
      setCaptionTotal(0)
      setListError(null)
      setCaptionError(null)
    }
  }, [open])

  // 스케쥴 목록 조회
  useEffect(() => {
    if (!open) return
    setLoadingList(true)
    setListError(null)
    listPublicSchedules({ channelId, programName: programName || undefined, dateFrom, dateTo, page, pageSize: PAGE_SIZE })
      .then(data => {
        setSchedules(data.schedules || [])
        setTotal(data.total || 0)
      })
      .catch(err => setListError(err.message || '조회 실패'))
      .finally(() => setLoadingList(false))
  }, [open, channelId, programName, dateFrom, dateTo, page])

  // 프로그램명 디바운스 (300ms)
  const handleProgramInputChange = useCallback((e) => {
    const value = e.target.value
    setProgramInput(value)
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      setProgramName(value)
      setPage(1)
    }, 300)
  }, [])

  const handleDateFromChange = useCallback((e) => {
    setDateFrom(e.target.value)
    setPage(1)
  }, [])

  const handleDateToChange = useCallback((e) => {
    setDateTo(e.target.value)
    setPage(1)
  }, [])

  // 행 선택 → caption 조회
  const handleSelectSchedule = useCallback(async (schedule) => {
    setSelected(schedule)
    setCaptions([])
    setCaptionTotal(0)
    setCaptionError(null)
    setLoadingCaptions(true)
    try {
      const data = await fetchScheduleLogs(schedule.id, 1, 500)
      setCaptions(data.logs || [])
      setCaptionTotal(data.total || 0)
    } catch (err) {
      setCaptionError(err.message || '자막 조회 실패')
    } finally {
      setLoadingCaptions(false)
    }
  }, [])

  // 확인 버튼
  const canConfirm = selected && captions.length > 0
  const handleConfirm = useCallback(() => {
    if (!canConfirm) return
    const joinedText = captions.map(c => (c.text || '').replace(/\n+$/, '')).join('\n') + '\n'
    onApply?.(joinedText)
  }, [canConfirm, captions, onApply])

  // 렌더링 조건
  if (!open && !closing) return null
  const portalRoot = document.getElementById('portal-root')
  if (!portalRoot) return null

  return createPortal(
    <div
      className={`uv-modal-overlay wh-overlay${closing ? ' closing' : ''}`}
      onClick={(e) => { if (e.target === e.currentTarget) handleClose() }}
    >
      <div className="uv-modal-container wh-modal-container">
        {/* 헤더 */}
        <div className="uv-modal-header wh-header">
          <h3 className="uv-modal-title">이전 작업 조회</h3>
          <button className="wh-close-btn" onClick={handleClose} aria-label="닫기">×</button>
        </div>

        {/* 필터바 */}
        <div className="wh-filter-row">
          <div className="wh-filter-group">
            <label className="wh-filter-label">프로그램명</label>
            <input
              type="text"
              className="wh-filter-input"
              placeholder="검색..."
              value={programInput}
              onChange={handleProgramInputChange}
            />
          </div>
          <div className="wh-filter-group">
            <label className="wh-filter-label">방송일</label>
            <div className="wh-date-range">
              <input
                type="date"
                className="wh-filter-input wh-date-input"
                value={dateFrom}
                onChange={handleDateFromChange}
              />
              <span className="wh-date-sep">~</span>
              <input
                type="date"
                className="wh-filter-input wh-date-input"
                value={dateTo}
                onChange={handleDateToChange}
              />
            </div>
          </div>
        </div>

        {/* 바디: 좌측 리스트 + 우측 caption preview */}
        <div className="uv-modal-body wh-body">
          {/* 좌측 스케쥴 목록 */}
          <div className="wh-left">
            {listError && <div className="wh-error">{listError}</div>}
            {loadingList && <div className="wh-loading">조회 중...</div>}
            {!loadingList && !listError && schedules.length === 0 && (
              <div className="wh-empty">조회 결과가 없습니다.</div>
            )}
            {!loadingList && schedules.map(s => (
              <div
                key={s.id}
                className={`wh-schedule-row${selected?.id === s.id ? ' selected' : ''}`}
                onClick={() => handleSelectSchedule(s)}
              >
                <div className="wh-schedule-name">{s.program_name || '-'}</div>
                <div className="wh-schedule-meta">
                  <span>{s.broadcast_date || '-'}</span>
                  <span className="wh-meta-sep">·</span>
                  <span>{s.start_time || '-'}–{s.end_time || '-'}</span>
                </div>
              </div>
            ))}

            {/* 페이지네이션 */}
            <div className="wh-pagination">
              <button
                className="wh-page-btn"
                disabled={page <= 1 || loadingList}
                onClick={() => setPage(p => p - 1)}
              >
                이전
              </button>
              <span className="wh-page-info">{page} / {totalPages}</span>
              <button
                className="wh-page-btn"
                disabled={page >= totalPages || loadingList}
                onClick={() => setPage(p => p + 1)}
              >
                다음
              </button>
            </div>
          </div>

          {/* 우측 caption preview */}
          <div className="wh-right">
            {!selected && (
              <div className="wh-caption-placeholder">스케쥴을 선택하면 자막을 미리볼 수 있습니다.</div>
            )}
            {selected && loadingCaptions && <div className="wh-loading">자막 불러오는 중...</div>}
            {selected && captionError && <div className="wh-error">{captionError}</div>}
            {selected && !loadingCaptions && !captionError && captions.length === 0 && (
              <div className="wh-empty">자막 기록이 없습니다.</div>
            )}
            {selected && !loadingCaptions && !captionError && captions.length > 0 && (
              <div className="wh-caption-list">
                {captions.map((c, i) => (
                  <div key={i} className="wh-caption-line">{c.text}</div>
                ))}
              </div>
            )}
            {captionTotal > 500 && (
              <div className="wh-caption-warning">500건 이상은 잘릴 수 있습니다.</div>
            )}
          </div>
        </div>

        {/* 푸터 */}
        <div className="uv-modal-footer">
          <button className="uv-modal-btn uv-modal-btn-cancel" onClick={handleClose}>
            취소
          </button>
          <button
            className="uv-modal-btn uv-modal-btn-confirm"
            disabled={!canConfirm}
            onClick={handleConfirm}
          >
            확인
          </button>
        </div>
      </div>
    </div>,
    portalRoot,
  )
}

export default WorkHistoryModal
