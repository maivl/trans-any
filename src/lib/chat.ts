import { joinRelayRoom } from './relay-room'
import type { PeerInfo, ChatMessage, WireMessage, WireProfile, Profile, FileChunk } from '../types'
import { colorFromId, randomId } from './utils'
import { log } from './debug'
import { encryptText, decryptText, type CryptoKeyLike } from './crypto'

type RoomHandle = ReturnType<typeof joinRelayRoom>

export interface SignalingInfo {
  open: number
  total: number
}

export interface ChatController {
  room: RoomHandle
  selfId: string
  announceProfile: (to?: string) => void
  sendMessage: (m: ChatMessage) => void
  getSignalingInfo: () => SignalingInfo
  sendJoinRequest: (to: string) => void
  sendApproval: (peerId: string, approved: boolean) => void
  sendRoomKey: (peerId: string, keyB64: string) => void
  sendFileChunk: (to: string, chunk: FileChunk) => Promise<void>
  leave: () => void
}

export interface ChatHandlers {
  onPeerJoin: (peer: PeerInfo) => void
  onPeerLeave: (peerId: string) => void
  onProfile: (peer: PeerInfo) => void
  onMessage: (msg: ChatMessage) => void
  onPeerHandshake?: (peerId: string) => void
  onJoinError?: (details: { error: string; peerId: string }) => void
  onJoinRequest?: (peerId: string, profile: WireProfile) => void
  onApproval?: (peerId: string, approved: boolean) => void
  onRoomKey?: (peerId: string, keyB64: string) => void
  onFileChunk?: (peerId: string, chunk: FileChunk) => void
}

const APP_ID = 'zai-trystero-p2p-chat-v2'

export const DEFAULT_RELAY_URLS = [
  'wss://signaling.fynut.com',
]

const SETTINGS_KEY = 'fybeam-settings'

export interface SavedSettings {
  relays: string[]
}

export function loadSettings(): SavedSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      let relays = parsed.relays?.length ? parsed.relays : DEFAULT_RELAY_URLS
      // 迁移：替换被污染的 workers.dev 地址
      relays = relays.map((url: string) =>
        url.includes('workers.dev') ? DEFAULT_RELAY_URLS[0] : url
      )
      relays = [...new Set(relays)]
      const settings = { relays }
      if (JSON.stringify(parsed) !== JSON.stringify(settings)) {
        try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)) } catch {}
      }
      return settings
    }
  } catch { /* ignore */ }
  return { relays: DEFAULT_RELAY_URLS }
}

export function saveSettings(relays: string[]) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ relays }))
  } catch { /* ignore */ }
}

