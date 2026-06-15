import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import './styles.css'

function getInitial(name) {
  return name ? name.charAt(0).toUpperCase() : '?'
}

function AccountSelectPage() {
  const { accounts, switchAccount } = useAuth()
  const navigate = useNavigate()

  const handleSelect = async (userId) => {
    await switchAccount(userId)
  }

  return (
    <div className="account-select-page">
      <div className="account-select-card">
        <h1 className="account-select-title">계정 선택</h1>
        <p className="account-select-desc">사용할 계정을 선택하세요</p>

        <div className="account-select-list">
          {accounts.map(acct => (
            <button
              key={acct.userId}
              className="account-select-item"
              onClick={() => handleSelect(acct.userId)}
            >
              <span className="account-select-avatar">{getInitial(acct.name)}</span>
              <div className="account-select-info">
                <span className="account-select-name">{acct.name}</span>
                <span className="account-select-id">{acct.loginId}</span>
              </div>
            </button>
          ))}
        </div>

        <button
          className="account-select-add"
          onClick={() => navigate('/login?mode=add')}
        >
          다른 계정으로 로그인
        </button>
      </div>
    </div>
  )
}

export default AccountSelectPage
