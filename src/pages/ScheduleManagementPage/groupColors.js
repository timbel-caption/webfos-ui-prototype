// 편성 그룹 식별용 색상 팔레트(24색).
// 그룹(parent_id)이 목록에 처음 등장하는 순서대로 색을 부여한다.
// 왼쪽 색 띠로 사용되므로 서로 구분되는 선명한 색조로 구성.
export const GROUP_COLORS = [
  '#e6194b', '#3cb44b', '#4363d8', '#f58231',
  '#911eb4', '#46f0f0', '#f032e6', '#bcf60c',
  '#fabebe', '#008080', '#e6beff', '#9a6324',
  '#800000', '#aaffc3', '#808000', '#ffd8b1',
  '#000075', '#808080', '#ff6b6b', '#1abc9c',
  '#2ecc71', '#e67e22', '#8e44ad', '#16a085',
]

/**
 * 행 배열에서 parent_id 가 처음 등장하는 순서대로 색을 매핑.
 * @returns {Map<string, string>} parent_id -> hex color
 */
export function buildGroupColorMap(rows) {
  const map = new Map()
  let i = 0
  for (const r of rows) {
    if (r.parent_id && !map.has(r.parent_id)) {
      map.set(r.parent_id, GROUP_COLORS[i % GROUP_COLORS.length])
      i++
    }
  }
  return map
}
