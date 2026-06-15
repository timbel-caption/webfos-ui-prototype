import { ResponsiveContainer, LineChart, Line, YAxis } from 'recharts'

// 작은 inline 라인 차트. 축/툴팁 없음.
// data: [{ ts, value }] 또는 series 지정 시 multiple keys.
// 높이는 짧게 (28~36px) — 카드 내부 sparkline 용.
export default function Sparkline({
  data, dataKey = 'value', color = '#3b82f6', height = 28,
  yDomain = [0, 100],
}) {
  if (!data || data.length === 0) {
    return <div className="wrm-sparkline empty" style={{ height }}>—</div>
  }
  return (
    <div className="wrm-sparkline" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 2, right: 2, bottom: 2, left: 2 }}>
          <YAxis hide domain={yDomain} />
          <Line
            type="monotone"
            dataKey={dataKey}
            stroke={color}
            strokeWidth={1.5}
            dot={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
