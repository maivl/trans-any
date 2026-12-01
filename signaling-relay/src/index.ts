/**
 * Trystero ws-relay signaling server — Cloudflare Durable Object implementation.
 *
 * Protocol (same as @trystero-p2p/ws-relay):
 *   Client → Server: { type: 'subscribe',   topic }
 *                    { type: 'unsubscribe', topic }
 *                    { type: 'publish',     topic, payload }
 *   Server → Client: { topic, payload }
 *
 * Uses WebSocket Hibernation API: the Durable Object sleeps between messages
 * (no duration billing) and wakes on incoming WebSocket messages.
 *
 * Simplification: we relay publish messages to ALL connected peers, not just
 * topic subscribers. Each client's Trystero layer ignores messages for topics
 * it hasn't subscribed to, so this is functionally equivalent for small-scale
 * signaling. This avoids needing persistent storage to track subscriptions
 * across hibernation cycles.
 */

export interface Env {
  SIGNALING_ROOM: DurableObjectNamespace
}

// ─── Worker entry point ──────────────────────────────────────────────

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)

    // WebSocket upgrade MUST be checked first — trystero connects to /
    // with Upgrade: websocket, and the health check must not intercept it.
    if (request.headers.get('Upgrade') === 'websocket') {
      // Route all connections to a single Durable Object instance.
      // The DO handles topic-based pub/sub internally.
      const id = env.SIGNALING_ROOM.idFromName('global')
      const stub = env.SIGNALING_ROOM.get(id)
      return stub.fetch(request)
    }

    // Health check (only for non-WebSocket requests)
    if (url.pathname === '/' || url.pathname === '/health') {
      return new Response('trans-any signaling relay ✅', { status: 200 })
    }

    return new Response('Expected WebSocket upgrade', { status: 426 })
  },
}

// ─── Durable Object: signaling room ──────────────────────────────────

export class SignalingRoom {
  constructor(private ctx: DurableObjectState) {}

  /**
   * Handle incoming HTTP request (WebSocket upgrade).
   * Called by the Worker when a new client connects.
   */
  async fetch(request: Request): Promise<Response> {
    // Create a WebSocket pair: [client-side, server-side]
    const pair = new WebSocketPair()
    const [client, server] = Object.values(pair)

    // Accept the server side using the Hibernation API.
    // This allows the DO to sleep between messages (no billing while idle).
    this.ctx.acceptWebSocket(server)

    return new Response(null, { status: 101, webSocket: client })
  }

  /**
   * Called when a WebSocket receives a message.
   * This wakes the DO from hibernation — billed only for this brief processing.
   */
  async webSocketMessage(ws: WebSocket, message: ArrayBuffer | string): Promise<void> {
    let msg: any
    try {
      const text = typeof message === 'string' ? message : new TextDecoder().decode(message)
      msg = JSON.parse(text)
    } catch {
      return // invalid JSON, ignore
    }

    if (!msg || typeof msg.topic !== 'string') return

    // subscribe / unsubscribe: no-op in this simplified relay.
    // We broadcast publish messages to all peers; clients filter by topic.
    if (msg.type === 'subscribe' || msg.type === 'unsubscribe') return

    // publish: relay { topic, payload } to all other connected peers
    if (msg.type === 'publish') {
      const relay = JSON.stringify({ topic: msg.topic, payload: msg.payload })
      const peers = this.ctx.getWebSockets()
      for (const peer of peers) {
        // Skip the sender — Trystero clients don't expect their own echo
        if (peer === ws) continue
        try {
          // readyState 1 = OPEN
          if ((peer as any).readyState === 1) {
            peer.send(relay)
          }
        } catch {
          // peer may have disconnected; ignore
        }
      }
    }
  }

  /**
   * Called when a WebSocket closes. Nothing to clean up —
   * hibernation API automatically removes it from getWebSockets().
   */
  async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
    // No-op: subscriptions are not tracked in storage.
  }

  /**
   * Called on WebSocket error. Same as close — nothing to clean up.
   */
  async webSocketError(ws: WebSocket, error: unknown): Promise<void> {
    ws.close(1011, 'WebSocket error')
  }
}
