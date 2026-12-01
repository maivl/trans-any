/**
 * WebSocket-relay room — replaces trystero's WebRTC data channel with
 * a pure WebSocket relay through the Cloudflare Durable Object.
 *
 * Same API surface as trystero's joinRoom:
 *   const room = joinRelayRoom(config, roomId, callbacks)
 *   const action = room.makeAction<T>(type)
 *   action.send(data, { target })   // send to one peer or broadcast
 *   action.onMessage = (data, peerId) => { ... }
 *   room.onPeerJoin = (peerId) => { ... }
 *   room.onPeerLeave = (peerId) => { ... }
 *   room.leave()
 *
 * Why: WebRTC requires ICE/TURN for NAT traversal. Without a TURN server,
 * peers on different networks can't connect. WebSocket relay works through
 * any firewall/NAT because it's just a WebSocket connection to Cloudflare.
 *
 * Protocol (reuses the existing trystero ws-relay protocol):
 *   - Root topic: `${appId}:${roomId}` — peer announcements
 *   - Peer topic: `${appId}:${roomId}:${peerId}` — targeted data
 *   - subscribe/publish on the existing WebSocket relay
 */

import { selfId as trysteroSelfId } from '@trystero-p2p/ws-relay'

export { trysteroSelfId as selfId }

export type RelayConfig = {
  appId: string
  relayConfig: { urls: string[] }
}

export type JoinCallbacks = {
  onPeerHandshake?: (peerId: string) => void
  onJoinError?: (details: { error: string; peerId: string }) => void
}

type ActionHandler<T> = (data: T, peerId: string) => void

interface Action<T> {
  send: (data: T, opts?: { target?: string }) => Promise<void>
  onMessage: ActionHandler<T> | null
}

interface RoomHandle {
  makeAction: <T>(type: string) => Action<T>
  onPeerJoin: ((peerId: string) => void) | null
  onPeerLeave: ((peerId: string) => void) | null
  onPeerStream: ((stream: MediaStream, peerId: string) => void) | null
  leave: () => void
}

const log = {
  info: (...args: any[]) => console.log('%c[relay-room]', 'color:#3b82f6', ...args),
  ok: (...args: any[]) => console.log('%c[relay-room]', 'color:#10b981', ...args),
  warn: (...args: any[]) => console.log('%c[relay-room]', 'color:#f59e0b', ...args),
  error: (...args: any[]) => console.log('%c[relay-room]', 'color:#ef4444', ...args),
}

