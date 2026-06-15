import { useState } from 'react'
import NoticesTab from './NoticesTab'
import WorkGuidesTab from './WorkGuidesTab'
import BulletinsTab from './BulletinsTab'
import './styles.css'

function NoticeManagementPage() {
  const [tab, setTab] = useState('notices') // 'notices' | 'guides' | 'bulletins'

  return (
    <div className="notice-page">
      <div className="notice-header">
        <div className="notice-title">
          <h1>게시판 관리</h1>
        </div>
      </div>

      <div className="notice-tabs">
        <button
          type="button"
          className={`notice-tab-btn${tab === 'notices' ? ' active' : ''}`}
          onClick={() => setTab('notices')}
        >공지사항</button>
        <button
          type="button"
          className={`notice-tab-btn${tab === 'guides' ? ' active' : ''}`}
          onClick={() => setTab('guides')}
        >업무 가이드</button>
        <button
          type="button"
          className={`notice-tab-btn${tab === 'bulletins' ? ' active' : ''}`}
          onClick={() => setTab('bulletins')}
        >전달 사항</button>
      </div>

      {tab === 'notices' && <NoticesTab />}
      {tab === 'guides' && <WorkGuidesTab />}
      {tab === 'bulletins' && <BulletinsTab />}
    </div>
  )
}

export default NoticeManagementPage
