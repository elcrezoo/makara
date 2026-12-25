/** Arayüz ile masaüstü kabuğu arasındaki sözleşme. */
export type ProjectInfo = { dir: string; name: string; savedAt: number }
export type AgentInfo = { command: string; args: string[]; env: Record<string, string> }

export type Desktop = {
  pathOf(file: File): string
  /** Dosyayı uygulama içinden okunabilir yapar; adresini döndürür. */
  register(path: string): Promise<{ url: string; name: string; path: string } | null>
  listProjects(): Promise<ProjectInfo[]>
  createProject(name: string): Promise<ProjectInfo>
  readProject(dir: string): Promise<unknown>
  writeProject(dir: string, data: unknown): Promise<void>
  /** Kayıt yeri sorar ve dosyayı yazar. Kullanıcı vazgeçerse null. */
  save(data: ArrayBuffer, name: string, path?: string): Promise<string | null>
  reveal(path: string): Promise<void>
  cacheRead(key: string): Promise<ArrayBuffer | null>
  cacheWrite(key: string, data: ArrayBuffer): Promise<void>
  sceneOpen(html: string, width: number, height: number): Promise<number>
  /** `t` anındaki kare: BGRA, önceden çarpılmış saydamlık. */
  sceneFrame(id: number, t: number): Promise<Uint8Array>
  sceneClose(id: number): Promise<void>
  agentInfo(): Promise<AgentInfo>
  onAgentCall(fn: (tool: string, args: Record<string, unknown>) => Promise<unknown>): void
}

declare global {
  // eslint-disable-next-line no-var
  var desktop: Desktop | undefined
}
