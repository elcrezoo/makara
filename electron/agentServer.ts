import { randomBytes, timingSafeEqual } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { createServer, type IncomingMessage } from 'node:http'
import type { AddressInfo } from 'node:net'
import { dirname } from 'node:path'

const LIMIT = 5_000_000

function read(req: IncomingMessage): Promise<string> {
  return new Promise((ok, no) => {
    let size = 0
    const parts: Buffer[] = []
    req.on('data', (c: Buffer) => {
      size += c.length
      if (size > LIMIT) {
        no(new Error('İstek çok büyük'))
        req.destroy()
      } else parts.push(c)
    })
    req.on('end', () => ok(Buffer.concat(parts).toString('utf8')))
    req.on('error', no)
  })
}

/**
 * Komut satırı ve MCP köprüsünün bağlandığı kapı. Yalnızca bu bilgisayardan erişilir ve her
 * açılışta değişen, sadece kullanıcının okuyabildiği dosyadaki anahtarı ister.
 */
export async function startAgentServer(infoFile: string, call: (tool: string, args: unknown) => Promise<unknown>) {
  const token = randomBytes(32).toString('hex')
  const expected = Buffer.from(`Bearer ${token}`)
  const server = createServer(async (req, res) => {
    const reply = (code: number, body: unknown) => {
      res.writeHead(code, { 'content-type': 'application/json' })
      res.end(JSON.stringify(body))
    }
    const given = Buffer.from(req.headers.authorization ?? '')
    if (req.method !== 'POST' || req.headers.origin || given.length !== expected.length || !timingSafeEqual(given, expected)) {
      return reply(403, { error: 'İzin yok' })
    }
    try {
      const { tool, args } = JSON.parse(await read(req))
      reply(200, { value: (await call(String(tool), args ?? {})) ?? null })
    } catch (e) {
      reply(400, { error: e instanceof Error ? e.message : String(e) })
    }
  })
  server.requestTimeout = 0
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok))
  await mkdir(dirname(infoFile), { recursive: true })
  await writeFile(infoFile, JSON.stringify({ port: (server.address() as AddressInfo).port, token, pid: process.pid }), { mode: 0o600 })
}
