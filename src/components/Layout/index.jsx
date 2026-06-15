import { useState, useRef, useEffect } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import { useTheme } from '../../contexts/ThemeContext'
import { useFavorites } from '../../contexts/FavoritesContext'
import FavoritesEdgeRail from '../FavoritesEdgeRail'
import FavoritesSidebar from '../../pages/WaitingRoomPage/dashboard/FavoritesSidebar'
import './styles.css'

function getInitial(name) {
  return name ? name.charAt(0).toUpperCase() : '?'
}

function AccountSwitcher({ accounts, activeUserId, onSwitch, onRemove, onAddAccount, onLogoutAll }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    const handleClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  const activeAccount = accounts.find(a => a.userId === activeUserId)

  return (
    <div className="account-switcher" ref={ref}>
      <button className="account-switcher-trigger" onClick={() => setOpen(v => !v)}>
        <span className="account-avatar">{getInitial(activeAccount?.name)}</span>
        <span className="account-trigger-name">{activeAccount?.name || '관리자'}</span>
        <svg className={`account-switcher-chevron${open ? ' open' : ''}`} width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {open && (
        <div className="account-dropdown">
          <div className="account-dropdown-header">계정</div>
          {accounts.map(acct => (
            <div
              key={acct.userId}
              className={`account-item${acct.userId === activeUserId ? ' active' : ''}`}
              onClick={() => { onSwitch(acct.userId); setOpen(false) }}
            >
              <span className="account-avatar small">{getInitial(acct.name)}</span>
              <div className="account-item-info">
                <span className="account-item-name">{acct.name}</span>
                <span className="account-item-id">{acct.loginId}</span>
              </div>
              {acct.userId === activeUserId && (
                <svg className="account-check" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              )}
              <button
                className="account-remove-btn"
                onClick={(e) => { e.stopPropagation(); onRemove(acct.userId); }}
                title="계정 제거"
              >
                &times;
              </button>
            </div>
          ))}
          <div className="account-dropdown-divider" />
          <button className="account-add-btn" onClick={() => { onAddAccount(); setOpen(false) }}>
            + 계정 추가
          </button>
          <button className="account-logout-all" onClick={() => { onLogoutAll(); setOpen(false) }}>
            전체 로그아웃
          </button>
        </div>
      )}
    </div>
  )
}

const IconDashboard = () => (
  <svg className="nav-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="7" height="9" /><rect x="14" y="3" width="7" height="5" /><rect x="14" y="12" width="7" height="9" /><rect x="3" y="16" width="7" height="5" />
  </svg>
)

const IconUsers = () => (
  <svg className="nav-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" />
  </svg>
)

const IconChannel = () => (
  <svg className="nav-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="7" width="20" height="15" rx="2" ry="2" /><polyline points="17 2 12 7 7 2" />
  </svg>
)

const IconWaitingRoom = () => (
  <svg className="nav-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />
  </svg>
)

const IconDocument = () => (
  <svg className="nav-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" /><polyline points="10 9 9 9 8 9" />
  </svg>
)

const IconCalculator = () => (
  <svg className="nav-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="4" y="2" width="16" height="20" rx="2" /><line x1="8" y1="6" x2="16" y2="6" /><line x1="16" y1="14" x2="16" y2="18" /><path d="M16 10h.01" /><path d="M12 10h.01" /><path d="M8 10h.01" /><path d="M12 14h.01" /><path d="M8 14h.01" /><path d="M12 18h.01" /><path d="M8 18h.01" />
  </svg>
)

const IconSettings = () => (
  <svg className="nav-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </svg>
)

const IconUpdates = () => (
  <svg className="nav-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 2v6h-6" /><path d="M3 12a9 9 0 0 1 15-6.7L21 8" /><path d="M3 22v-6h6" /><path d="M21 12a9 9 0 0 1-15 6.7L3 16" />
  </svg>
)

const IconSparkles = () => (
  <svg className="nav-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3l1.8 4.6L18 9l-4.2 1.4L12 15l-1.8-4.6L6 9l4.2-1.4z" />
    <path d="M19 14l.9 2.3L22 17l-2.1.7L19 20l-.9-2.3L16 17l2.1-.7z" />
    <path d="M5 14l.7 1.8L7.5 16.5l-1.8.7L5 19l-.7-1.8L2.5 16.5l1.8-.7z" />
  </svg>
)

const IconSun = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="5" /><line x1="12" y1="1" x2="12" y2="3" /><line x1="12" y1="21" x2="12" y2="23" /><line x1="4.22" y1="4.22" x2="5.64" y2="5.64" /><line x1="18.36" y1="18.36" x2="19.78" y2="19.78" /><line x1="1" y1="12" x2="3" y2="12" /><line x1="21" y1="12" x2="23" y2="12" /><line x1="4.22" y1="19.78" x2="5.64" y2="18.36" /><line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
  </svg>
)

const IconMoon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
  </svg>
)

