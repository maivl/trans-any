import { For, Show, createEffect, createSignal } from 'solid-js'
import type { ChatMessage } from '../types'
import { formatTime } from '../lib/utils'
import FileBubble from './FileBubble'
import { Icon } from './icons'

/** 聊天面板：消息列表 + 输入框 */
export default function ChatPane(props: {
  name: string
  color: string
  messages: ChatMessage[]
  peers: Record<string, { id: string; name: string; color: string }>
  onSendText: (t: string) => void
  onSendFile: (f: File) => void
  onDownload: (fileId: string, name: string, size: number, from: string) => void
  received: { id: string; fileId: string; name: string; size: number; mime: string; from: string; time: number }[]
}) {
  const [text, setText] = createSignal('')
  let textarea: HTMLTextAreaElement | undefined
  let scrollEl: HTMLDivElement | undefined
  let chatFileInput: HTMLInputElement | undefined

  createEffect(() => {
    queueMicrotask(() => {
      if (scrollEl) scrollEl.scrollTop = scrollEl.scrollHeight
    })
  })

  const send = () => {
    const t = text().trim()
    if (!t) return
    props.onSendText(t)
    setText('')
    if (textarea) textarea.style.height = 'auto'
  }

  const onInput = () => {
    if (textarea) {
      textarea.style.height = 'auto'
      textarea.style.height = Math.min(textarea.scrollHeight, 140) + 'px'
    }
  }

  const handleInput = (e: InputEvent) => {
    const val = (e.currentTarget as HTMLTextAreaElement).value
    setText(val)
    onInput()
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      send()
    }
  }

  const isSelf = (m: ChatMessage) => m.self
  const showHeader = (i: number) => {
    const m = props.messages[i]
    if (m.kind === 'system') return false
    const prev = props.messages[i - 1]
    if (!prev || prev.kind === 'system') return true
    return prev.peerId !== m.peerId
  }

  return (
    <div class="flex min-h-0 flex-1 flex-col bg-zinc-50">
      {/* 消息列表 */}
      <div ref={scrollEl} class="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
        <div class="mx-auto flex max-w-2xl flex-col gap-1">
          <For each={props.messages}>
            {(m, i) => (
              <Show
                when={m.kind !== 'system'}
                fallback={
                  <div class="my-2 flex justify-center">
                    <span class="rounded-full border border-zinc-200 bg-white px-3 py-1 text-[11px] text-zinc-400">{m.name} {m.text}</span>
                  </div>
                }
              >
                <div class="flex animate-fade-in-up items-end gap-2" classList={{ 'flex-row-reverse': isSelf(m) }}>
                  <div class="w-7 shrink-0">
                    <Show when={showHeader(i())}>
                      <span class="flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-bold text-white" style={{ background: m.color }}>{m.name.slice(0, 2).toUpperCase()}</span>
                    </Show>
                  </div>
                  <div class={`flex min-w-0 max-w-[80%] flex-col ${isSelf(m) ? 'items-end' : 'items-start'}`}>
                    <Show when={showHeader(i())}>
                      <div class="mb-0.5 flex items-center gap-1.5 px-1">
                        <span class="text-xs font-medium text-zinc-700">{isSelf(m) ? '我' : m.name}</span>
                        <span class="text-[10px] text-zinc-400">{formatTime(m.time)}</span>
                      </div>
                    </Show>
                    <Show when={m.kind === 'file' && m.file}>
                      <FileBubble file={m.file!} self={isSelf(m)} onDownload={props.onDownload} from={m.name} />
                    </Show>
                    <Show when={m.kind === 'text' || m.kind !== 'file'}>
                      <div
                        class="min-w-0 max-w-full whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm leading-relaxed [overflow-wrap:anywhere]"
                        classList={{ 'rounded-br-md bg-zinc-900 text-white': isSelf(m), 'rounded-bl-md border border-zinc-200 bg-white text-zinc-800': !isSelf(m) }}
                      >
                        {m.text}
                      </div>
                    </Show>
                  </div>
                </div>
              </Show>
            )}
          </For>
          <Show when={props.messages.length === 0}>
            <div class="mt-10 text-center text-sm text-zinc-400">还没有消息，打个招呼吧 👋</div>
          </Show>
        </div>
      </div>

      {/* 输入框 */}
      <div class="shrink-0 bg-gradient-to-t from-zinc-100 to-zinc-50 px-4 pb-4 pt-2 sm:px-6">
        <div class="relative mx-auto max-w-2xl">
          <div class="rounded-3xl border border-zinc-200 bg-white shadow-sm transition focus-within:border-zinc-400 focus-within:shadow-md">
            <input
              ref={chatFileInput}
              type="file"
              class="hidden"
              multiple
              onChange={(e) => {
                const fs = (e.currentTarget as HTMLInputElement).files
                if (fs) for (const f of Array.from(fs)) props.onSendFile(f)
                if (chatFileInput) chatFileInput.value = ''
              }}
            />
            <div class="flex items-end gap-2 px-3 pt-2.5 pb-1">
              <textarea
                ref={textarea}
                value={text()}
                rows={1}
                placeholder="输入消息…"
                onInput={handleInput}
                onKeyDown={onKeyDown}
                class="min-h-9 max-h-[120px] w-full flex-1 resize-none bg-transparent py-2 text-sm leading-5 outline-none placeholder:text-zinc-400"
              />
              <button
                type="button"
                onClick={send}
                disabled={!text().trim()}
                class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-white transition hover:bg-zinc-800 active:scale-95 disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-400"
                title="发送 (Enter)"
              >
                <svg viewBox="0 0 24 24" fill="none" class="h-4 w-4">
                  <path d="M12 19V5m0 0-6 6m6-6 6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </button>
            </div>

            <div class="flex items-center gap-1.5 overflow-x-auto px-3 pb-2.5 pt-1">
              <button
                type="button"
                onClick={() => chatFileInput?.click()}
                class="flex shrink-0 items-center gap-1 rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-medium text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900"
                title="发送文件"
              >
                <Icon name="file" class="h-3.5 w-3.5" />
                <span>文件</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
