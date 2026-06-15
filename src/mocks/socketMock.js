// socket.io-client no-op 스텁 (프로토타입 전용).
// vite.config.js 의 resolve.alias 가 'socket.io-client' import 를 이 파일로 연결한다.
// 백엔드/소켓 서버가 없으므로 연결을 시도하지 않고, 어떤 이벤트도 발생시키지 않는다.
// 원본 코드의 socket.on(...)/emit(...)/disconnect() 호출이 에러 없이 무시되도록 한다.

function createMockSocket() {
  const socket = {
    connected: false,
    disconnected: true,
    id: undefined,
    // 이벤트 리스너 등록류 — 체이닝을 위해 자기 자신 반환
    on() { return socket },
    once() { return socket },
    off() { return socket },
    removeListener() { return socket },
    removeAllListeners() { return socket },
    // 송신류 — no-op
    emit() { return socket },
    send() { return socket },
    // 연결 제어 — no-op
    connect() { return socket },
    open() { return socket },
    disconnect() { return socket },
    close() { return socket },
    // socket.io 매니저(socket.io.on(...)) 접근 호환
    io: {
      on() {},
      off() {},
      once() {},
    },
  }
  return socket
}

export function io() {
  return createMockSocket()
}

// 일부 코드가 Manager/Socket 를 직접 import 할 수 있어 더미로 노출
export class Manager {}
export class Socket {}

export default io
