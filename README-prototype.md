# Webfos 화면 기획용 프로토타입 (client-prototype)

`client` 프로젝트를 복사해 **백엔드/API 없이 모든 화면을 둘러볼 수 있도록** 만든 프로토타입입니다.
모든 `/api` 요청은 목(mock) 데이터로 응답하고, 로그인 없이 **관리자 권한으로 자동 진입**합니다.

## 실행 방법

### 방법 A — 정적 산출물 (전달용, 권장)
```powershell
npm install
npm run build      # dist/ 생성
npm run preview    # http://localhost:30032 (또는 표시되는 주소)
```
`dist/` 폴더를 그대로 정적 호스팅/사내 서버에 올려도 됩니다. (SPA이므로 새로고침 404가 나면 호스팅에 `index.html` history fallback 설정)

### 방법 B — 개발 서버
```powershell
npm install
npm run dev        # http://localhost:30032
```

## 동작 원리 (요약)
- `src/mocks/fetchMock.js` — 글로벌 `fetch`를 가로채 URL별 fixture JSON 반환. (편집의 99%는 여기)
- `src/mocks/fixtures/*.js` — 채널/사용자/스케줄/정산/설정 등 도메인별 더미 데이터.
- `src/mocks/socketMock.js` — `socket.io-client`를 no-op으로 대체 (실시간 연결 시도 안 함).
- `src/main.jsx` — 최상단에서 fetchMock import + 가짜 admin 계정 시드.
- 그 외 `pages/`·`components/`·`hooks/`·`contexts/`·`services/`·`api/`는 **원본 client 그대로** (무수정).

## 알려진 한계 (실제 동작 아님)
- **영상/오디오 재생 불가**: 채널 작업 화면의 HLS/FFmpeg는 실제 스트림이 없어 재생되지 않음 (UI는 정상).
- **실시간 변화 없음**: 참가자 입퇴장, 실시간 모니터링 갱신 등은 정지 상태.
- **폼 저장은 일시적**: 추가/수정은 화면상 성공처럼 보이나 새로고침하면 초기화됨.

## 데이터 보강하기
특정 화면이 비어 보이면 해당 엔드포인트 fixture를 채우면 됩니다.
1. 브라우저 콘솔에서 `[fetchMock] 미정의 GET ...` 경고로 누락된 엔드포인트 확인.
2. `src/mocks/fixtures/`에 데이터 추가 후 `src/mocks/fetchMock.js`의 `ROUTES`에 한 줄 추가.

## 원본(client)이 바뀌었을 때 재동기화
편집된 파일은 `src/main.jsx`, `vite.config.js` 2개뿐이고 목은 `src/mocks/`에 격리되어 있습니다.
원본 `client/src`를 `client-prototype/src`로 덮어쓴 뒤, 위 2개 파일의 변경분(fetchMock import 1줄 + 계정 시드 / socket alias·proxy 제거)만 다시 적용하면 됩니다.
