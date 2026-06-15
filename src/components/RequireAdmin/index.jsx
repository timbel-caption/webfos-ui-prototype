import { Navigate, Outlet } from 'react-router-dom'
import { useEffect, useRef } from 'react'
import { useAuth } from '../../contexts/AuthContext'
import { useToast } from '../../contexts/ToastContext'

export default function RequireAdmin() {
  const { user } = useAuth()
  const { showToast } = useToast()
  const notified = useRef(false)
  const isAdmin = user?.role_code === 'admin'

  useEffect(() => {
    if (!isAdmin && !notified.current) {
      notified.current = true
      showToast('관리자 권한이 필요합니다', 'warning')
    }
  }, [isAdmin, showToast])

  if (!isAdmin) return <Navigate to="/dashboard" replace />
  return <Outlet />
}
