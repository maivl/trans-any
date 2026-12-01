import { For, Show, createSignal, createEffect } from 'solid-js'
import { formatBytes, formatTime, fileIconKey } from '../lib/utils'
import { renderQrToCanvas } from '../lib/qr'
import type { PendingRequest, ReceivedFile, Transfer, PeerInfo, ConnStatus } from '../types'
import { Icon, type IconKey } from './icons'

interface StatusInfo {
  label: string
  dot: string
  text: string
}

/** 侧边栏：房间信息、状态、加入请求、二维码、传输、已接收 */
export default function Sidebar(props: {
  room: string
  roomName: string
  name: string
  color: string
  isCreator: boolean
  shareUrl: string
  copiedLink: boolean
  onCopyLink: () => void
  onDownloadQr: () => void
  statusInfo: StatusInfo
  signaling: { open: number; total: number }
  waitingLong: boolean
  connStatus: ConnStatus
  peerList: PeerInfo[]
  transfers: Transfer[]
  received: ReceivedFile[]
  onLeave: () => void
  pendingRequests: PendingRequest[]
  onApprove: (peerId: string) => void
  onDeny: (peerId: string) => void
}) {
  const [qrExpanded, setQrExpanded] = createSignal(false)
  let qrCanvas: HTMLCanvasElement | undefined
  createEffect(() => {
    if (qrExpanded() && qrCanvas) {
      renderQrToCanvas(qrCanvas, props.shareUrl, 112).catch((e) => console.error('QR 渲染失败', e))
    }
  })
  return (
    <>
      {/* 品牌 */}
      <div class="flex items-center gap-2.5 px-5 pt-5 pb-3">
        <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-900 text-white">
          <svg viewBox="0 0 24 24" fill="none" class="h-4 w-4">
            <path d="M12 2a10 10 0 1 0 10 10" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" />
            <path d="M12 6v6l4 2" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </div>
        <span class="text-base font-semibold tracking-tight">fybeam</span>
      </div>

      {/* 房间信息 + 状态 */}
      <div class="px-5 pb-3">
        <div class="truncate text-sm font-semibold text-zinc-900">{props.roomName}</div>
        <div class="font-mono text-xs text-zinc-400">房间 / {props.room}</div>
        <div class={`mt-2 flex items-center gap-1.5 text-xs font-medium ${props.statusInfo.text}`}>
          <span class={`h-1.5 w-1.5 rounded-full ${props.statusInfo.dot}`} />
          {props.statusInfo.label}
        </div>
        <div class="mt-1 flex items-center gap-1.5 text-[11px] text-zinc-400">
          <span class="h-1.5 w-1.5 rounded-full bg-sky-400" />
          中继 {props.signaling.open}/{props.signaling.total}
        </div>
        <Show when={props.waitingLong && props.connStatus === 'connecting'}>
          <div class="mt-2 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] leading-relaxed text-amber-700">
            暂未发现对端。双方需同时打开此页面并使用相同的房间号（{props.room}）。
          </div>
        </Show>
      </div>

      {/* 加入请求（创建者） */}
      <Show when={props.isCreator && props.pendingRequests.length > 0}>
        <div class="border-y border-amber-100 bg-amber-50/60 px-5 py-3">
          <div class="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-600">
            加入请求（{props.pendingRequests.length}）
          </div>
          <div class="space-y-2">
            <For each={props.pendingRequests}>
              {(req) => (
                <div class="flex items-center gap-2 rounded-lg border border-amber-200 bg-white px-2 py-1.5">
                  <span
                    class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white"
                    style={{ background: req.color }}
                  >
                    {req.name.slice(0, 2).toUpperCase()}
                  </span>
                  <div class="min-w-0 flex-1">
                    <div class="truncate text-xs font-medium text-zinc-800">{req.name}</div>
                    <div class="text-[10px] text-zinc-400">请求加入</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => props.onApprove(req.peerId)}
                    class="flex items-center gap-1 rounded-md bg-emerald-500 px-2 py-1 text-[10px] font-medium text-white hover:bg-emerald-600"
                  >
                    <svg viewBox="0 0 24 24" fill="none" class="h-3 w-3"><path d="M20 6 9 17l-5-5" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" /></svg>
                    批准
                  </button>
                  <button
                    type="button"
                    onClick={() => props.onDeny(req.peerId)}
                    class="flex items-center gap-1 rounded-md border border-zinc-200 px-2 py-1 text-[10px] font-medium text-zinc-500 hover:bg-zinc-50"
                  >
                    <svg viewBox="0 0 24 24" fill="none" class="h-3 w-3"><path d="M18 6 6 18M6 6l12 12" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" /></svg>
                    拒绝
                  </button>
                </div>
              )}
            </For>
          </div>
        </div>
      </Show>

      {/* 分享房间（创建者） */}
      <Show when={props.isCreator}>
        <div class="border-y border-zinc-100 bg-zinc-50/60">
          <button
            type="button"
            onClick={() => setQrExpanded((v) => !v)}
            class="flex w-full items-center justify-between px-5 py-2.5 text-left"
            title="二维码分享"
          >
            <span class="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              <svg viewBox="0 0 24 24" fill="none" class="h-4 w-4 text-zinc-500">
                <rect x="3" y="3" width="7" height="7" rx="1" stroke="currentColor" stroke-width="2" />
                <rect x="14" y="3" width="7" height="7" rx="1" stroke="currentColor" stroke-width="2" />
                <rect x="3" y="14" width="7" height="7" rx="1" stroke="currentColor" stroke-width="2" />
                <path d="M14 14h3v3M21 14v.01M14 21h.01M17 21h4v-4" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
              </svg>
              分享房间
            </span>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              class="h-4 w-4 text-zinc-400 transition-transform"
              classList={{ 'rotate-180': qrExpanded() }}
            >
              <path d="m6 9 6 6 6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>
          <Show when={qrExpanded()}>
            <div class="px-5 pb-3">
              <div class="flex justify-center">
                <div class="rounded-lg border border-zinc-200 bg-white p-1.5 shadow-sm">
                  <canvas ref={qrCanvas} class="block h-28 w-28" aria-label="房间二维码" />
                </div>
              </div>
              <p class="mt-1.5 text-center text-[10px] leading-relaxed text-zinc-400">扫码加入此房间</p>
              <div class="mt-2 flex gap-1.5">
                <button
                  type="button"
                  onClick={props.onCopyLink}
                  class="flex flex-1 items-center justify-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-1.5 text-[11px] font-medium text-zinc-600 transition hover:bg-zinc-50"
                >
                  <Show when={props.copiedLink} fallback={
                    <svg viewBox="0 0 24 24" fill="none" class="h-3 w-3"><path d="M8 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-2M8 5a2 2 0 0 0 0 4h6M8 5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-6a2 2 0 0 1-2-2V5Z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>
                  }>
                    <svg viewBox="0 0 24 24" fill="none" class="h-3 w-3"><path d="M20 6 9 17l-5-5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>
                  </Show>
                  {props.copiedLink ? '已复制' : '复制链接'}
                </button>
                <button
                  type="button"
                  onClick={props.onDownloadQr}
                  class="flex flex-1 items-center justify-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-1.5 text-[11px] font-medium text-zinc-600 transition hover:bg-zinc-50"
                >
                  <svg viewBox="0 0 24 24" fill="none" class="h-3 w-3"><path d="M12 3v12m0 0 4-4m-4 4-4-4M5 21h14" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>
                  保存二维码
                </button>
              </div>
            </div>
          </Show>
        </div>
      </Show>

      {/* 设备 / 传输 / 已接收 */}
      <div class="min-h-0 flex-1 overflow-y-auto px-5 py-3">
        <SectionLabel>设备</SectionLabel>
        <div class="mt-1.5 mb-4">
          <DeviceRow name={props.name} sub="你" color={props.color} self />
          <Show when={props.peerList.length === 0}>
            <EmptyRow>暂无设备连接</EmptyRow>
          </Show>
          <For each={props.peerList}>
            {(p) => (
              <DeviceRow name={p.name} sub={p.id.slice(0, 6)} color={p.color} />
            )}
          </For>
        </div>

        <SectionLabel>
          <span class="flex items-center justify-between">
            <span>传输</span>
            <span class="font-normal text-zinc-400">
              {props.transfers.filter((t) => !t.done).length} 进行中, {props.transfers.filter((t) => t.done).length} 完成
            </span>
          </span>
        </SectionLabel>
        <div class="mt-1.5 mb-4 space-y-1.5">
          <Show when={props.transfers.length === 0}>
            <EmptyRow>暂无传输</EmptyRow>
          </Show>
          <For each={props.transfers.slice(0, 6)}>
            {(t) => (
              <div class="flex items-center gap-2 rounded-md px-1.5 py-1">
                <span class="text-zinc-400">{t.dir === 'send' ? <svg viewBox="0 0 24 24" fill="none" class="h-3.5 w-3.5"><path d="M12 19V5m0 0-6 6m6-6 6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg> : <svg viewBox="0 0 24 24" fill="none" class="h-3.5 w-3.5"><path d="M12 5v14m0 0 6-6m-6 6-6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>}</span>
                <div class="min-w-0 flex-1">
                  <div class="flex items-center justify-between gap-2">
                    <span class="truncate text-xs font-medium text-zinc-700">{t.name}</span>
                    <span class="shrink-0 text-[10px] text-zinc-400">{formatBytes(t.size)}</span>
                  </div>
                  <div class="mt-0.5 h-1 overflow-hidden rounded-full bg-zinc-100">
                    <div
                      class="h-full rounded-full bg-zinc-900 transition-all"
                      classList={{ 'bg-emerald-500': t.done }}
                      style={{ width: `${Math.round(t.progress * 100)}%` }}
                    />
                  </div>
                </div>
                <span class="shrink-0 text-[10px] text-zinc-400">{t.done ? '完成' : `${Math.round(t.progress * 100)}%`}</span>
              </div>
            )}
          </For>
        </div>

        <SectionLabel>已接收</SectionLabel>
        <div class="mt-1.5 space-y-1">
          <Show when={props.received.length === 0}>
            <EmptyRow>暂无已接收文件</EmptyRow>
          </Show>
          <For each={props.received.slice(0, 8)}>
            {(f) => (
              <div class="flex items-center gap-2 rounded-md px-1.5 py-1">
                <Icon name={fileIconKey(f.mime) as IconKey} class="h-4 w-4 shrink-0 text-zinc-400" />
                <div class="min-w-0 flex-1">
                  <div class="truncate text-xs font-medium text-zinc-700">{f.name}</div>
                  <div class="text-[10px] text-zinc-400">{formatBytes(f.size)} · 来自 {f.from} · {formatTime(f.time)}</div>
                </div>
              </div>
            )}
          </For>
        </div>
      </div>

      {/* 离开按钮 */}
      <div class="border-t border-zinc-200 px-5 py-2">
        <button
          type="button"
          onClick={props.onLeave}
          class="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-600 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600"
        >
          离开房间
        </button>
      </div>
    </>
  )
}

function SectionLabel(props: { children: any }) {
  return <div class="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">{props.children}</div>
}

function EmptyRow(props: { children: any }) {
  return <p class="px-1.5 py-1 text-xs text-zinc-400">{props.children}</p>
}

function DeviceRow(props: { name: string; sub: string; color: string; self?: boolean }) {
  return (
    <div class="flex items-center gap-2.5 rounded-md px-1.5 py-1.5">
      <span
        class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white"
        style={{ background: props.color }}
      >
        {props.name.slice(0, 2).toUpperCase()}
      </span>
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-1.5 truncate text-xs font-medium text-zinc-800">
          {props.name}
          <Show when={props.self}>
            <span class="rounded bg-zinc-900 px-1 py-0.5 text-[9px] font-semibold text-white">你</span>
          </Show>
        </div>
        <div class="truncate text-[10px] text-zinc-400">{props.sub}</div>
      </div>
    </div>
  )
}
