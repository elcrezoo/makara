import { create } from 'zustand'
import { channelName, listenTwitch, type Alert, type ChatMessage } from './twitch'

export type Seen = Alert & { at: number }
export const useChat = create<{ list: ChatMessage[]; alerts: Seen[]; twitch: 'off' | 'connecting' | 'on' }>(() => ({ list: [], alerts: [], twitch: 'off' }))

const hear = new Set<(a: Alert) => void>()
export const onAlert = (fn: (a: Alert) => void) => { hear.add(fn); return () => { hear.delete(fn) } }
export function sendAlert(a: Alert) {
  useChat.setState((s) => ({ alerts: [{ ...a, at: Date.now() }, ...s.alerts].slice(0, 50) }))
  for (const fn of hear) fn(a)
}

let channel = ''
let stop = () => {}
/** Kanal değişince bağlantı yenilenir; boşsa kapanır. */
export function followTwitch(name: string) {
  const next = channelName(name)
  if (next === channel) return
  channel = next
  stop()
  stop = () => {}
  useChat.setState({ list: [], twitch: next ? 'connecting' : 'off' })
  if (!next) return
  stop = listenTwitch(next, {
    message: (m) => useChat.setState((s) => ({ list: [...s.list, m].slice(-40) })),
    alert: sendAlert,
    remove: (test) => useChat.setState((s) => ({ list: s.list.filter((m) => !test(m)) })),
    state: (ok) => { if (channel === next) useChat.setState({ twitch: ok ? 'on' : 'connecting' }) },
  })
}

/** Bağlantıdan veya kimlikten YouTube yayınının kimliği. */
export function youtubeId(s: string) {
  const t = s.trim()
  if (/^[\w-]{11}$/.test(t)) return t
  return /(?:v=|youtu\.be\/|\/live\/|\/video\/)([\w-]{11})/.exec(t)?.[1] ?? ''
}
/** Platformların kendi sohbet sayfaları. */
export const CHAT_PAGE = {
  twitch: (s: string) => (channelName(s) ? `https://www.twitch.tv/popout/${channelName(s)}/chat?darkpopout` : ''),
  kick: (s: string) => (channelName(s) ? `https://kick.com/popout/${channelName(s)}/chat` : ''),
  youtube: (s: string) => (youtubeId(s) ? `https://www.youtube.com/live_chat?is_popout=1&dark_theme=1&v=${youtubeId(s)}` : ''),
}
/** Sohbet sayfası yayında yalnız mesajlarla, saydam zeminle görünsün. */
export const CHAT_CSS = {
  youtube: `yt-live-chat-app, yt-live-chat-renderer, #contents, #chat, #items { background: transparent !important; }
yt-live-chat-renderer { --yt-live-chat-background-color: transparent; --yt-live-chat-primary-text-color: #fff; }
yt-live-chat-header-renderer, yt-live-chat-message-input-renderer, #panel-pages, yt-live-chat-viewer-engagement-message-renderer, #ticker { display: none !important; }
yt-live-chat-text-message-renderer { font-size: 22px !important; text-shadow: 0 1px 4px #000; }`,
  kick: `body, body div, body section, body main { background-color: transparent !important; }
body { color: #fff; text-shadow: 0 1px 4px #000; }`,
}
