/** 通用工具函数 */

const PALETTE = [
  '#0ea5e9', '#f43f5e', '#f59e0b', '#8b5cf6', '#10b981',
  '#ec4899', '#14b8a6', '#6366f1', '#eab308', '#06b6d4',
]

const ROOM_WORDS_A = [
  '森林', '海洋', '琥珀', '绯红', '丝绒', '北境', '静谧', '银光',
  '月华', '星火', '钴蓝', '金黄', '隐秘', '远方', '明亮', '寂静',
  '旷野', '珊瑚', '玄黑', '极光',
]
const ROOM_WORDS_B = [
  '星辰', '潮汐', '林间', '草原', '回声', '火花', '漂流', '幽谷',
  '霜雪', '微光', '松柏', '杉木', '波浪', '山峰', '原野', '珊瑚礁',
  '云雀', '海湾', '薄雾', '彼岸',
]

const NAME_POOL = [
  '猎鹰', '枫叶', '新星', '河流', '智者', '鹪鹩', '玄石', '流光',
  '像素', '石英', '靛蓝', '榛果', '钴蓝', '杜松', '回音', '长庚',
  ' atlas', '荆棘', '杉木', '沙丘', '蕨叶', '闪光', '港湾', '鸢尾',
]

export function randomId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID()
  }
  return Math.random().toString(36).slice(2) + Date.now().toString(36)
}

export function randomRoomCode(): string {
  const alphabet = 'abcdefghijkmnpqrstuvwxyz23456789'
  let out = ''
  for (let i = 0; i < 6; i++) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)]
  }
  return out
}

export function randomRoomName(): string {
  const a = ROOM_WORDS_A[Math.floor(Math.random() * ROOM_WORDS_A.length)]
  const b = ROOM_WORDS_B[Math.floor(Math.random() * ROOM_WORDS_B.length)]
  return `${a}${b}`
}

export function randomName(): string {
  const base = NAME_POOL[Math.floor(Math.random() * NAME_POOL.length)]
  const suffix = Math.floor(Math.random() * 90 + 10)
  return `${base}${suffix}`
}

export function colorFromId(id: string): string {
  let h = 0
  for (let i = 0; i < id.length; i++) {
    h = (h * 31 + id.charCodeAt(i)) >>> 0
  }
  return PALETTE[h % PALETTE.length]
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let v = bytes / 1024
  let i = 0
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i++
  }
  return `${v.toFixed(v < 10 ? 1 : 0)} ${units[i]}`
}

export function formatTime(ts: number): string {
  const d = new Date(ts)
  const hh = d.getHours().toString().padStart(2, '0')
  const mm = d.getMinutes().toString().padStart(2, '0')
  return `${hh}:${mm}`
}

export function fileIconKey(mime: string): string {
  if (mime.startsWith('image/')) return 'image'
  if (mime.startsWith('video/')) return 'film'
  if (mime.startsWith('audio/')) return 'music'
  if (mime.includes('pdf')) return 'pdf'
  if (mime.includes('zip') || mime.includes('compressed')) return 'archive'
  return 'doc'
}
