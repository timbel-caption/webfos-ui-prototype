/**
 * WorkPage 레이아웃 localStorage 영속화 헬퍼.
 * Key: user-client-work-mosaic-v1
 * Value: { [channelId]: mosaicTree }  -- react-mosaic-component의 재귀 분할 트리 JSON
 */

const STORAGE_KEY = 'user-client-work-mosaic-v1'
const LEGACY_STORAGE_KEY = 'user-client-work-layout-v1'

// 구 react-grid-layout 기반 값 1회 정리 (무해한 cleanup).
try {
  localStorage.removeItem(LEGACY_STORAGE_KEY)
} catch {
  // ignore
}

function readAll() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function writeAll(all) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all))
  } catch {
    // quota 초과 등 — 무시
  }
}

const EXPECTED_LEAVES = ['self', 'other', 'final', 'source']

function collectLeaves(node, acc = new Set()) {
  if (!node) return acc
  if (typeof node === 'string') { acc.add(node); return acc }
  collectLeaves(node.first, acc)
  collectLeaves(node.second, acc)
  return acc
}

function ensureLeaves(tree) {
  if (!tree) return tree
  const present = collectLeaves(tree)
  const missing = EXPECTED_LEAVES.filter(l => !present.has(l))
  let next = tree
  for (const leaf of missing) {
    // 루트 좌측(30%)에 보강 — 사용자가 원하면 드래그로 이동 가능.
    next = { direction: 'row', first: leaf, second: next, splitPercentage: 30 }
  }
  return next
}

export function loadLayout(channelId) {
  if (!channelId) return null
  const raw = readAll()[channelId]
  if (!raw) return null
  return ensureLeaves(raw)
}

export function saveLayout(channelId, tree) {
  if (!channelId) return
  const all = readAll()
  all[channelId] = tree
  writeAll(all)
}

export function resetLayout(channelId) {
  if (!channelId) return
  const all = readAll()
  delete all[channelId]
  writeAll(all)
}
