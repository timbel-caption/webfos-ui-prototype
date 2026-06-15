import { useMemo } from 'react'
import Gauge from './charts/Gauge'
import MetricLineChart from './charts/MetricLineChart'

function formatBytes(b) {
  if (typeof b !== 'number' || b <= 0) return '-'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let v = b
  let i = 0
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++ }
  return `${v.toFixed(1)} ${units[i]}`
}
function formatUptime(s) {
  if (typeof s !== 'number' || s < 0) return '-'
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (d > 0) return `${d}d ${h}h ${m}m`
  if (h > 0) return `${h}h ${m}m`
  return `${m}m`
}
function formatKBps(v) {
  if (typeof v !== 'number') return '-'
  if (v >= 1024) return `${(v / 1024).toFixed(2)} MB/s`
  return `${v.toFixed(1)} KB/s`
}

// 서버 시스템 메트릭 패널.
// 게이지(CPU/RAM/DISK) + 라인차트(CPU/RAM 5분 추세) + 보조 지표 행.
export default function ServerMetricsPanel({ current, history, connected, error }) {
  // history 를 차트 데이터로 변환 — ts 는 그대로, percent 들만 추출.
  const chartData = useMemo(() => {
    if (!Array.isArray(history)) return []
    return history.map(s => ({
      ts: s.ts,
      cpu: typeof s.cpuPercent === 'number' ? Number(s.cpuPercent.toFixed(2)) : null,
      ram: typeof s.ramPercent === 'number' ? Number(s.ramPercent.toFixed(2)) : null,
      disk: typeof s.diskPercent === 'number' ? Number(s.diskPercent.toFixed(2)) : null,
    }))
  }, [history])

  if (error) {
    return (
      <div className="wrm-server-metrics-error">
        서버 메트릭을 수신할 수 없습니다: {error}
      </div>
    )
  }

  if (!current) {
    return (
      <div className="wrm-server-metrics-loading">
        {connected ? '메트릭 수신 대기중...' : '서버 연결 중...'}
      </div>
    )
  }

  return (
    <div className="wrm-server-metrics">
      <div className="wrm-server-metrics-head">
        <h3>Webfos Server Monitor</h3>
        <div className="wrm-server-metrics-status">
          <span className={`wrm-server-metrics-dot ${connected ? 'on' : 'off'}`} />
          {connected ? '실시간 수신중' : '오프라인'}
        </div>
      </div>

      <div className="wrm-server-metrics-body">
        <div className="wrm-server-gauges">
          <Gauge value={current.cpuPercent} label="CPU" size={110} />
          <Gauge
            value={current.ramPercent}
            label="RAM"
            sublabel={`${formatBytes(current.ramUsedBytes)} / ${formatBytes(current.ramTotalBytes)}`}
            size={110}
          />
          <Gauge
            value={current.diskPercent}
            label="DISK"
            sublabel={`${formatBytes(current.diskUsedBytes)} / ${formatBytes(current.diskTotalBytes)}`}
            size={110}
          />
        </div>

        <div className="wrm-server-charts">
          <MetricLineChart
            data={chartData}
            title="CPU 사용률 (5분)"
            series={[{ key: 'cpu', label: 'CPU', color: '#3b82f6' }]}
            warningAt={70}
            criticalAt={90}
            height={80}
          />
          <MetricLineChart
            data={chartData}
            title="RAM 사용률 (5분)"
            series={[{ key: 'ram', label: 'RAM', color: '#8b5cf6' }]}
            warningAt={70}
            criticalAt={90}
            height={80}
          />
        </div>

        <div className="wrm-server-aux">
          <AuxMetric
            label="Network ↓"
            value={formatKBps(current.netRxKBps)}
            variant="net"
          />
          <AuxMetric
            label="Network ↑"
            value={formatKBps(current.netTxKBps)}
            variant="net"
          />
          <AuxMetric
            label="DB 응답"
            value={typeof current.dbResponseMs === 'number' ? `${current.dbResponseMs}ms` : '-'}
            variant={typeof current.dbResponseMs === 'number' && current.dbResponseMs > 200 ? 'warn' : 'normal'}
          />
          <AuxMetric
            label="Uptime"
            value={formatUptime(current.uptimeSec)}
            variant="normal"
          />
        </div>
      </div>
    </div>
  )
}

function AuxMetric({ label, value, sublabel, variant = 'normal' }) {
  return (
    <div className={`wrm-server-aux-item ${variant}`}>
      <div className="wrm-server-aux-label">{label}</div>
      <div className="wrm-server-aux-value">{value}</div>
      {sublabel && <div className="wrm-server-aux-sub">{sublabel}</div>}
    </div>
  )
}
