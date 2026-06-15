import './styles.css'

function formatKRW(amount) {
  if (!amount || amount <= 0) return '₩ 0'
  return `₩ ${amount.toLocaleString('ko-KR')}`
}

function formatMinutesShort(min) {
  if (!min || min <= 0) return '0분'
  if (min < 60) return `${min}분`
  const h = Math.floor(min / 60)
  const m = min % 60
  return m === 0 ? `${h}시간` : `${h}시간 ${m}분`
}

function SettlementSection({ this_month, last_month }) {
  const rows = [
    { label: '이번 달', bucket: this_month },
    { label: '지난 달', bucket: last_month },
  ]

  return (
    <div className="settlement-section">
      <div className="ss-header">
        <h3 className="ss-title">정산 예정</h3>
        <span className="ss-note">확정 정산 전 추정치 (시간 할증 포함)</span>
      </div>
      <table className="ss-table">
        <thead>
          <tr>
            <th className="ss-th-label">기간</th>
            <th className="ss-th-num">건수</th>
            <th className="ss-th-num">송출 시간</th>
            <th className="ss-th-num ss-th-amount">금액</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ label, bucket }) => {
            const amount = bucket?.amount ?? 0
            const count = bucket?.count ?? 0
            const minutes = bucket?.minutes ?? 0
            const isZero = amount === 0
            return (
              <tr key={label} className={isZero ? 'ss-row-empty' : ''}>
                <td className="ss-td-label">{label}</td>
                <td className="ss-td-num">{count.toLocaleString('ko-KR')}건</td>
                <td className="ss-td-num">{formatMinutesShort(minutes)}</td>
                <td className="ss-td-num ss-td-amount">{formatKRW(amount)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export default SettlementSection
