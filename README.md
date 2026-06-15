# client

실시간 방송 협업 자막 시스템의 통합 클라이언트 (React 19 + Vite). 관리자와 작업자 기능을 모두 포함합니다.

## 포트

| 포트  | 환경 | 비고          |
|-------|------|---------------|
| 30030 | Docker (dev / prod) | nginx 정적 서빙 |
| 30031 | 로컬 (npm run dev)   | vite dev server (hot reload) |

## 환경 파일

| 파일 | 용도 |
|------|------|
| `.env.local`       | Docker 없이 `npm run dev` 로 띄울 때 (hot reload 용 로컬 개발) |
| `.env.development` | Docker — dev k8s 클러스터 환경을 모사 |
| `.env.production`  | Docker — prod k8s 클러스터 환경 |

**dev ↔ prod Docker 빌드/이미지는 동일**합니다. 차이는 env 변수뿐.

## 로컬 개발 (Docker 없이, hot reload)

```bash
npm install
npm run dev   # http://localhost:30031 (.env.local 로드)
```

API 가 `http://localhost:30010` 에서 동작해야 합니다 (`server` 참고).

## Docker (dev 환경)

`infra` → `server` 순서로 먼저 띄워 `webfos-net` 네트워크와 `server` 컨테이너가 떠 있어야 합니다.

```bash
docker compose --env-file .env.development up
# http://localhost:30030
```

## Docker (prod 환경)

```bash
docker compose --env-file .env.production up -d
# http://localhost:30030
```
