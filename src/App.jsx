import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from './contexts/AuthContext'
import { ToastProvider } from './contexts/ToastContext'
import { FavoritesProvider } from './contexts/FavoritesContext'
import Layout from './components/Layout'
import LoginPage from './pages/LoginPage'
import AccountSelectPage from './pages/AccountSelectPage'
import UserManagementPage from './pages/UserManagementPage'
import UserDetailPage from './pages/UserDetailPage'
import ChannelManagementPage from './pages/ChannelManagementPage'
import ScheduleManagementPage from './pages/ScheduleManagementPage'
import SettingsPage from './pages/SettingsPage'
import PricingPage from './pages/PricingPage'
import RatingPage from './pages/RatingPage'
import LlmEndpointsPage from './pages/LlmEndpointsPage'
import SttEndpointsPage from './pages/SttEndpointsPage'
import PromptsPage from './pages/PromptsPage'
import AiQualityEvalPage from './pages/AiQualityEvalPage'
import ProgramPage from './pages/ProgramPage'
import EmissionManualInputPage from './pages/EmissionManualInputPage'
import WaitingRoomPage from './pages/WaitingRoomPage'
import UserDashboardPage from './pages/UserDashboardPage'
import ScheduleApplyPage from './pages/ScheduleApplyPage'
import ScheduleHistoryPage from './pages/ScheduleHistoryPage'
import CaptionLogPage from './pages/CaptionLogPage'
import NotificationLogs from './pages/NotificationLogs'
import SettlementManagementPage from './pages/SettlementManagementPage'
import AiPlaygroundPage from './pages/AiPlaygroundPage'
import NotificationSettingsPage from './pages/NotificationSettingsPage'
import AgentVersionsPage from './pages/AgentVersionsPage'
import DeveloperTestPage from './pages/DeveloperTestPage'
import NoticeManagementPage from './pages/NoticeManagementPage'
import UpdatesPage from './pages/UpdatesPage'
import ChannelRoomLayout from './pages/ChannelRoomLayout'
import ChannelWaitingRoomPage from './pages/ChannelWaitingRoomPage'
import ChannelWorkPage from './pages/ChannelWorkPage'
import TrainingPage from './pages/TrainingPage'
import EducationHistoryPage from './pages/EducationHistoryPage'
import TypingPracticePage from './pages/TypingPracticePage'
import EducationSettingsPage from './pages/EducationSettingsPage'
import RequireAdmin from './components/RequireAdmin'
import RequireRole from './components/RequireRole'
import RootRedirect from './components/RootRedirect'
import useNotificationStream from './hooks/useNotificationStream'

function AdminNotificationsBridge() {
  useNotificationStream()
  return null
}

// admin 일 때만 즐겨찾기 글로벌 컨텍스트 마운트 — worker 는 폴링 부담 없음 + UI 노출 없음.
function MaybeFavoritesProvider({ children }) {
  const { user } = useAuth()
  const isAdmin = user?.role_code === 'admin'
  if (!isAdmin) return children
  return <FavoritesProvider>{children}</FavoritesProvider>
}

function App() {
  const { isAuthenticated, accounts } = useAuth()

  return (
    <ToastProvider>
      <AdminNotificationsBridge />
      <Routes>
        <Route path="/login" element={<LoginPage />} />

        {/* Channel room routes - full-screen, outside Layout */}
        <Route
          path="/channel/:channelId"
          element={isAuthenticated ? <ChannelRoomLayout /> : <LoginPage />}
        >
          <Route index element={<ChannelWaitingRoomPage />} />
          <Route path="work" element={<ChannelWorkPage />} />
        </Route>

        <Route path="/*" element={
          isAuthenticated ? (
            <MaybeFavoritesProvider>
            <Layout>
              <Routes>
                <Route path="/" element={<RootRedirect />} />
                <Route path="/dashboard" element={<UserDashboardPage />} />
                <Route path="/updates" element={<UpdatesPage />} />
                <Route path="/schedule/apply" element={<ScheduleApplyPage />} />
                <Route path="/schedule/history" element={<ScheduleHistoryPage />} />
                <Route element={<RequireRole roles={['admin', 'student']} />}>
                  <Route path="/education/training" element={<TrainingPage />} />
                  <Route path="/education/typing" element={<TypingPracticePage />} />
                </Route>
                <Route element={<RequireAdmin />}>
                  <Route path="/education/history" element={<EducationHistoryPage />} />
                  <Route path="/education/settings" element={<EducationSettingsPage />} />
                  <Route path="/users" element={<UserManagementPage />} />
                  <Route path="/users/:userId" element={<UserDetailPage />} />
                  <Route path="/channels" element={<ChannelManagementPage />} />
                  <Route path="/schedules" element={<ScheduleManagementPage />} />
                  <Route path="/caption-logs" element={<CaptionLogPage />} />
                  <Route path="/notification-logs" element={<NotificationLogs />} />
                  <Route path="/settlement" element={<SettlementManagementPage />} />
                  <Route path="/notices" element={<NoticeManagementPage />} />
                  <Route path="/settings" element={<Navigate to="/settings/codes" replace />} />
                  <Route path="/settings/codes" element={<SettingsPage />} />
                  <Route path="/settings/pricing" element={<PricingPage />} />
                  <Route path="/settings/ratings" element={<RatingPage />} />
                  <Route path="/settings/llm-endpoints" element={<LlmEndpointsPage />} />
                  <Route path="/settings/stt-endpoints" element={<SttEndpointsPage />} />
                  <Route path="/settings/prompts" element={<PromptsPage />} />
                  <Route path="/settings/ai-eval" element={<AiQualityEvalPage />} />
                  <Route path="/settings/notifications" element={<NotificationSettingsPage />} />
                  <Route path="/settings/agent-versions" element={<AgentVersionsPage />} />
                  <Route path="/settings/developer-test" element={<DeveloperTestPage />} />
                  {/* 이전 라우트 호환: /settings/prompt-sets → /settings/prompts (탭 안에 통합됨) */}
                  <Route path="/settings/prompt-sets" element={<Navigate to="/settings/prompts" replace />} />
                  <Route path="/programs" element={<ProgramPage />} />
                  <Route path="/programs/manual-input" element={<EmissionManualInputPage />} />
                  <Route path="/ai-playground" element={<AiPlaygroundPage />} />
                  <Route path="/monitoring" element={<WaitingRoomPage />} />
                  <Route path="/monitoring/:channelId" element={<WaitingRoomPage />} />
                </Route>
              </Routes>
            </Layout>
            </MaybeFavoritesProvider>
          ) : accounts.length > 0 ? (
            <AccountSelectPage />
          ) : (
            <LoginPage />
          )
        } />
      </Routes>
    </ToastProvider>
  )
}

export default App
