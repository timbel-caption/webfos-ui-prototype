// [프로토타입] 가장 먼저 실행되어 window.fetch 를 목으로 교체한다. 다른 import 보다 위에 둘 것.
import './mocks/fetchMock'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// [프로토타입] GitHub Pages(정적 호스팅) 서브경로에서 새로고침/딥링크 404 를 피하기 위해
// HashRouter 사용. 라우팅이 URL 해시(#)로 처리되어 서버 설정 없이도 동작한다.
import { HashRouter } from 'react-router-dom'
import { ThemeProvider } from './contexts/ThemeContext'
import { AuthProvider } from './contexts/AuthContext'
import { ToastProvider } from './components/UserView/Toast'
import './index.css'
import './styles/user-view-tokens.css'
import App from './App.jsx'

// [프로토타입] 가짜 admin 계정을 시드하여 로그인 화면 없이 관리자 권한으로 자동 진입.
// AuthContext 가 마운트 시 fetchMe()(→ 목이 admin user 반환)를 호출해 인증을 완료한다.
localStorage.setItem('client-accounts', JSON.stringify([
  { userId: 'admin-1', name: '기획용 관리자', loginId: 'planner', token: 'mock-token' },
]))
sessionStorage.setItem('client-active-user', 'admin-1')

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ThemeProvider>
      <HashRouter>
        <AuthProvider>
          <ToastProvider>
            <App />
          </ToastProvider>
        </AuthProvider>
      </HashRouter>
    </ThemeProvider>
  </StrictMode>,
)
