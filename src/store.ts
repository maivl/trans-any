import { createSignal } from 'solid-js'
import type {
  PeerInfo,
  ChatMessage,
  Toast,
  Transfer,
  ReceivedFile,
  Tab,
  ConnStatus,
} from './types'

/** 全局响应式 store（基于 Solid signals） */

export const [peers, setPeers] = createSignal<Record<string, PeerInfo>>({})
export const [messages, setMessages] = createSignal<ChatMessage[]>([])
export const [connStatus, setConnStatus] = createSignal<ConnStatus>('connecting')
export const [selfId, setSelfId] = createSignal<string>('')

export const [signaling, setSignaling] = createSignal<{ open: number; total: number }>({ open: 0, total: 0 })
export const [waitingLong, setWaitingLong] = createSignal(false)

export const [tab, setTab] = createSignal<Tab>('chat')

export type Role = 'creator' | 'joiner'
export const [role, setRole] = createSignal<Role>('creator')

export type ApprovalState = 'requesting' | 'approved' | 'denied'
export const [approvalState, setApprovalState] = createSignal<ApprovalState | null>(null)

export interface PendingRequest { peerId: string; name: string; color: string; time: number }
export const [pendingRequests, setPendingRequests] = createSignal<PendingRequest[]>([])

export const [transfers, setTransfers] = createSignal<Transfer[]>([])
export const [received, setReceived] = createSignal<ReceivedFile[]>([])

export const [toasts, setToasts] = createSignal<Toast[]>([])

const toastTimers = new Map<string, ReturnType<typeof setTimeout>>()

export function pushToast(text: string, kind: Toast['kind'] = 'info') {
  const key = `${kind}::${text}`

  setToasts((t) => {
    const existing = t.find((x) => `${x.kind}::${x.text}` === key)
    if (existing) {
      const oldTimer = toastTimers.get(existing.id)
      if (oldTimer) clearTimeout(oldTimer)
      const newTimer = setTimeout(() => {
        setToasts((t2) => t2.filter((x) => x.id !== existing.id))
        toastTimers.delete(existing.id)
      }, 3600)
      toastTimers.set(existing.id, newTimer)
      return t.map((x) => (x.id === existing.id ? { ...x, count: x.count + 1 } : x))
    }

    const id = Math.random().toString(36).slice(2)
    const timer = setTimeout(() => {
      setToasts((t2) => t2.filter((x) => x.id !== id))
      toastTimers.delete(id)
    }, 3600)
    toastTimers.set(id, timer)
    return [...t, { id, text, kind, count: 1 }]
  })
}

export function addTransfer(t: Transfer) {
  setTransfers((s) => [t, ...s])
}

export function updateTransfer(id: string, patch: Partial<Transfer>) {
  setTransfers((s) => s.map((t) => (t.id === id ? { ...t, ...patch } : t)))
}

export function addReceived(f: ReceivedFile) {
  setReceived((s) => [f, ...s])
}

export function resetStore() {
  setPeers({})
  setMessages([])
  setConnStatus('connecting')
  setSignaling({ open: 0, total: 0 })
  setWaitingLong(false)
  setRole('creator')
  setApprovalState(null)
  setPendingRequests([])
  setTransfers([])
  setReceived([])
  setTab('chat')
}
