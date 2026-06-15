// 사용자 더미 데이터 (프로토타입 전용)

const ROLES = ['admin', 'worker', 'reviewer', 'student']
const GRADES = ['A', 'B', 'C', null]
const NAMES = [
  '김민준', '이서연', '박도윤', '최지우', '정하준', '강서현', '조유나', '윤지호',
  '임수아', '한예준', '오하은', '서지민', '신아린', '권은우', '황시우', '안채원',
  '송지안', '전다은', '홍준서', '문가은', '양건우', '배수빈', '백시현', '유주원',
  '남궁민', '제갈량', '선우진', '독고탁', '사공혁', '남도일',
]

export const USERS = NAMES.map((name, i) => {
  const role = ROLES[i % ROLES.length]
  return {
    id: `user-${String(i + 1).padStart(3, '0')}`,
    login_id: `user${String(i + 1).padStart(3, '0')}`,
    name,
    role_code: role,
    application_grade: role === 'worker' ? GRADES[i % GRADES.length] : null,
    email: `user${i + 1}@example.com`,
    phone: `010-${String(1000 + i).padStart(4, '0')}-${String(2000 + i * 7 % 9000).padStart(4, '0')}`,
    is_active: i % 9 !== 0,
    last_login_at: `2026-06-${String((i % 11) + 1).padStart(2, '0')}T09:${String((i * 7) % 60).padStart(2, '0')}:00Z`,
    created_at: `2025-${String((i % 12) + 1).padStart(2, '0')}-15T10:00:00Z`,
  }
})

// 첫 번째 admin 을 로그인 사용자(가짜)로 사용
export const ADMIN_USER = {
  id: 'admin-1',
  login_id: 'planner',
  name: '기획용 관리자',
  role_code: 'admin',
  application_grade: null,
  email: 'planner@example.com',
  phone: '010-0000-0000',
  is_active: true,
  last_login_at: '2026-06-11T09:00:00Z',
  created_at: '2025-01-01T00:00:00Z',
}
