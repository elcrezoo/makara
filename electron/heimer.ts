/**
 * heimer mcp                       MCP sunucusu (stdio)
 * heimer araçlar                   araçları listeler
 * heimer <araç> '{"json": 1}'      tek araç çalıştırır; preview_frames kareleri dosyaya yazar
 */
import { spawn } from 'node:child_process'
import { readFile, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js'
import { TOOLS } from '../src/agentTools'

const NAME = 'Heimer Edit'
const data = process.env.HEIMER_HOME ? join(process.env.HEIMER_HOME, 'veri')
  : process.platform === 'win32' ? join(process.env.APPDATA!, NAME)
  : process.platform === 'darwin' ? join(homedir(), 'Library/Application Support', NAME)
  : join(process.env.XDG_CONFIG_HOME ?? join(homedir(), '.config'), NAME)

type Reply = { value?: unknown; error?: string }

async function send(tool: string, args: unknown): Promise<Reply | null> {
  try {
    const { port, token } = JSON.parse(await readFile(join(data, 'baglanti.json'), 'utf8'))
    const r = await fetch(`http://127.0.0.1:${port}/`, {
      method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ tool, args }),
      signal: AbortSignal.timeout(3_600_000),
    })
    return r.status === 403 ? null : ((await r.json()) as Reply)
  } catch (e) {
    // Dosya yok veya kapı kapalı: uygulama çalışmıyor demektir.
    const code = (e as { cause?: { code?: string }; code?: string }).cause?.code ?? (e as { code?: string }).code
    if (code === 'ECONNREFUSED' || code === 'ENOENT') return null
    throw e
  }
}

function launch() {
  const env = { ...process.env }
  delete env.ELECTRON_RUN_AS_NODE
  const exe = process.env.HEIMER_APP ?? process.execPath
  const args = [...(process.env.HEIMER_APP_ARGS?.split(' ').filter(Boolean) ?? []), '--hidden']
  spawn(exe, args, { env, detached: true, stdio: 'ignore' }).on('error', () => {}).unref()
}

async function call(tool: string, args: unknown): Promise<unknown> {
  let r = await send(tool, args)
  if (!r) {
    launch()
    for (let i = 0; i < 60 && !r; i++) {
      await new Promise((ok) => setTimeout(ok, 500))
      r = await send(tool, args)
    }
  }
  if (!r) throw new Error('Heimer Edit açılamadı. Uygulamayı elle açıp yeniden dene.')
  if (r.error) throw new Error(r.error)
  return r.value
}

type Images = { images: { time: number; jpeg: string }[] }
const hasImages = (v: unknown): v is Images => !!v && typeof v === 'object' && 'images' in v

async function mcp() {
  const server = new Server({ name: 'heimer-edit', version: '0.2.0' }, {
    capabilities: { tools: {} },
    instructions: 'Heimer Edit video düzenleyicisini kullanır. get_project ile başla, değişikliklerden sonra preview_frames ile kareleri gözden geçir, kullanıcı isteyince export_video ile kaydet.',
  })
  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: TOOLS.map((t) => ({ name: t.name, description: t.description, inputSchema: t.input as { type: 'object' } })),
  }))
  server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
    try {
      const v = await call(params.name, params.arguments ?? {})
      if (hasImages(v)) {
        return { content: v.images.flatMap((i) => [
          { type: 'text' as const, text: `${i.time} sn` }, { type: 'image' as const, data: i.jpeg, mimeType: 'image/jpeg' },
        ]) }
      }
      return { content: [{ type: 'text' as const, text: typeof v === 'string' ? v : JSON.stringify(v, null, 1) }] }
    } catch (e) {
      return { isError: true, content: [{ type: 'text' as const, text: e instanceof Error ? e.message : String(e) }] }
    }
  })
  await server.connect(new StdioServerTransport())
}

async function main([command, json]: string[]) {
  if (command === 'mcp') return mcp()
  if (!command || command === 'araçlar') {
    for (const t of TOOLS) console.log(`${t.name}\n  ${t.description.replace(/\n/g, '\n  ')}\n  ${JSON.stringify((t.input as { properties: unknown }).properties)}\n`)
    return
  }
  const v = await call(command, json ? JSON.parse(json) : {})
  if (hasImages(v)) {
    for (const i of v.images) {
      const file = join(tmpdir(), `heimer-kare-${i.time}.jpg`)
      await writeFile(file, Buffer.from(i.jpeg, 'base64'))
      console.log(file)
    }
  } else console.log(typeof v === 'string' ? v : JSON.stringify(v, null, 1))
}

main(process.argv.slice(2)).catch((e) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
