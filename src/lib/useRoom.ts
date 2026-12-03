import { onCleanup, onMount, createSignal } from 'solid-js'
import type { Profile, ChatMessage, FileChunk } from '../types'
import { createChat, type ChatController } from './chat'
import { generateRoomKey, exportKey, importKey, encryptBytes, decryptBytes, type CryptoKeyLike } from './crypto'
import { log } from './debug'
import { randomId } from './utils'
import {
  setPeers, setMessages,
  connStatus, setConnStatus, setSelfId, setSignaling, setWaitingLong, peers,
  addTransfer, updateTransfer, addReceived, pushToast, resetStore,
  setRole, setApprovalState, approvalState, pendingRequests, setPendingRequests,
} from '../store'

/** 文件分片大小（base64 字符数） */
const CHUNK_SIZE = 48000

export function useRoom(profile: () => Profile, isCreator: () => boolean) {
  const [controller, setController] = createSignal<ChatController | null>(null)
  const [roomKey, setRoomKey] = createSignal<CryptoKeyLike | null>(null)

  /** 原始文件字节缓存（用于发送者自己下载） */
  const originalBytesCache = new Map<string, Uint8Array>()
  /** 加密后的 base64 缓存（用于转发给其他对端） */
  const encB64Cache = new Map<string, string>()
  /** 接收中的文件分片缓冲 */
  const incomingChunks = new Map<string, { total: number; chunks: Map<number, string>; name: string; size: number; from: string }>()

  const leave = () => {
    controller()?.leave()
    resetStore()
  }

  onMount(() => {
    setConnStatus('connecting')
    setRole(isCreator() ? 'creator' : 'joiner')
    if (!isCreator()) setApprovalState('requesting')

    if (isCreator()) {
      generateRoomKey().then((k) => {
        setRoomKey(k)
        log.ok('crypto', '已生成房间密钥（创建者）')
      })
    }

    const ctrl = createChat(
      profile(),
      {
        onPeerJoin: (peer) => {
          // 加入者只在自己还没获批时请求加入。已获批的成员遇到新设备加入
          // 时不能再被打回"等待审批"，否则多设备顺序加入会互相顶掉。
          if (isCreator()) return
          const state = approvalState()
          if (state === 'approved' || state === 'denied') return
          ctrl.sendJoinRequest(peer.id)
          setApprovalState('requesting')
        },
        onPeerLeave: (peerId) => {
          setPeers((p) => {
            const next = { ...p }
            const name = next[peerId]?.name ?? '对端'
            delete next[peerId]
            if (Object.keys(next).length === 0) setConnStatus('connecting')
            setTimeout(() => pushToast(`${name} 已离开`, 'info'), 0)
            return next
          })
        },
        onProfile: (peer) => {
          setPeers((p) => {
            const prev = p[peer.id]
            const isFirst = !prev || prev.name === '…'
            const next = { ...p, [peer.id]: peer }
            // 仅当已实际获批（加入者侧）才提示已连接；房主侧审批前不提示，
            // 避免和"请求加入""正在连接"堆成一片。房主在批准时另有反馈。
            if (isFirst && !isCreator() && approvalState() === 'approved') {
              setTimeout(() => {
                pushToast(`${peer.name} 已连接`, 'success')
                setMessages((m) => [...m, systemMsg(peer.id, peer.name, peer.color, '已连接')])
              }, 0)
            }
            return next
          })
        },
        onMessage: (msg) => {
          setMessages((m) => [...m, { ...msg, self: msg.peerId === controller()?.selfId }])
          if (msg.kind === 'file' && msg.file && !msg.self) {
            pushToast(`${msg.name} 发送了文件`, 'info')
            addReceived({
              id: randomId(),
              fileId: msg.file.id,
              name: msg.file.name,
              size: msg.file.size,
              mime: msg.file.mime,
              from: msg.name,
              time: Date.now(),
            })
          }
        },
        onPeerHandshake: () => {
          setConnStatus('handshaking')
          // 房主侧不提示：紧接着会有可操作的"请求加入"，避免弹窗堆叠
          if (!isCreator()) pushToast('已发现对端，正在连接…', 'info')
        },
        onJoinError: () => {
          pushToast('连接失败', 'error')
          if (Object.keys(peers()).length === 0) setConnStatus('connecting')
        },
        onJoinRequest: (peerId, prof) => {
          // 只有房主审批加入请求，加入者之间不互发/互收，避免噪音和无效请求堆积
          if (!isCreator()) return
          setPendingRequests((reqs) => {
            if (reqs.some((r) => r.peerId === peerId)) return reqs
            return [...reqs, { peerId, name: prof.name, color: prof.color, time: Date.now() }]
          })
          pushToast(`${prof.name} 请求加入`, 'info')
        },
        onApproval: (_peerId, approved) => {
          if (approved) {
            setApprovalState('approved')
            setConnStatus('connected')
            pushToast('已批准加入', 'success')
          } else {
            setApprovalState('denied')
            pushToast('加入请求被拒绝', 'error')
            setTimeout(() => leave(), 1800)
          }
        },
        onRoomKey: (_peerId, keyB64) => {
          importKey(keyB64)
            .then((k) => {
              setRoomKey(k)
              log.ok('crypto', '已导入房间密钥（加入者）')
              pushToast('端到端加密已启用', 'success')
            })
            .catch((e) => log.error('crypto', '导入密钥失败', e))
        },
        onFileChunk: (peerId, chunk) => {
          let buf = incomingChunks.get(chunk.fileId)
          if (!buf) {
            buf = { total: chunk.total, chunks: new Map(), name: '', size: 0, from: peerId }
            incomingChunks.set(chunk.fileId, buf)
          }
          buf.chunks.set(chunk.index, chunk.data)
          if (buf.chunks.size === buf.total) {
            incomingChunks.delete(chunk.fileId)
            let assembled = ''
            for (let i = 0; i < buf.total; i++) assembled += buf.chunks.get(i) ?? ''
            handleReceivedFile(chunk.fileId, assembled, buf.name, buf.size, buf.from)
          }
        },
      },
      () => roomKey(),
    )

    setController(ctrl)
    setSelfId(ctrl.selfId)

    setMessages((m) => [...m, systemMsg('system', '系统', '#a1a1aa', `已加入房间 ${profile().room}`, true)])

    const sigTimer = setInterval(() => setSignaling(ctrl.getSignalingInfo()), 2000)
    setSignaling(ctrl.getSignalingInfo())
    const waitTimer = setTimeout(() => {
      if (Object.keys(peers()).length === 0) setWaitingLong(true)
    }, 18000)

    onCleanup(() => {
      clearInterval(sigTimer)
      clearTimeout(waitTimer)
    })
  })

  onCleanup(() => {
    controller()?.leave()
    resetStore()
  })

  function emitSelfMessage(msg: ChatMessage) {
    setMessages((m) => [...m, { ...msg, self: true }])
    controller()?.sendMessage(msg)
  }

  function handleSendText(text: string) {
    const t = text.trim()
    if (!t) return
    emitSelfMessage({
      id: randomId(),
      peerId: controller()?.selfId ?? 'me',
      name: profile().name,
      color: profile().color,
      kind: 'text',
      text: t,
      time: Date.now(),
    })
  }

  async function handleSendFile(file: File) {
    const tid = randomId()
    const fileId = randomId()
    addTransfer({ id: tid, name: file.name, size: file.size, dir: 'send', peerName: 'all', progress: 0, done: false, time: Date.now() })

    try {
      const rawBytes = new Uint8Array(await file.arrayBuffer())
      originalBytesCache.set(fileId, rawBytes)

      let encB64: string
      const key = roomKey()
      if (key) {
        encB64 = await encryptBytes(key, rawBytes)
        log.info('crypto', '文件已加密', { original: rawBytes.byteLength, encrypted: encB64.length })
      } else {
        encB64 = btoa(String.fromCharCode(...rawBytes))
      }
      encB64Cache.set(fileId, encB64)

      // 发送文件元数据消息
      emitSelfMessage({
        id: randomId(),
        peerId: controller()?.selfId ?? 'me',
        name: profile().name,
        color: profile().color,
        kind: 'file',
        file: { id: fileId, name: file.name, size: file.size, mime: file.type || 'application/octet-stream' },
        time: Date.now(),
      })

      // 分片发送加密数据
      const total = Math.ceil(encB64.length / CHUNK_SIZE)
      const peerIds = Object.keys(peers())
      for (let i = 0; i < total; i++) {
        const chunk: FileChunk = {
          fileId,
          index: i,
          total,
          data: encB64.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE),
        }
        for (const peerId of peerIds) {
          await controller()?.sendFileChunk(peerId, chunk)
        }
        updateTransfer(tid, { progress: (i + 1) / total })
      }

      updateTransfer(tid, { progress: 1, done: true })
      pushToast('文件发送完成', 'success')
    } catch (e) {
      console.error(e)
      updateTransfer(tid, { done: true })
      pushToast('文件发送失败', 'error')
    }
  }

  /** 接收方：收到完整文件数据后解密并触发下载 */
  async function handleReceivedFile(fileId: string, encB64: string, name: string, size: number, from: string) {
    const tid = randomId()
    addTransfer({ id: tid, name, size, dir: 'recv', peerName: from, progress: 0.9, done: false, time: Date.now() })

    try {
      let fileBytes: Uint8Array
      const key = roomKey()
      if (key) {
        fileBytes = await decryptBytes(key, encB64)
      } else {
        const binary = atob(encB64)
        fileBytes = new Uint8Array(binary.length)
        for (let i = 0; i < binary.length; i++) fileBytes[i] = binary.charCodeAt(i)
      }

      const blob = new Blob([fileBytes as BlobPart])
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = name
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 2000)
      updateTransfer(tid, { progress: 1, done: true })
      pushToast(`已保存 ${name}`, 'success')
    } catch (e) {
      console.error(e)
      updateTransfer(tid, { done: true })
      pushToast('文件接收失败', 'error')
    }
  }

  async function handleDownload(fileId: string, name: string, size: number, from: string) {
    // 发送者自己下载：直接从缓存取原始字节
    const origBytes = originalBytesCache.get(fileId)
    if (origBytes) {
      log.info('file', '从本地缓存下载', { fileId })
      const blob = new Blob([origBytes])
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = name
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 2000)
      pushToast(`已保存 ${name}`, 'success')
      return
    }

    // 接收方：文件已自动下载（handleReceivedFile 触发了），这里提示
    pushToast(`${name} 已自动保存`, 'info')
  }

  async function approveJoiner(peerId: string) {
    const req = pendingRequests().find((r) => r.peerId === peerId)
    if (!req) return
    controller()?.sendApproval(peerId, true)
    const key = roomKey()
    if (key) {
      try {
        const keyB64 = await exportKey(key)
        controller()?.sendRoomKey(peerId, keyB64)
      } catch (e) {
        log.error('crypto', '导出密钥失败', e)
      }
    }
    setPeers((p) => ({
      ...p,
      [peerId]: { id: peerId, name: req.name, color: req.color, joinedAt: Date.now() },
    }))
    setPendingRequests((reqs) => reqs.filter((r) => r.peerId !== peerId))
    setConnStatus('connected')
    pushToast(`已批准 ${req.name}`, 'success')
    setMessages((m) => [...m, systemMsg(peerId, req.name, req.color, '已加入房间')])

    // 给新加入者发送已有文件的缓存
    for (const [fileId, encB64] of encB64Cache.entries()) {
      const total = Math.ceil(encB64.length / CHUNK_SIZE)
      for (let i = 0; i < total; i++) {
        const chunk: FileChunk = {
          fileId,
          index: i,
          total,
          data: encB64.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE),
        }
        await controller()?.sendFileChunk(peerId, chunk)
      }
    }
  }

  function denyJoiner(peerId: string) {
    const req = pendingRequests().find((r) => r.peerId === peerId)
    controller()?.sendApproval(peerId, false)
    setPendingRequests((reqs) => reqs.filter((r) => r.peerId !== peerId))
    pushToast(`已拒绝 ${req?.name ?? '加入者'}`, 'info')
  }

  return {
    controller,
    leave,
    handleSendText,
    handleSendFile,
    handleDownload,
    approveJoiner,
    denyJoiner,
  }
}

function systemMsg(peerId: string, name: string, color: string, text: string, self = false): ChatMessage {
  return { id: randomId(), peerId, name, color, kind: 'text', text, time: Date.now(), self }
}
