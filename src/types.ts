export interface PeerInfo {
  id: string
  name: string
  color: string
  joinedAt: number
}

export interface FileMeta {
  id: string
  name: string
  size: number
  mime: string
}

export type MessageKind = 'text' | 'file' | 'system'

export interface ChatMessage {
  id: string
  peerId: string
  name: string
  color: string
  kind: MessageKind
  text?: string
  file?: FileMeta
  time: number
  self?: boolean
}

export interface Profile {
  name: string
  color: string
  room: string
  roomName: string
}

export type ConnStatus = 'disconnected' | 'connecting' | 'handshaking' | 'connected'

export type Tab = 'files' | 'chat'

export interface Toast {
  id: string
  text: string
  kind: 'info' | 'success' | 'error'
  count: number
}

export interface Transfer {
  id: string
  name: string
  size: number
  dir: 'send' | 'recv'
  peerName: string
  progress: number
  done: boolean
  time: number
}

export interface ReceivedFile {
  id: string
  fileId: string
  name: string
  size: number
  mime: string
  from: string
  time: number
}

export interface WireMessage {
  id: string
  name: string
  color: string
  kind: MessageKind
  text?: string
  file?: FileMeta
  time: number
}

export interface WireProfile {
  name: string
  color: string
}

/** WebSocket 文件分片数据 */
export interface FileChunk {
  fileId: string
  index: number
  total: number
  data: string
}
