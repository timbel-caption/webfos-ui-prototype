import { useState } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import './styles.css'

function LoginPage() {
  const { login } = useAuth()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const isAddMode = searchParams.get('mode') === 'add'

  const [loginId, setLoginId] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login(loginId, password)
      if (isAddMode) {
        navigate(-1)
      }
    } catch (err) {
      setError(err.message || '로그인에 실패했습니다')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={handleSubmit}>
        <div className="login-header">
          {isAddMode && (
            <button type="button" className="login-back-btn" onClick={() => navigate(-1)}>
              &larr; 돌아가기
            </button>
          )}
          <h1 className="login-logo">{isAddMode ? '계정 추가' : 'Webfos'}</h1>
          <span className="login-badge">Admin</span>
        </div>

        {error && <div className="login-error">{error}</div>}

        <div className="login-field">
          <label htmlFor="login-id">아이디</label>
          <input
            id="login-id"
            type="text"
            value={loginId}
            onChange={(e) => setLoginId(e.target.value)}
            autoFocus
            required
          />
        </div>

        <div className="login-field">
          <label htmlFor="login-pw">비밀번호</label>
          <input
            id="login-pw"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>

        <button className="login-btn" type="submit" disabled={loading}>
          {loading ? '로그인 중...' : isAddMode ? '계정 추가' : '로그인'}
        </button>
      </form>
    </div>
  )
}

export default LoginPage
