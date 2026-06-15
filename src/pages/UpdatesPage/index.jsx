import './styles.css'

/**
 * [프로토타입] 업데이트 내역
 *
 * 프로토타입에 반영된 변경 사항을 최신순으로 보여줍니다.
 * 새 작업을 반영했다면 아래 UPDATES 배열 맨 위에 한 줄 추가해 주세요.
 *
 * 예)
 * {
 *   date: '2026-06-16',          // 반영 날짜 (YYYY-MM-DD)
 *   author: '홍길동',            // 작성자
 *   title: '편성표 업로드 개선',  // 한 줄 요약
 *   description: '엑셀 업로드 시 ...', // 상세 설명 (생략 가능)
 * },
 */
const UPDATES = [
  {
    date: '2026-06-15',
    author: 'jybae',
    title: 'Updates 메뉴 추가',
    description:
      '사이드바에 Updates 메뉴를 추가하고, 프로토타입 변경 이력을 기록·확인할 수 있는 페이지를 만들었습니다.',
  },
  {
    date: '2026-06-15',
    author: 'jybae',
    title: 'GitHub Pages 배포 설정',
    description:
      'GitHub Actions 워크플로우로 자동 빌드·배포를 구성하고, HashRouter 전환 및 base 경로를 반영했습니다.',
  },
  {
    date: '2026-06-15',
    author: 'jybae',
    title: '프로토타입 최초 생성',
    description: 'webfos UI 프로토타입 초기 버전을 생성했습니다.',
  },
]

export default function UpdatesPage() {
  return (
    <div className="updates-page">
      <header className="updates-header">
        <h1>업데이트 내역</h1>
        <p>프로토타입에 반영된 변경 사항을 최신순으로 보여줍니다.</p>
      </header>

      <ul className="updates-list">
        {UPDATES.map((item, idx) => (
          <li key={idx} className="updates-item">
            <div className="updates-item-meta">
              <span className="updates-item-date">{item.date}</span>
              <span className="updates-item-author">{item.author}</span>
            </div>
            <div className="updates-item-body">
              <h2 className="updates-item-title">{item.title}</h2>
              {item.description && (
                <p className="updates-item-desc">{item.description}</p>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
