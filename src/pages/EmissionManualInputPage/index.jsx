import IntegratedEditor from './IntegratedEditor'
import './styles.css'

// 송출 데이터 수동 입력 — 개발자 테스트 [통합] 탭과 동일한 위저드(독립 복사본).
function EmissionManualInputPage() {
  return (
    <div className="developer-test-page">
      <header className="developer-test-header">
        <div className="developer-test-title">
          <span className="developer-test-breadcrumb">프로그램 관리</span>
          <h1>송출 데이터 수동 입력</h1>
        </div>
      </header>

      <IntegratedEditor />
    </div>
  )
}

export default EmissionManualInputPage
