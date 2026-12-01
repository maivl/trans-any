/**
 * 入口 — 基于路径的路由
 *
 * • `/`            → 创建新房间：生成随机房间号，跳转到 /room/<code>
 * • `/room/<code>` → 创建者（房主），生成随机昵称，加入，显示分享链接+二维码
 * • `/room/join/<code>` → 加入者，生成随机昵称，请求加入，等待审批
 */
import './styles/index.css'
import './components/FybeamRoom'
import { randomRoomCode, randomRoomName, randomName, colorFromId, randomId } from './lib/utils'
import { log } from './lib/debug'

type Role = 'creator' | 'joiner'

function parseRoute(): { role: Role; room: string } | null {
  const path = window.location.pathname.replace(/\/+$/, '')
  const joinMatch = path.match(/^\/room\/join\/([a-z0-9]+)$/i)
  if (joinMatch) return { role: 'joiner', room: joinMatch[1].toLowerCase() }
  const createMatch = path.match(/^\/room\/([a-z0-9]+)$/i)
  if (createMatch) return { role: 'creator', room: createMatch[1].toLowerCase() }
  return null
}

function main() {
  const root = document.getElementById('root')
  if (!root) throw new Error('Root element #root not found')

  let route = parseRoute()

  if (!route) {
    const room = randomRoomCode()
    log.info('boot', '创建新房间，跳转', { room })
    window.history.replaceState({}, '', `/room/${room}`)
    route = { role: 'creator', room }
  }

  const { role, room } = route
  const name = randomName()
  const color = colorFromId(randomId())
  const roomName = randomRoomName()

  log.info('boot', '启动', { room, name, role, url: location.href })

  const el = document.createElement('fybeam-room')
  el.setAttribute('room', room)
  el.setAttribute('name', name)
  el.setAttribute('color', color)
  el.setAttribute('room-name', roomName)
  el.setAttribute('role', role)
  el.addEventListener('leave', () => {
    log.info('boot', '离开房间')
    window.location.href = '/'
  })
  root.appendChild(el)
}

main()
