import { useState, useEffect, useMemo, useCallback } from 'react'
import { useAuth } from '../../contexts/AuthContext'
import { useToast } from '../../contexts/ToastContext'
import DataTable from '../../components/DataTable'
import ConfirmModal from '../../components/ConfirmModal'
import {
  fetchSettlements,
  fetchSettlementDetail,
  confirmSettlement,
  revertSettlement,
  markSettlementPaid,
  unmarkSettlementPaid,
} from '../../api/settlementApi'
import './styles.css'

// ---------- 헬퍼 ----------

// YYYY-MM-DD (로컬 TZ 기준)
function toDateInput(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

// 이번 달 1일 / 말일을 YYYY-MM-DD 로 계산
function getCurrentMonthRange() {
  const now = new Date()
  const from = new Date(now.getFullYear(), now.getMonth(), 1)
  const to = new Date(now.getFullYear(), now.getMonth() + 1, 0)
  return { from: toDateInput(from), to: toDateInput(to) }
}

// 분 → "Hh Mm" (예: 75 → "1h 15m", 30 → "30m", 0 → "0m")
function formatMinutesShort(minutes) {
  const n = Number(minutes || 0)
  if (!Number.isFinite(n) || n <= 0) return '0m'
  const h = Math.floor(n / 60)
  const m = n % 60
  if (h > 0 && m > 0) return `${h}h ${m}m`
  if (h > 0) return `${h}h`
  return `${m}m`
}

function formatAmount(value) {
  const n = Number(value || 0)
  return `${n.toLocaleString('ko-KR')}원`
}

function formatDateTime(value) {
  if (!value) return '-'
  return new Date(value).toLocaleString('ko-KR', {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit',
  })
}

const STATUS_LABELS = { draft: '미확정', confirmed: '확정', paid: '지급완료' }

const STATUS_FILTERS = [
  { key: 'all', label: '전체' },
  { key: 'draft', label: '미확정' },
  { key: 'confirmed', label: '확정' },
  { key: 'paid', label: '지급완료' },
]

// ---------- 페이지 ----------

function SettlementManagementPage() {
  const { logout } = useAuth()
  const { showToast } = useToast()

  const defaultRange = useMemo(() => getCurrentMonthRange(), [])
  const [periodFrom, setPeriodFrom] = useState(defaultRange.from)
  const [periodTo, setPeriodTo] = useState(defaultRange.to)
  const [statusFilter, setStatusFilter] = useState('all')

  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  // 상세 모달
  const [detailOpen, setDetailOpen] = useState(false)
  const [detail, setDetail] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState(null)

  // 확인 모달 (액션)
  const [confirmState, setConfirmState] = useState(null)
  // shape: { title, message, confirmLabel, confirmVariant, onConfirm }

  const handleAuthError = useCallback((err) => {
    if (err && err.message === 'UNAUTHORIZED') {
      logout()
      return true
    }
    return false
  }, [logout])

  const loadList = useCallback(async () => {
    if (!periodFrom || !periodTo) return
    setLoading(true)
    setError(null)
    try {
      const params = { period_from: periodFrom, period_to: periodTo }
      if (statusFilter && statusFilter !== 'all') params.status = statusFilter
      const list = await fetchSettlements(params)
      setItems(list)
    } catch (err) {
      if (!handleAuthError(err)) {
        setError(err.message || '정산 목록 조회 실패')
        setItems([])
      }
    } finally {
      setLoading(false)
    }
  }, [periodFrom, periodTo, statusFilter, handleAuthError])

  useEffect(() => {
    loadList()
  }, [loadList])

  // 행 클릭 → 상세 조회 + 모달 오픈
  const openDetail = useCallback(async (row) => {
    setDetail(null)
    setDetailError(null)
    setDetailOpen(true)
    setDetailLoading(true)
    try {
      const params = row.id
        ? { settlement_id: row.id }
        : { worker_id: row.worker_id, period_from: row.period_from, period_to: row.period_to }
      const data = await fetchSettlementDetail(params)
      setDetail(data)
    } catch (err) {
      if (!handleAuthError(err)) {
        setDetailError(err.message || '정산 상세 조회 실패')
      }
    } finally {
      setDetailLoading(false)
    }
  }, [handleAuthError])

  const closeDetail = useCallback(() => {
    setDetailOpen(false)
    setDetail(null)
    setDetailError(null)
  }, [])

  // ---- 액션: 확정 ----
  const handleConfirmClick = useCallback((row) => {
    setConfirmState({
      title: '정산 확정',
      message: `"${row.worker_name || row.worker_login_id || '작업자'}" 의 ${row.period_from} ~ ${row.period_to} 정산을 확정하시겠습니까?\n확정 후에는 송출 이력 변경이 정산에 반영되지 않습니다.`,
      confirmLabel: '확정',
      confirmVariant: 'primary',
      onConfirm: async () => {
        try {
          await confirmSettlement({
            worker_id: row.worker_id,
            period_from: row.period_from,
            period_to: row.period_to,
          })
          showToast('정산을 확정했습니다.', 'success')
          await loadList()
        } catch (err) {
          if (!handleAuthError(err)) {
            showToast(err.message || '정산 확정 실패', 'error')
          }
        }
      },
    })
  }, [loadList, showToast, handleAuthError])

  // ---- 액션: 되돌리기 ----
  const handleRevertClick = useCallback((row) => {
    if (!row.id) return
    setConfirmState({
      title: '정산 되돌리기',
      message: row.status === 'paid'
        ? '지급 완료 상태입니다. 지급 취소 후 미확정 상태로 되돌리시겠습니까?'
        : '확정된 정산을 미확정으로 되돌리시겠습니까?',
      confirmLabel: '되돌리기',
      confirmVariant: 'danger',
      onConfirm: async () => {
        try {
          await revertSettlement(row.id)
          showToast('정산을 되돌렸습니다.', 'success')
          await loadList()
        } catch (err) {
          if (!handleAuthError(err)) {
            showToast(err.message || '되돌리기 실패', 'error')
          }
        }
      },
    })
  }, [loadList, showToast, handleAuthError])

  // ---- 액션: 지급 완료 ----
  const handleMarkPaidClick = useCallback((row) => {
    if (!row.id) return
    setConfirmState({
      title: '지급 완료 처리',
      message: `총 ${formatAmount(row.total_amount)} 을(를) 지급 완료 처리하시겠습니까?`,
      confirmLabel: '지급 완료',
      confirmVariant: 'primary',
      onConfirm: async () => {
        try {
          await markSettlementPaid(row.id)
          showToast('지급 완료 처리했습니다.', 'success')
          await loadList()
        } catch (err) {
          if (!handleAuthError(err)) {
            showToast(err.message || '지급 완료 처리 실패', 'error')
          }
        }
      },
    })
  }, [loadList, showToast, handleAuthError])

  // ---- 액션: 지급 취소 ----
  const handleUnmarkPaidClick = useCallback((row) => {
    if (!row.id) return
    setConfirmState({
      title: '지급 취소',
      message: '지급 완료 상태를 취소하고 확정 상태로 되돌리시겠습니까?',
      confirmLabel: '지급 취소',
      confirmVariant: 'danger',
      onConfirm: async () => {
        try {
          await unmarkSettlementPaid(row.id)
          showToast('지급을 취소했습니다.', 'success')
          await loadList()
        } catch (err) {
          if (!handleAuthError(err)) {
            showToast(err.message || '지급 취소 실패', 'error')
          }
        }
      },
    })
  }, [loadList, showToast, handleAuthError])

  // ---- 컬럼 정의 ----
  const columns = useMemo(() => [
    {
      id: 'worker',
      header: '작업자',
      accessorFn: (row) => row.worker_name || row.worker_login_id || '',
      cell: ({ row }) => {
        const r = row.original
        return (
          <div className="settlement-worker-cell">
            <div className="settlement-worker-name">{r.worker_name || '-'}</div>
            {r.worker_login_id ? (
              <div className="settlement-worker-login">{r.worker_login_id}</div>
            ) : null}
          </div>
        )
      },
    },
    {
      id: 'period',
      header: '기간',
      accessorFn: (row) => `${row.period_from} ~ ${row.period_to}`,
      cell: ({ row }) => {
        const r = row.original
        return <span className="settlement-period">{r.period_from} ~ {r.period_to}</span>
      },
      meta: { className: 'settlement-cell-period' },
    },
    {
      accessorKey: 'schedule_count',
      header: '스케쥴 수',
      cell: ({ getValue }) => `${Number(getValue() || 0)}건`,
      meta: { className: 'settlement-cell-num' },
    },
    {
      accessorKey: 'worked_minutes',
      header: '송출 시간',
      cell: ({ getValue }) => formatMinutesShort(getValue()),
      meta: { className: 'settlement-cell-num' },
    },
    {
      accessorKey: 'total_amount',
      header: '총액',
      cell: ({ getValue }) => <span className="settlement-amount">{formatAmount(getValue())}</span>,
      meta: { className: 'settlement-cell-num' },
    },
    {
      accessorKey: 'status',
      header: '상태',
      cell: ({ getValue }) => {
        const s = getValue() || 'draft'
        return (
          <span className={`status-badge settlement-status-${s}`}>
            {STATUS_LABELS[s] || s}
          </span>
        )
      },
      enableSorting: false,
    },
    {
      id: 'actions',
      header: '작업',
      enableSorting: false,
      enableHiding: false,
      meta: { className: 'settlement-cell-actions' },
      cell: ({ row }) => {
        const r = row.original
        if (r.status === 'draft') {
          return (
            <button
              className="btn btn-primary btn-sm"
              onClick={(e) => { e.stopPropagation(); handleConfirmClick(r) }}
            >
              확정
            </button>
          )
        }
        if (r.status === 'confirmed') {
          return (
            <>
              <button
                className="btn btn-primary btn-sm"
                onClick={(e) => { e.stopPropagation(); handleMarkPaidClick(r) }}
              >
                지급 완료
              </button>
              <button
                className="btn btn-secondary btn-sm"
                onClick={(e) => { e.stopPropagation(); handleRevertClick(r) }}
              >
                되돌리기
              </button>
            </>
          )
        }
        if (r.status === 'paid') {
          return (
            <>
              <button
                className="btn btn-secondary btn-sm"
                onClick={(e) => { e.stopPropagation(); handleUnmarkPaidClick(r) }}
              >
                지급 취소
              </button>
              <button
                className="btn btn-secondary btn-sm"
                onClick={(e) => { e.stopPropagation(); handleRevertClick(r) }}
              >
                되돌리기
              </button>
            </>
          )
        }
        return null
      },
    },
  ], [handleConfirmClick, handleMarkPaidClick, handleRevertClick, handleUnmarkPaidClick])

  // ---- 폼 onChange ----
  const handlePeriodFromChange = useCallback((e) => setPeriodFrom(e.target.value), [])
  const handlePeriodToChange = useCallback((e) => setPeriodTo(e.target.value), [])

  return (
    <div className="settlement-mgmt-page">
      <header className="settlement-header">
        <h1>정산 관리</h1>
      </header>

      <div className="settlement-filter-bar">
        <div className="settlement-filter-group">
          <label className="settlement-filter-label">기간</label>
          <div className="settlement-date-row">
            <input
              type="date"
              name="period_from"
              className="settlement-input"
              value={periodFrom}
              onChange={handlePeriodFromChange}
            />
            <span className="settlement-date-sep">~</span>
            <input
              type="date"
              name="period_to"
              className="settlement-input"
              value={periodTo}
              onChange={handlePeriodToChange}
            />
          </div>
        </div>

        <div className="settlement-filter-group">
          <label className="settlement-filter-label">상태</label>
          <div className="settlement-status-tabs">
            {STATUS_FILTERS.map((s) => (
              <button
                key={s.key}
                className={`settlement-status-tab${statusFilter === s.key ? ' active' : ''}`}
                onClick={() => setStatusFilter(s.key)}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && <div className="error-banner">{error}</div>}

      <DataTable
        columns={columns}
        data={items}
        loading={loading}
        emptyMessage="조회된 정산 내역이 없습니다."
        onRowClick={openDetail}
        tableClassName="settlement-table"
      />

      {detailOpen && (
        <SettlementDetailModal
          detail={detail}
          loading={detailLoading}
          error={detailError}
          onClose={closeDetail}
        />
      )}

      <ConfirmModal
        isOpen={!!confirmState}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel || '확인'}
        confirmVariant={confirmState?.confirmVariant || 'primary'}
        onCancel={() => setConfirmState(null)}
        onConfirm={async () => {
          const handler = confirmState?.onConfirm
          setConfirmState(null)
          if (handler) await handler()
        }}
      />
    </div>
  )
}

// ---------- 상세 모달 ----------

function SettlementDetailModal({ detail, loading, error, onClose }) {
  const totals = useMemo(() => {
    if (!detail || !Array.isArray(detail.items)) return { count: 0, minutes: 0, base: 0, surcharge: 0, total: 0 }
    return detail.items.reduce((acc, it) => ({
      count: acc.count + 1,
      minutes: acc.minutes + Number(it.worked_minutes || 0),
      base: acc.base + Number(it.base_amount || 0),
      surcharge: acc.surcharge + Number(it.surcharge_amount || 0),
      total: acc.total + Number(it.total_amount || 0),
    }), { count: 0, minutes: 0, base: 0, surcharge: 0, total: 0 })
  }, [detail])

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-card settlement-detail-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="settlement-detail-header">
          <h3 className="modal-title">정산 명세</h3>
          <button className="btn btn-secondary btn-sm" onClick={onClose}>닫기</button>
        </div>

        {loading ? (
          <div className="settlement-loading">불러오는 중...</div>
        ) : error ? (
          <div className="error-banner">{error}</div>
        ) : !detail ? (
          <div className="settlement-empty">상세 정보가 없습니다.</div>
        ) : (
          <>
            <div className="settlement-detail-summary">
              <SummaryRow label="작업자" value={`${detail.worker_name || '-'}${detail.worker_login_id ? ` (${detail.worker_login_id})` : ''}`} />
              <SummaryRow label="기간" value={`${detail.period_from} ~ ${detail.period_to}`} />
              <SummaryRow
                label="상태"
                value={
                  <span className={`status-badge settlement-status-${detail.status || 'draft'}`}>
                    {STATUS_LABELS[detail.status] || detail.status || '-'}
                  </span>
                }
              />
              {detail.confirmed_at && <SummaryRow label="확정일시" value={formatDateTime(detail.confirmed_at)} />}
              {detail.paid_at && <SummaryRow label="지급일시" value={formatDateTime(detail.paid_at)} />}
              {detail.notes && <SummaryRow label="비고" value={detail.notes} />}
            </div>

            <div className="settlement-items-wrapper">
              <table className="settlement-items-table">
                <thead>
                  <tr>
                    <th>방송일</th>
                    <th>시간</th>
                    <th>프로그램</th>
                    <th className="num">실작업(분)</th>
                    <th className="num">단가</th>
                    <th>할증</th>
                    <th className="num">금액</th>
                    <th>구분</th>
                  </tr>
                </thead>
                <tbody>
                  {(detail.items || []).length === 0 ? (
                    <tr>
                      <td colSpan={8} className="settlement-items-empty">송출 이력이 없습니다.</td>
                    </tr>
                  ) : (
                    detail.items.map((it) => (
                      <tr key={it.id || `${it.schedule_id}-${it.worked_from}`}>
                        <td>{it.broadcast_date || '-'}</td>
                        <td className="nowrap">
                          {it.start_time && it.end_time ? `${it.start_time} ~ ${it.end_time}` : '-'}
                        </td>
                        <td>{it.program_name || '-'}</td>
                        <td className="num">{formatMinutesShort(it.worked_minutes)}</td>
                        <td className="num">{formatAmount(it.per_minute_rate)}</td>
                        <td className="nowrap">{it.surcharge_rates || '-'}</td>
                        <td className="num settlement-amount">{formatAmount(it.total_amount)}</td>
                        <td>
                          <span className={`status-badge settlement-source-${it.source_kind || 'scheduled'}`}>
                            {it.source_kind === 'substitute' ? '대타' : '정상'}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={3} className="settlement-foot-label">합계</td>
                    <td className="num">{formatMinutesShort(totals.minutes)}</td>
                    <td className="num">-</td>
                    <td className="num">{formatAmount(totals.surcharge)}</td>
                    <td className="num settlement-amount">{formatAmount(totals.total)}</td>
                    <td>{totals.count}건</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function SummaryRow({ label, value }) {
  return (
    <div className="settlement-summary-row">
      <span className="settlement-summary-label">{label}</span>
      <span className="settlement-summary-value">{value}</span>
    </div>
  )
}

export default SettlementManagementPage