/** Join a relay room using pure WebSocket (no WebRTC). */
export function joinRelayRoom(
  config: RelayConfig,
  roomId: string,
  callbacks?: JoinCallbacks,
): RoomHandle {
  const selfId = trysteroSelfId
  const appId = config.appId
  const relayUrls = config.relayConfig.urls

  // Topics
  const rootTopic = `${appId}:${roomId}`
  const selfTopic = `${appId}:${roomId}:${selfId}`

  // Connected peers
  const peers = new Map<string, boolean>()

  // Action handlers: actionType → { handler }
  const actionHandlers = new Map<string, { handler: ActionHandler<any> | null }>()

  // WebSocket connections
  const sockets: WebSocket[] = []
  const subscribedTopics = new Set<string>()

  // Callbacks
  let _onPeerJoin: ((peerId: string) => void) | null = null
  let _onPeerLeave: ((peerId: string) => void) | null = null

  /** Send JSON to all relay sockets. */
  const sendToRelays = (msg: object) => {
    const text = JSON.stringify(msg)
    for (const ws of sockets) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(text)
      }
    }
  }

  /** Subscribe to a topic. */
  const subscribe = (topic: string) => {
    if (subscribedTopics.has(topic)) return
    subscribedTopics.add(topic)
    sendToRelays({ type: 'subscribe', topic })
  }

  /** Publish to a topic. */
  const publish = (topic: string, payload: any) => {
    sendToRelays({ type: 'publish', topic, payload })
  }

  /** Handle incoming relay message. */
  const handleRelayMessage = (topic: string, payload: any) => {
    // Root topic: peer announcement
    if (topic === rootTopic && payload?.peerId && payload.peerId !== selfId) {
      const peerId = payload.peerId

      if (payload.leaving) {
        if (peers.has(peerId)) {
          peers.delete(peerId)
          log.warn('peer leave', { peerId })
          _onPeerLeave?.(peerId)
        }
        return
      }

      if (!peers.has(peerId)) {
        peers.set(peerId, true)
        log.ok('peer discovered', { peerId })
        // Re-announce ourselves immediately so the new peer sees us
        announce()
        callbacks?.onPeerHandshake?.(peerId)
        _onPeerJoin?.(peerId)
      }
      return
    }

    // Self topic: targeted data message
    if (topic === selfTopic) {
      if (payload?.action && payload?.from) {
        const entry = actionHandlers.get(payload.action)
        if (entry?.handler) {
          entry.handler(payload.data, payload.from)
        }
      }
      return
    }
  }

  /** Announce ourselves. */
  const announce = () => {
    publish(rootTopic, { peerId: selfId })
  }

  // Connect to relays
  for (const url of relayUrls) {
    try {
      const ws = new WebSocket(url)
      sockets.push(ws)

      ws.onopen = () => {
        log.ok('relay connected', { url })
        subscribe(rootTopic)
        subscribe(selfTopic)
        announce()
      }

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data)
          if (msg?.topic && msg?.payload !== undefined) {
            handleRelayMessage(msg.topic, msg.payload)
          }
        } catch {
          // ignore
        }
      }

      ws.onerror = () => {
        log.error('relay error', { url })
      }

      ws.onclose = () => {
        log.warn('relay disconnected', { url })
      }
    } catch (e) {
      log.error('relay connect failed', { url, error: e })
    }
  }

  // Re-announce for late joiners
  const announceInterval = setInterval(announce, 5000)

  const room: RoomHandle = {
    makeAction: <T>(actionType: string): Action<T> => {
      const entry = { handler: null as ActionHandler<T> | null }
      actionHandlers.set(actionType, entry as any)

      const action: Action<T> = {
        send: async (data: T, opts?: { target?: string }) => {
          const target = opts?.target
          if (target) {
            const targetTopic = `${appId}:${roomId}:${target}`
            publish(targetTopic, { action: actionType, data, from: selfId })
          } else {
            // Broadcast to all known peers
            for (const peerId of peers.keys()) {
              const peerTopic = `${appId}:${roomId}:${peerId}`
              publish(peerTopic, { action: actionType, data, from: selfId })
            }
          }
        },
        onMessage: null,
      }

      // Wire up onMessage setter
      let _onMessage: ActionHandler<T> | null = null
      Object.defineProperty(action, 'onMessage', {
        get: () => _onMessage,
        set: (fn: ActionHandler<T> | null) => {
          _onMessage = fn
          entry.handler = fn as ActionHandler<any>
        },
        configurable: true,
      })

      return action
    },

    onPeerJoin: null,
    onPeerLeave: null,
    onPeerStream: null,

    leave: () => {
      clearInterval(announceInterval)
      publish(rootTopic, { peerId: selfId, leaving: true })
      for (const ws of sockets) {
        try { ws.close() } catch {}
      }
      peers.clear()
      actionHandlers.clear()
    },
  }

  // Wire up onPeerJoin/onPeerLeave/onPeerStream setters
  let _pj = null as any
  Object.defineProperty(room, 'onPeerJoin', {
    get: () => _pj,
    set: (fn: any) => { _pj = fn; _onPeerJoin = fn },
    configurable: true,
  })
  let _pl = null as any
  Object.defineProperty(room, 'onPeerLeave', {
    get: () => _pl,
    set: (fn: any) => { _pl = fn; _onPeerLeave = fn },
    configurable: true,
  })

  log.info('joining relay room', { roomId, selfId, relays: relayUrls.length })

  return room
}
