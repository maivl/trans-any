import { createSignal, Show } from 'solid-js'
import { formatBytes, fileIconKey } from '../lib/utils'
import type { FileMeta } from '../types'
import { Icon, type IconKey } from './icons'

type ActionState = 'idle' | 'loading' | 'success' | 'error'

export default function FileBubble(props: {
  file: FileMeta
  self: boolean
  from: string
  onDownload: (fileId: string, name: string, size: number, from: string) => void
}) {
  const [dlState, setDlState] = createSignal<ActionState>('idle')

  const handleDownload = async () => {
    if (dlState() === 'loading') return
    setDlState('loading')
    try {
      await props.onDownload(props.file.id, props.file.name, props.file.size, props.from)
      setDlState('success')
    } catch {
      setDlState('error')
    }
    setTimeout(() => setDlState('idle'), 3000)
  }

  return (
    <div
      class="w-60 max-w-[80vw] rounded-2xl border p-2.5 sm:w-64"
      classList={{
        'rounded-br-md border-zinc-800 bg-zinc-900 text-white': props.self,
        'rounded-bl-md border-zinc-200 bg-white text-zinc-800': !props.self,
      }}
    >
      <div class="flex items-center gap-2.5">
        <span class="flex h-6 w-6 shrink-0 items-center justify-center text-zinc-500">
          <Icon name={fileIconKey(props.file.mime) as IconKey} class="h-5 w-5" />
        </span>
        <div class="min-w-0 flex-1">
          <div class="min-w-0 break-words text-sm font-medium [overflow-wrap:anywhere]">{props.file.name}</div>
          <div class="flex items-center gap-1.5 text-[11px] text-zinc-400">
            <span class="font-medium">{formatBytes(props.file.size)}</span>
            <span>·</span>
            <span class="truncate">{props.file.mime || '文件'}</span>
          </div>
        </div>
      </div>
      <div class="mt-2 flex items-center justify-end gap-2 border-t border-current/10 pt-2">
        <button
          type="button"
          onClick={handleDownload}
          title="下载"
          class={`flex h-7 w-7 items-center justify-center rounded-lg transition active:scale-90 ${
            dlState() === 'loading' ? 'text-zinc-400' :
            dlState() === 'success' ? 'text-emerald-500' :
            dlState() === 'error' ? 'text-rose-500' : 'text-amber-400'
          }`}
        >
          <Show when={dlState() === 'loading'}>
            <svg viewBox="0 0 24 24" fill="none" class="h-4 w-4 animate-spin">
              <path d="M12 2a10 10 0 1 0 10 10" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" />
            </svg>
          </Show>
          <Show when={dlState() === 'success'}>
            <Icon name="check" class="h-4 w-4" />
          </Show>
          <Show when={dlState() === 'error'}>
            <Icon name="warn" class="h-4 w-4" />
          </Show>
          <Show when={dlState() === 'idle'}>
            <Icon name="download" class="h-4 w-4" />
          </Show>
        </button>
      </div>
    </div>
  )
}
