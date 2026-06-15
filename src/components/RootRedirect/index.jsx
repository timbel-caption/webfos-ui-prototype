import { Navigate } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'

export default function RootRedirect() {
  const { user } = useAuth()
  return <Navigate to={user?.role_code === 'admin' ? '/monitoring' : '/dashboard'} replace />
}
