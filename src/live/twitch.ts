/** Twitch sohbetini hesap açmadan, yalnız okuyarak dinler. */
export type Piece = { text: string } | { emote: string; text: string }
export type ChatMessage = { id: string; name: string; color: string; pieces: Piece[] }
export type Alert = { name: string; text: string; note?: string }

const COLORS = ['#ff7f6e', '#ffc94d', '#7fe08a', '#5fd4f5', '#a99bff', '#ff8fd0']
const plain = (s: string) => s.replace(/\\([s:nr\\])/g, (_, c: string) => ({ s: ' ', ':': ';', n: ' ', r: '', '\\': '\\' })[c] ?? c)

export function parseIrc(line: string) {
  const m = /^(?:@(\S+) )?(?::(\S+) )?([A-Z0-9]+)(?: (.*))?$/.exec(line)
  if (!m) return null
  const tags = Object.fromEntries((m[1] ?? '').split(';').filter(Boolean).map((t) => { const i = t.indexOf('='); return [t.slice(0, i), plain(t.slice(i + 1))] })) as Record<string, string | undefined>
  const rest = m[4] ?? ''
  const at = rest.startsWith(':') ? 0 : rest.indexOf(' :')
  return { tags, from: (m[2] ?? '').split('!')[0], command: m[3], text: at < 0 ? '' : rest.slice(rest.indexOf(':', at) + 1) }
}

/** Twitch, emojilerin yerini harf sırasıyla verir. */
export function piecesOf(text: string, emotes = ''): Piece[] {
  const chars = [...text]
  const spots = emotes.split('/').flatMap((e) => {
    const [id, where] = e.split(':')
    return (where ?? '').split(',').filter(Boolean).map((r) => { const [a, b] = r.split('-').map(Number); return { id, a, b } })
  }).sort((x, y) => x.a - y.a)
  const out: Piece[] = []
  let i = 0
  for (const { id, a, b } of spots) {
    if (a > i) out.push({ text: chars.slice(i, a).join('') })
    out.push({ emote: `https://static-cdn.jtvnw.net/emoticons/v2/${encodeURIComponent(id)}/default/dark/2.0`, text: chars.slice(a, b + 1).join('') })
    i = b + 1
  }
  if (i < chars.length) out.push({ text: chars.slice(i).join('') })
  return out
}

export function alertOf(m: NonNullable<ReturnType<typeof parseIrc>>): Alert | null {
  const { tags } = m
  const name = tags['display-name'] || tags.login || m.from || 'Biri'
  const note = m.text || undefined
  if (m.command === 'PRIVMSG') return Number(tags.bits) > 0 ? { name, text: `${tags.bits} bit gönderdi`, note } : null
  if (m.command !== 'USERNOTICE') return null
  const months = Number(tags['msg-param-cumulative-months'])
  switch (tags['msg-id']) {
    case 'sub': return { name, text: 'abone oldu', note }
    case 'resub': return { name, text: months > 1 ? `${months} aydır abone` : 'aboneliğini yeniledi', note }
    case 'subgift': return { name, text: `${tags['msg-param-recipient-display-name'] ?? 'bir izleyici'} için abonelik hediye etti` }
    case 'submysterygift': return { name, text: `${tags['msg-param-mass-gift-count'] ?? 'Birçok'} abonelik hediye etti` }
    case 'raid': return { name: tags['msg-param-displayName'] || name, text: `${tags['msg-param-viewerCount'] ?? ''} izleyiciyle baskın yaptı`.trim() }
    default: return null
  }
}

export const channelName = (s: string) => s.trim().replace(/^(https?:\/\/)?(www\.)?(twitch\.tv|kick\.com)\//i, '').replace(/^@/, '').split(/[/?#]/)[0].toLowerCase().replace(/[^\w-]/g, '')

export function listenTwitch(channel: string, on: { message: (m: ChatMessage) => void; alert: (a: Alert) => void; remove: (test: (m: ChatMessage) => boolean) => void; state: (ok: boolean) => void }) {
  let ws: WebSocket | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  let tries = 0
  let stopped = false
  /** Çoklu hediyede her alıcı için ayrı bildirim gelir; toplu olan yeter. */
  const gifts = new Map<string, number>()
  const connect = () => {
    const s = (ws = new WebSocket('wss://irc-ws.chat.twitch.tv:443'))
    s.onopen = () => {
      s.send('CAP REQ :twitch.tv/tags twitch.tv/commands')
      s.send(`NICK justinfan${10000 + Math.floor(Math.random() * 80000)}`)
      s.send(`JOIN #${channel}`)
    }
    s.onmessage = (e) => {
      for (const line of String(e.data).split('\r\n')) {
        const m = line && parseIrc(line)
        if (!m) continue
        if (m.command === 'PING') s.send(`PONG :${m.text}`)
        else if (m.command === 'RECONNECT') s.close()
        else if (m.command === 'ROOMSTATE') { tries = 0; on.state(true) }
        else if (m.command === 'CLEARMSG') on.remove((x) => x.id === m.tags['target-msg-id'])
        else if (m.command === 'CLEARCHAT') on.remove((x) => !m.text || x.name.toLowerCase() === m.text)
        const a = alertOf(m)
        const id = m.tags['msg-id']
        if (id === 'submysterygift') gifts.set(m.from + m.tags.login, Number(m.tags['msg-param-mass-gift-count']) || 0)
        const left = id === 'subgift' ? gifts.get(m.from + m.tags.login) ?? 0 : 0
        if (left > 0) gifts.set(m.from + m.tags.login, left - 1)
        else if (a) on.alert(a)
        if (m.command === 'PRIVMSG') {
          const name = m.tags['display-name'] || m.from
          const text = m.text.replace(/^\u0001ACTION (.*)\u0001$/, '$1')
          on.message({ id: m.tags.id ?? String(Math.random()), name, color: m.tags.color || COLORS[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % COLORS.length], pieces: piecesOf(text, m.tags.emotes) })
        }
      }
    }
    s.onclose = () => {
      on.state(false)
      if (!stopped) timer = setTimeout(connect, Math.min(30, 2 ** tries++) * 1000)
    }
  }
  connect()
  return () => {
    stopped = true
    clearTimeout(timer)
    ws?.close()
  }
}
