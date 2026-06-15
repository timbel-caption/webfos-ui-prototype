// 대시보드 섹션 컨테이너 — 헤더(아이콘+제목+카운트+우측 액션) + children.
// children 이 비어있을 때는 emptyContent 를 노출.
export default function DashboardSection({
  icon, title, count, right, emptyContent, isEmpty, children, className = '',
}) {
  return (
    <section className={`wrm-dash-section ${className}`}>
      <header className="wrm-dash-section-head">
        <div className="wrm-dash-section-title">
          {icon && <span className="wrm-dash-section-icon">{icon}</span>}
          <span>{title}</span>
          {typeof count === 'number' && (
            <span className="wrm-dash-section-count">({count})</span>
          )}
        </div>
        {right && <div className="wrm-dash-section-right">{right}</div>}
      </header>
      <div className="wrm-dash-section-body">
        {isEmpty ? emptyContent : children}
      </div>
    </section>
  )
}
