import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis,
  CartesianGrid, Tooltip, ReferenceLine,
} from 'recharts'

function formatTime(ts) {
  const d = new Date(ts)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  const ss = String(d.getSeconds()).padStart(2, '0')
  return `${hh}:${mm}:${ss}`
}

// 5분 시계열 라인 차트.
// data: [{ ts, value }] 또는 multiple series 시 [{ ts, ...keys }]
// series: [{ key, label, color }] — 단일이면 'value' key 자동 추정.
export default function MetricLineChart({
  data, series, height = 180, title, yDomain = [0, 100], yUnit = '%',
  warningAt, criticalAt,
}) {
  const lines = series || [{ key: 'value', label: title || '값', color: '#3b82f6' }]
  return (
    <div className="wrm-metric-chart">
      {title && <div className="wrm-metric-chart-title">{title}</div>}
      <div className="wrm-metric-chart-body" style={{ minHeight: height }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 2, right: 6, bottom: 0, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
            <XAxis
              dataKey="ts"
              tickFormatter={formatTime}
              tick={{ fontSize: 9, fill: 'currentColor' }}
              stroke="rgba(255,255,255,0.2)"
              minTickGap={40}
            />
            <YAxis
              domain={yDomain}
              tick={{ fontSize: 9, fill: 'currentColor' }}
              stroke="rgba(255,255,255,0.2)"
              tickFormatter={(v) => `${v}${yUnit}`}
              width={32}
            />
            <Tooltip
              contentStyle={{
                background: 'rgba(20,20,28,0.95)',
                border: '1px solid rgba(255,255,255,0.15)',
                borderRadius: 4,
                fontSize: 11,
              }}
              labelFormatter={formatTime}
              formatter={(v, name) => [
                `${Number(v).toFixed(1)}${yUnit}`,
                lines.find(l => l.key === name)?.label || name,
              ]}
            />
            {typeof warningAt === 'number' && (
              <ReferenceLine y={warningAt} stroke="#eab308" strokeDasharray="4 4" opacity={0.5} />
            )}
            {typeof criticalAt === 'number' && (
              <ReferenceLine y={criticalAt} stroke="#ef4444" strokeDasharray="4 4" opacity={0.5} />
            )}
            {lines.map(s => (
              <Line
                key={s.key}
                type="monotone"
                dataKey={s.key}
                stroke={s.color}
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
