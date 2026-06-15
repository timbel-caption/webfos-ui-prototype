import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'

// 기획자용 프로토타입 빌드 설정.
// - 백엔드가 없으므로 dev proxy 를 제거한다. (모든 /api 요청은 src/mocks/fetchMock.js 가 가로챈다)
// - socket.io-client 를 no-op 스텁으로 alias 하여 소켓 무한 재연결을 막는다.
// - 원본 client(30031) 와 충돌하지 않도록 포트를 30032 로 둔다.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      'socket.io-client': fileURLToPath(new URL('./src/mocks/socketMock.js', import.meta.url)),
    },
  },
  server: {
    host: '::',
    port: parseInt(process.env.PORT || '30032'),
  },
})
