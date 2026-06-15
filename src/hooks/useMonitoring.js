import { useState, useEffect, useRef, useCallback } from 'react'
import { useToast } from '../contexts/ToastContext'
import { fetchServiceStatus } from '../services/adminApi'

export function useMonitoring(pollInterval = 15000) {
  const [services, setServices] = useState([])
  const [incidents, setIncidents] = useState([])
  const [overallStatus, setOverallStatus] = useState('healthy')
  const [loading, setLoading] = useState(true)
  const [selectedService, setSelectedService] = useState(null)
  const prevStatusRef = useRef({})
  const { showToast } = useToast()

  const poll = useCallback(async () => {
    try {
      const data = await fetchServiceStatus()
      setServices(data.services || [])
      setIncidents(data.incidents || [])
      setOverallStatus(data.overall_status || 'healthy')

      // 상태 변경 감지 → toast
      const prev = prevStatusRef.current
      for (const svc of data.services || []) {
        const old = prev[svc.name]
        if (old && old !== svc.status) {
          if (svc.status === 'down' || svc.status === 'degraded') {
            showToast(`${svc.display_name} 서비스 장애 감지`, 'error')
          } else if (svc.status === 'healthy' && (old === 'down' || old === 'degraded')) {
            showToast(`${svc.display_name} 서비스 복구됨`, 'success')
          }
        }
        prev[svc.name] = svc.status
      }
    } catch (e) {
      // 네트워크 오류 시 무시
    } finally {
      setLoading(false)
    }
  }, [showToast])

  useEffect(() => {
    poll()
    const id = setInterval(poll, pollInterval)
    return () => clearInterval(id)
  }, [poll, pollInterval])

  return { services, incidents, overallStatus, loading, selectedService, setSelectedService }
}
