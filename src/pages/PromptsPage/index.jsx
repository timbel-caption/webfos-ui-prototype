import { useState } from 'react'
import PromptsLibraryTab from './PromptsLibraryTab'
import PromptSetsTab from './PromptSetsTab'
import './styles.css'

// [설정] → [Prompts] 컨테이너.
// 내부 탭 두 개로 라이브러리(개별 prompt 관리)와 셋(role 별 프로파일 번들) 을 함께 노출.
function PromptsPage() {
  const [tab, setTab] = useState('library') // 'library' | 'sets'

  return (
    <div className="prompts-page">
      <div className="prompts-header">
        <div className="prompts-title">
          <span className="prompts-breadcrumb">설정</span>
          <h1>Prompts</h1>
        </div>
      </div>

      <div className="prompts-tabs">
        <button
          type="button"
          className={`prompts-tab-btn${tab === 'library' ? ' active' : ''}`}
          onClick={() => setTab('library')}
        >라이브러리</button>
        <button
          type="button"
          className={`prompts-tab-btn${tab === 'sets' ? ' active' : ''}`}
          onClick={() => setTab('sets')}
        >셋</button>
      </div>

      {tab === 'library' ? <PromptsLibraryTab /> : <PromptSetsTab />}
    </div>
  )
}

export default PromptsPage
