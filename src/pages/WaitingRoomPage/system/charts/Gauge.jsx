import { RadialBarChart, RadialBar, PolarAngleAxis, ResponsiveContainer } from 'recharts'

// 0~100% 원형 게이지. value 변경 시 자동 애니메이션.
// 위험도에 따른 색 자동 적용 (normal/warning/critical).
function levelColor(v) {
  if (v >= 90) return '#ef4444'  // critical
  if (v >= 70) return '#eab308'  // warning
  return '#22c55e'                // normal
}

export default function Gauge({ value, label, sublabel, size = 140 }) {
  const v = Math.max(0, Math.min(100, Number(value) || 0))
  const color = levelColor(v)
  const data = [{ name: label, value: v, fill: color }]

  return (
    <div className="wrm-gauge" style={{ width: size }}>
      <div className="wrm-gauge-chart" style={{ height: size }}>
        <ResponsiveContainer width="100%" height="100%">
          <RadialBarChart
            innerRadius="70%"
            outerRadius="100%"
            data={data}
            startAngle={225}
            endAngle={-45}
          >
            <PolarAngleAxis type="number" domain={[0, 100]} angleAxisId={0} tick={false} />
            <RadialBar
              background={{ fill: 'rgba(255,255,255,0.06)' }}
              dataKey="value"
              cornerRadius={6}
              isAnimationActive={false}
            />
          </RadialBarChart>
        </ResponsiveContainer>
        <div className="wrm-gauge-center">
          <div className="wrm-gauge-value" style={{ color }}>{Math.round(v)}%</div>
          {sublabel && <div className="wrm-gauge-sublabel">{sublabel}</div>}
        </div>
      </div>
      <div className="wrm-gauge-label">{label}</div>
    </div>
  )
}