const IconChevron = ({ open }) => (
  <svg className={`nav-chevron${open ? ' open' : ''}`} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="9 18 15 12 9 6" />
  </svg>
)

function Layout({ children }) {
  const { user, accounts, logout, logoutAll, switchAccount, removeAccount } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const location = useLocation()
  const navigate = useNavigate()
  const isAdmin = user?.role_code === 'admin'
  const isSettingsPath = location.pathname.startsWith('/settings')
  const [settingsOpen, setSettingsOpen] = useState(isSettingsPath)
  const isSchedulePath = location.pathname === '/schedules' || location.pathname.startsWith('/schedule/')
  const [scheduleOpen, setScheduleOpen] = useState(isSchedulePath)
  const isProgramsPath = location.pathname === '/programs' || location.pathname.startsWith('/programs/')
  const [programsOpen, setProgramsOpen] = useState(isProgramsPath)
  const isStudent = user?.role_code === 'student'
  const canEducation = isAdmin || isStudent
  const isEducationPath = location.pathname.startsWith('/education')
  const [educationOpen, setEducationOpen] = useState(isEducationPath)

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="sidebar-header">
          <h1 className="logo">Webfos</h1>
          <span className="badge">Admin</span>
        </div>

        <nav className="sidebar-nav">
          <NavLink to="/dashboard" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
            <IconDashboard />
            대시보드
          </NavLink>
          <NavLink to="/updates" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
            <IconUpdates />
            Updates
          </NavLink>
          {isAdmin && (
            <>
              <NavLink to="/monitoring" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
                <IconWaitingRoom />
                모니터링
              </NavLink>
              <NavLink to="/users" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
                <IconUsers />
                사용자 관리
              </NavLink>
              <NavLink to="/channels" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
                <IconChannel />
                채널 관리
              </NavLink>
            </>
          )}
          <button
            className={`nav-item nav-group-toggle${isSchedulePath ? ' active' : ''}`}
            onClick={() => setScheduleOpen((v) => !v)}
          >
            <svg className="nav-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" />
            </svg>
            스케쥴
            <IconChevron open={scheduleOpen} />
          </button>
          {scheduleOpen && (
            <div className="nav-sub-list">
              {isAdmin && (
                <NavLink to="/schedules" className={({ isActive }) => `nav-sub-item${isActive ? ' active' : ''}`}>
                  편성표 관리
                </NavLink>
              )}
              <NavLink to="/schedule/apply" className={({ isActive }) => `nav-sub-item${isActive ? ' active' : ''}`}>
                스케쥴 신청
              </NavLink>
              <NavLink to="/schedule/history" className={({ isActive }) => `nav-sub-item${isActive ? ' active' : ''}`}>
                신청 내역
              </NavLink>
            </div>
          )}
          {canEducation && (
            <>
              <button
                className={`nav-item nav-group-toggle${isEducationPath ? ' active' : ''}`}
                onClick={() => setEducationOpen((v) => !v)}
              >
                <svg className="nav-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M22 10 12 5 2 10l10 5 10-5z" /><path d="M6 12v5c0 1 2 3 6 3s6-2 6-3v-5" />
                </svg>
                교육 훈련
                <IconChevron open={educationOpen} />
              </button>
              {educationOpen && (
                <div className="nav-sub-list">
                  <NavLink to="/education/training" className={({ isActive }) => `nav-sub-item${isActive ? ' active' : ''}`}>
                    연수
                  </NavLink>
                  {isAdmin && (
                    <NavLink to="/education/history" className={({ isActive }) => `nav-sub-item${isActive ? ' active' : ''}`}>
                      교육 이력
                    </NavLink>
                  )}
                  <NavLink to="/education/typing" className={({ isActive }) => `nav-sub-item${isActive ? ' active' : ''}`}>
                    타자 연습
                  </NavLink>
                  {isAdmin && (
                    <NavLink to="/education/settings" className={({ isActive }) => `nav-sub-item${isActive ? ' active' : ''}`}>
                      환경 설정
                    </NavLink>
                  )}
                </div>
              )}
            </>
          )}
          {isAdmin && (
            <>
              <button
                className={`nav-item nav-group-toggle${isProgramsPath ? ' active' : ''}`}
                onClick={() => setProgramsOpen((v) => !v)}
              >
                <svg className="nav-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="2" y="2" width="20" height="20" rx="2.18" ry="2.18" /><line x1="7" y1="2" x2="7" y2="22" /><line x1="17" y1="2" x2="17" y2="22" /><line x1="2" y1="12" x2="22" y2="12" /><line x1="2" y1="7" x2="7" y2="7" /><line x1="2" y1="17" x2="7" y2="17" /><line x1="17" y1="7" x2="22" y2="7" /><line x1="17" y1="17" x2="22" y2="17" />
                </svg>
                프로그램 관리
                <IconChevron open={programsOpen} />
              </button>
              {programsOpen && (
                <div className="nav-sub-list">
                  <NavLink to="/programs" end className={({ isActive }) => `nav-sub-item${isActive ? ' active' : ''}`}>
                    프로그램 목록
                  </NavLink>
                  <NavLink to="/programs/manual-input" className={({ isActive }) => `nav-sub-item${isActive ? ' active' : ''}`}>
                    송출 데이터 수동 입력
                  </NavLink>
                </div>
              )}
              <NavLink to="/caption-logs" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
                <IconDocument />
                송출 이력
              </NavLink>
              <NavLink to="/notification-logs" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
                <svg className="nav-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                  <line x1="12" y1="9" x2="12" y2="13" />
                  <line x1="12" y1="17" x2="12.01" y2="17" />
                </svg>
                알림 로그
              </NavLink>
              <NavLink to="/settlement" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
                <IconCalculator />
                정산 관리
              </NavLink>
              <NavLink to="/notices" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
                <IconDocument />
                게시판 관리
              </NavLink>
              <NavLink to="/ai-playground" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
                <IconSparkles />
                AI Playground
              </NavLink>
              <button
                className={`nav-item nav-group-toggle${isSettingsPath ? ' active' : ''}`}
                onClick={() => setSettingsOpen((v) => !v)}
              >
                <IconSettings />
                설정
                <IconChevron open={settingsOpen} />
              </button>
              {settingsOpen && (
                <div className="nav-sub-list">
                  <NavLink to="/settings/codes" className={({ isActive }) => `nav-sub-item${isActive ? ' active' : ''}`}>
                    공통코드
                  </NavLink>
                  <NavLink to="/settings/pricing" className={({ isActive }) => `nav-sub-item${isActive ? ' active' : ''}`}>
                    가격책정
                  </NavLink>
                  <NavLink to="/settings/ratings" className={({ isActive }) => `nav-sub-item${isActive ? ' active' : ''}`}>
                    방송 등급
                  </NavLink>
                  <NavLink to="/settings/llm-endpoints" className={({ isActive }) => `nav-sub-item${isActive ? ' active' : ''}`}>
                    LLM Endpoints
                  </NavLink>
                  <NavLink to="/settings/stt-endpoints" className={({ isActive }) => `nav-sub-item${isActive ? ' active' : ''}`}>
                    STT Endpoints
                  </NavLink>
                  <NavLink to="/settings/prompts" className={({ isActive }) => `nav-sub-item${isActive ? ' active' : ''}`}>
                    Prompts
                  </NavLink>
                  <NavLink to="/settings/ai-eval" className={({ isActive }) => `nav-sub-item${isActive ? ' active' : ''}`}>
                    AI 품질 평가
                  </NavLink>
                  <NavLink to="/settings/notifications" className={({ isActive }) => `nav-sub-item${isActive ? ' active' : ''}`}>
                    알림설정
                  </NavLink>
                  <NavLink to="/settings/agent-versions" className={({ isActive }) => `nav-sub-item${isActive ? ' active' : ''}`}>
                    에이전트 버전
                  </NavLink>
                  <NavLink to="/settings/developer-test" className={({ isActive }) => `nav-sub-item${isActive ? ' active' : ''}`}>
                    개발자 테스트
                  </NavLink>
                </div>
              )}
            </>
          )}
        </nav>

        <div className="sidebar-footer">
          <button className="theme-toggle" onClick={toggleTheme} title={theme === 'light' ? '다크 모드' : '라이트 모드'}>
            {theme === 'light' ? <IconMoon /> : <IconSun />}
            <span>{theme === 'light' ? '다크 모드' : '라이트 모드'}</span>
          </button>
          <AccountSwitcher
            accounts={accounts}
            activeUserId={user?.id}
            onSwitch={switchAccount}
            onRemove={removeAccount}
            onAddAccount={() => navigate('/login?mode=add')}
            onLogoutAll={logoutAll}
          />
          <button className="logout-btn" onClick={logout}>로그아웃</button>
        </div>
      </aside>

      {/* 즐겨찾기 글로벌 컴포넌트는 admin 일 때만 마운트 — FavoritesProvider 가 admin 일 때만
       * App.jsx 에서 wrap 되므로, worker 는 EdgeRail/Sidebar 도 자동 미노출. */}
      {isAdmin ? (
        <>
          <LayoutMainWithFavorites>{children}</LayoutMainWithFavorites>
          <FavoritesEdgeRail />
          <FavoritesSidebar />
        </>
      ) : (
        <main className="main-content">{children}</main>
      )}
    </div>
  )
}

// main-content 의 우측 여백을 사이드바 상태에 따라 양보 — admin 전용 (FavoritesProvider 안에서만).
function LayoutMainWithFavorites({ children }) {
  const { open, pinned, width } = useFavorites()
  const reserved = open && pinned ? width : 0
  return (
    <main className="main-content" style={{ marginRight: `${reserved}px` }}>
      {children}
    </main>
  )
}

export default Layout