export function createChat(
  profile: Profile,
  handlers: ChatHandlers,
  getRoomKey?: () => CryptoKeyLike | null,
): ChatController {
  const selfId = randomId()
  const roomKey = () => (getRoomKey ? getRoomKey() : null)
  const settings = loadSettings()
  const config = {
    appId: APP_ID,
    relayConfig: { urls: settings.relays },
  }

  log.info('chat', '加入房间', { room: profile.room, name: profile.name, relays: settings.relays.length })

  const callbacks = {
    onPeerHandshake: (peerId: string) => {
      log.ok('handshake', '通过中继发现对端', { peerId })
      handlers.onPeerHandshake?.(peerId)
    },
    onJoinError: (details: { error: string; peerId: string }) => {
      log.error('handshake', '连接错误', details)
      handlers.onJoinError?.({ error: details.error, peerId: details.peerId })
    },
  }

  const room = joinRelayRoom(config, profile.room, callbacks)

  const profileAction = room.makeAction<WireProfile>('profile')
  const msgAction = room.makeAction<WireMessage>('msg')
  const joinReqAction = room.makeAction<WireProfile>('join-request')
  const approvalAction = room.makeAction<{ approved: boolean }>('approval')
  const keyAction = room.makeAction<{ key: string }>('room-key')
  const fileChunkAction = room.makeAction<FileChunk>('file-chunk')

  const announceProfile = (to?: string) => {
    profileAction
      .send({ name: profile.name, color: profile.color }, to ? { target: to } : undefined)
      .then(() => log.ok('profile', '已广播', to ? { to } : 'broadcast'))
      .catch((e) => log.error('profile', '广播失败', e))
  }

  const sendMessage = async (m: ChatMessage) => {
    let encText = m.text
    let encFile = m.file
    if (roomKey()) {
      try {
        if (m.text) encText = await encryptText(roomKey(), m.text)
        if (m.file) {
          const encId = await encryptText(roomKey(), m.file.id)
          encFile = { ...m.file, id: encId }
        }
      } catch (e) {
        log.error('crypto', '加密失败，发送明文', e)
      }
    }
    const wire: WireMessage = {
      id: m.id,
      name: m.name,
      color: m.color,
      kind: m.kind,
      text: encText,
      file: encFile,
      time: m.time,
    }
    msgAction.send(wire).catch((e) => log.error('msg', '发送失败', e))
  }

  room.onPeerJoin = (peerId: string) => {
    log.ok('presence', '对端加入', { peerId })
    announceProfile(peerId)
    handlers.onPeerJoin({
      id: peerId,
      name: '…',
      color: colorFromId(peerId),
      joinedAt: Date.now(),
    })
  }

  room.onPeerLeave = (peerId: string) => {
    log.warn('presence', '对端离开', { peerId })
    handlers.onPeerLeave(peerId)
  }

  profileAction.onMessage = (data, context) => {
    handlers.onProfile({
      id: context.peerId,
      name: data.name || '匿名',
      color: data.color || colorFromId(context.peerId),
      joinedAt: Date.now(),
    })
  }

  msgAction.onMessage = async (data, context) => {
    let text = data.text
    let file = data.file
    if (roomKey()) {
      try {
        if (data.text) text = await decryptText(roomKey(), data.text)
        if (data.file) {
          const decId = await decryptText(roomKey(), data.file.id)
          file = { ...data.file, id: decId }
        }
      } catch (e) {
        log.error('crypto', '解密失败', e)
      }
    }
    handlers.onMessage({
      id: data.id,
      peerId: context.peerId,
      name: data.name,
      color: data.color,
      kind: data.kind,
      text,
      file,
      time: data.time,
    })
  }

  keyAction.onMessage = (data, context) => {
    log.ok('crypto', '收到房间密钥', { from: context.peerId })
    handlers.onRoomKey?.(context.peerId, data.key)
  }

  fileChunkAction.onMessage = (data, context) => {
    handlers.onFileChunk?.(context.peerId, data)
  }

  joinReqAction.onMessage = (data, context) => {
    log.info('approval', '收到加入请求', { from: context.peerId, name: data.name })
    handlers.onJoinRequest?.(context.peerId, data)
  }

  approvalAction.onMessage = (data, context) => {
    log.info('approval', '收到审批结果', { from: context.peerId, approved: data.approved })
    handlers.onApproval?.(context.peerId, data.approved)
  }

  const sendJoinRequest = (to: string) => {
    joinReqAction.send({ name: profile.name, color: profile.color }, { target: to }).catch((e) => log.error('approval', '发送加入请求失败', e))
  }
  const sendApproval = (peerId: string, approved: boolean) => {
    approvalAction.send({ approved }, { target: peerId }).catch((e) => log.error('approval', '发送审批结果失败', e))
  }
  const sendRoomKey = (peerId: string, keyB64: string) => {
    keyAction.send({ key: keyB64 }, { target: peerId }).catch((e) => log.error('crypto', '发送密钥失败', e))
  }
  const sendFileChunk = async (to: string, chunk: FileChunk) => {
    try {
      await fileChunkAction.send(chunk, { target: to })
    } catch (e) {
      log.error('file', '分片发送失败', e)
    }
  }

  const leave = () => {
    log.info('chat', '离开房间')
    try { void room.leave() } catch { /* ignore */ }
  }

  const getSignalingInfo = (): SignalingInfo => {
    return { open: 1, total: 1 }
  }

  announceProfile()
  log.ok('chat', '已加入房间', { selfId, room: profile.room })

  return {
    room,
    selfId,
    announceProfile,
    sendMessage,
    getSignalingInfo,
    sendJoinRequest,
    sendApproval,
    sendRoomKey,
    sendFileChunk,
    leave,
  }
}
