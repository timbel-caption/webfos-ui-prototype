import { Navigate, Outlet } from 'react-router-dom'
import { useEffect, useRef } from 'react'
import { useAuth } from '../../contexts/AuthContext'
import { useToast } from '../../contexts/ToastContext'

export default function RequireRole({ roles }) {
  const { user } = useAuth()
  const { showToast } = useToast()
  const notified = useRef(false)
  const allowed = roles.includes(user?.role_code)

  useEffect(() => {
    if (!allowed && !notified.current) {
      notified.current = true
      showToast('접근 권한이 없습니다', 'warning')
    }
  }, [allowed, showToast])

  if (!allowed) return <Navigate to="/dashboard" replace />
  return <Outlet />
}
