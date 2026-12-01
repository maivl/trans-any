import { Show } from 'solid-js'
import { approvalState } from '../store'

/** 加入者等待审批的全屏遮罩 */
export default function ApprovalOverlay(props: { room: string }) {
  return (
    <Show when={approvalState() !== 'approved'}>
      <div class="fixed inset-0 z-40 flex items-center justify-center bg-zinc-50/95 p-6">
        <div class="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-6 text-center shadow-xl">
          <Show
            when={approvalState() === 'denied'}
            fallback={
              <>
                <div class="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-600">
                  <svg viewBox="0 0 24 24" fill="none" class="h-6 w-6 animate-spin-slow">
                    <path d="M12 2a10 10 0 1 0 10 10" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" />
                  </svg>
                </div>
                <h2 class="text-base font-semibold text-zinc-900">等待审批</h2>
                <p class="mt-1.5 text-sm text-zinc-500">
                  房间创建者需要批准你的加入请求。对方上线后会自动显示。
                </p>
                <p class="mt-3 font-mono text-xs text-zinc-400">房间 / {props.room}</p>
              </>
            }
          >
            <div class="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-rose-600">
              <svg viewBox="0 0 24 24" fill="none" class="h-6 w-6">
                <path d="M18 6 6 18M6 6l12 12" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" />
              </svg>
            </div>
            <h2 class="text-base font-semibold text-zinc-900">加入请求被拒绝</h2>
            <p class="mt-1.5 text-sm text-zinc-500">创建者拒绝了你的请求，正在返回首页…</p>
          </Show>
        </div>
      </div>
    </Show>
  )
}
