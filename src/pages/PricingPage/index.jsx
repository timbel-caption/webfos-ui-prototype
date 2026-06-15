import { useEffect, useState, useMemo, useCallback } from 'react'
import { usePricing } from '../../hooks/usePricing'
import { useRatings } from '../../hooks/useRatings'
import TimeSurchargeFormModal from '../../components/TimeSurchargeFormModal'
import DataTable from '../../components/DataTable'
import './styles.css'

function PricingPage() {
  const {
    surcharges, error: pricingError,
    loadSurcharges, createSurcharge, updateSurcharge, deleteSurcharge,
  } = usePricing()

  const {
    ratingsTree, error: ratingsError,
    loadRatingsTree, updateRating,
  } = useRatings()

  const [rateEdits, setRateEdits] = useState({})
  const [savingId, setSavingId] = useState(null)
  const [expandedIds, setExpandedIds] = useState(new Set())
  const [surchargeModal, setSurchargeModal] = useState({ open: false, item: null })

  useEffect(() => {
    loadSurcharges()
    loadRatingsTree()
  }, [loadSurcharges, loadRatingsTree])

  const error = pricingError || ratingsError

  const formatHour = (h) => String(h).padStart(2, '0') + ':00' + (h >= 24 ? ' (익일)' : '')

  const toggleExpand = (id) => {
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleRateChange = (id, value) => {
    setRateEdits((prev) => ({ ...prev, [id]: value }))
  }

  const handleRateSave = async (id) => {
    const value = rateEdits[id]
    if (value === undefined) return
    setSavingId(id)
    try {
      await updateRating(id, { per_minute_rate: parseInt(value, 10) || 0 })
      setRateEdits((prev) => {
        const next = { ...prev }
        delete next[id]
        return next
      })
    } catch (err) {
      alert(err.message)
    } finally {
      setSavingId(null)
    }
  }

  const handleDeleteSurcharge = useCallback(async (id) => {
    if (!confirm('이 시간대 할증 정보를 삭제하시겠습니까?')) return
    try {
      await deleteSurcharge(id)
    } catch (err) {
      alert(err.message)
    }
  }, [deleteSurcharge])

  const surchargeColumns = useMemo(() => [
    {
      id: 'time_range',
      header: '시간대',
      accessorFn: (row) => `${formatHour(row.start_hour)} ~ ${formatHour(row.end_hour)}`,
    },
    {
      accessorKey: 'label',
      header: '라벨',
      cell: ({ getValue }) => getValue() || '-',
    },
    {
      accessorKey: 'surcharge_percent',
      header: '할증 비율',
      cell: ({ getValue }) => getValue() + '%',
    },
    {
      id: 'status',
      header: '상태',
      accessorKey: 'is_active',
      cell: ({ getValue }) => (
        <span className={`status-badge ${getValue() ? 'active' : 'inactive'}`}>
          {getValue() ? '활성' : '비활성'}
        </span>
      ),
      enableSorting: false,
    },
    {
      id: 'actions',
      header: '작업',
      enableSorting: false,
      enableHiding: false,
      cell: ({ row }) => {
        const s = row.original
        return (
          <>
            <button className="btn btn-sm" onClick={() => setSurchargeModal({ open: true, item: s })}>수정</button>
            <button className="btn btn-sm btn-danger" onClick={() => handleDeleteSurcharge(s.id)}>삭제</button>
          </>
        )
      },
    },
  ], [handleDeleteSurcharge])

  return (
    <div className="pricing-page">
      <div className="pricing-header">
        <div className="pricing-title">
          <span className="pricing-breadcrumb">설정</span>
          <h1>가격책정</h1>
        </div>
      </div>

      {error && <div className="form-error">{error}</div>}

      {/* 섹션 1: 등급별 분당 단가 */}
      <section className="pricing-section">
        <div className="section-header">
          <h2>등급별 분당 단가</h2>
        </div>

        {ratingsTree.length === 0 && (
          <div className="empty-cell" style={{ textAlign: 'center', padding: '24px' }}>등록된 등급이 없습니다</div>
        )}

        <div className="pricing-rate-tree">
          {ratingsTree.map((root) => {
            const hasChildren = root.children && root.children.length > 0
            const isExpanded = expandedIds.has(root.id)
            const rootEditValue = rateEdits[root.id]
            const rootCurrentValue = rootEditValue !== undefined ? rootEditValue : (root.per_minute_rate ?? '')

            return (
              <div key={root.id} className="pricing-rate-card">
                <div
                  className="pricing-rate-card-header"
                  onClick={() => hasChildren && toggleExpand(root.id)}
                  style={{ cursor: hasChildren ? 'pointer' : 'default' }}
                >
                  <div className="pricing-rate-card-left">
                    {hasChildren && (
                      <span className={`expand-icon${isExpanded ? ' expanded' : ''}`}>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="9 18 15 12 9 6" />
                        </svg>
                      </span>
                    )}
                    <span className="pricing-rate-label">{root.label}</span>
                    {hasChildren && <span className="children-count">{root.children.length}개 세부등급</span>}
                  </div>

                  {!hasChildren && (
                    <div className="pricing-rate-inline" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="number"
                        className="rate-input"
                        value={rootCurrentValue}
                        onChange={(e) => handleRateChange(root.id, e.target.value)}
                        min="0"
                        placeholder="0"
                      />
                      <span className="rate-unit">원</span>
                      <button
                        className={`btn btn-sm btn-save${rootEditValue !== undefined ? ' has-change' : ''}`}
                        onClick={() => handleRateSave(root.id)}
                        disabled={savingId === root.id || rootEditValue === undefined}
                      >
                        {savingId === root.id ? '저장 중...' : '저장'}
                      </button>
                    </div>
                  )}
                </div>

                {hasChildren && isExpanded && (
                  <div className="pricing-rate-children">
                    <table className="pricing-rate-table">
                      <thead>
                        <tr>
                          <th>세부등급</th>
                          <th>분당 단가</th>
                          <th>작업</th>
                        </tr>
                      </thead>
                      <tbody>
                        {root.children.map((child) => {
                          const editValue = rateEdits[child.id]
                          const currentValue = editValue !== undefined ? editValue : (child.per_minute_rate ?? '')
                          return (
                            <tr key={child.id}>
                              <td>{child.label}</td>
                              <td>
                                <input
                                  type="number"
                                  className="rate-input"
                                  value={currentValue}
                                  onChange={(e) => handleRateChange(child.id, e.target.value)}
                                  min="0"
                                  placeholder="0"
                                />
                                <span className="rate-unit">원</span>
                              </td>
                              <td>
                                <button
                                  className={`btn btn-sm btn-save${editValue !== undefined ? ' has-change' : ''}`}
                                  onClick={() => handleRateSave(child.id)}
                                  disabled={savingId === child.id || editValue === undefined}
                                >
                                  {savingId === child.id ? '저장 중...' : '저장'}
                                </button>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </section>

      {/* 섹션 2: 시간대별 할증 비율 */}
      <section className="pricing-section">
        <div className="section-header">
          <h2>시간대별 할증 비율</h2>
          <button className="btn btn-primary" onClick={() => setSurchargeModal({ open: true, item: null })}>
            시간대 추가
          </button>
        </div>
        {surcharges.length > 0 && (
          <div className="surcharge-bar-chart">
            {surcharges.map((s, i) => {
              const colors = ['#3b82f6', '#ef4444', '#f59e0b', '#10b981', '#8b5cf6', '#ec4899', '#06b6d4', '#f97316']
              const color = colors[i % colors.length]
              const left = ((s.start_hour - 3) / 25) * 100
              const width = ((s.end_hour - s.start_hour) / 25) * 100
              return (
                <div
                  key={s.id}
                  className="surcharge-bar"
                  style={{
                    left: `${left}%`,
                    width: `${width}%`,
                    backgroundColor: color,
                    opacity: s.is_active ? 1 : 0.35,
                  }}
                >
                  <span className="surcharge-bar-label">
                    {s.label || `${String(s.start_hour).padStart(2, '0')}~${String(s.end_hour).padStart(2, '0')}`} {s.surcharge_percent}%
                  </span>
                </div>
              )
            })}
            <div className="surcharge-bar-ticks">
              {[3, 6, 9, 12, 15, 18, 21, 24, 27].map((h) => (
                <span
                  key={h}
                  className="surcharge-bar-tick"
                  style={{ left: `${((h - 3) / 25) * 100}%` }}
                >
                  {String(h).padStart(2, '0')}
                </span>
              ))}
            </div>
          </div>
        )}

        <DataTable
          columns={surchargeColumns}
          data={surcharges}
          emptyMessage="등록된 시간대 할증이 없습니다."
          tableClassName="pricing-table"
        />
      </section>

      <TimeSurchargeFormModal
        isOpen={surchargeModal.open}
        onClose={() => setSurchargeModal({ open: false, item: null })}
        onSubmit={async (data) => {
          if (surchargeModal.item) {
            await updateSurcharge(surchargeModal.item.id, data)
          } else {
            await createSurcharge(data)
          }
        }}
        surcharge={surchargeModal.item}
        existingSurcharges={surcharges}
      />
    </div>
  )
}

export default PricingPage
