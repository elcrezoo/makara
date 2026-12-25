import type { LiveState, Packet, StreamInfo } from './rtmp'

/** Arayüz ile masaüstü kabuğu arasındaki sözleşme. */
export type ProjectInfo = { dir: string; name: string; savedAt: number; cover?: string }
export type AgentInfo = { command: string; args: string[]; env: Record<string, string> }

export type UpdateState = { state: 'checking' | 'none' | 'downloading' | 'ready' | 'error'; version?: string; progress?: number }

/** Yakalanabilecek ekran veya pencere. `thumb`: küçük resim, veri adresi. */
export type CaptureItem = { id: string; kind: 'screen' | 'window'; name: string; thumb: string }
/** Canlı yayın platformu. Anahtarın kendisi arayüze verilmez. */
export type LiveTarget = { id: string; name: string; server: string; on: boolean; hasKey: boolean }

export type Desktop = {
  captureList(): Promise<CaptureItem[]>
  liveTargets(): Promise<LiveTarget[]>
  liveSave(id: string, change: { server?: string; on?: boolean; key?: string }): Promise<LiveTarget[]>
  liveStart(ids: string[], info: StreamInfo): Promise<void>
  liveStop(id?: string): Promise<void>
  livePacket(p: Packet): void
  onLive(fn: (id: string, s: LiveState) => void): void
  /** Kayıt dosyası parça parça diske yazılır; uygulama kapansa da yazılan bölüm açılır. */
  recOpen(folder: string): Promise<{ id: number; path: string }>
  recWrite(id: number, position: number, data: Uint8Array): Promise<void>
  recClose(id: number): Promise<void>
  /** Platformun sohbet sayfasını pencerede bu alana koyar. `box` boşsa gizler, `url` boşsa kapatır. */
  chatPlace(url: string, box: { x: number; y: number; width: number; height: number } | null): Promise<void>
  /** Web sayfasını saydam zeminle görünmeden çizer; kareler `onWebFrame` ile BGRA gelir. */
  webOpen(id: string, url: string, width: number, height: number, css: string): Promise<void>
  webClose(id?: string): Promise<void>
  onWebFrame(fn: (id: string, width: number, height: number, data: Uint8Array) => void): void
  /** Bütün bilgisayarda geçerli kısayollar; başka uygulamanın tuttuklarını döndürür. */
  hotkeys(keys: string[]): Promise<string[]>
  onHotkey(fn: (key: string) => void): void
  /** Kapatmadan önce sorulması gereken iş; boşsa sorulmaz. */
  setBusy(what: string): Promise<void>
  pathOf(file: File): string
  /** Dosyayı uygulama içinden okunabilir yapar; adresini döndürür. */
  register(path: string): Promise<{ url: string; name: string; path: string } | null>
  listProjects(): Promise<ProjectInfo[]>
  createProject(name: string): Promise<ProjectInfo>
  readProject(dir: string): Promise<unknown>
  /** `cover`: projeler listesindeki resim, JPEG veri adresi. */
  writeProject(dir: string, data: unknown, cover: string | null): Promise<void>
  /** Proje klasöründeki `medya` içine yazar, tam yolunu döndürür. */
  addFile(dir: string, name: string, data: ArrayBuffer): Promise<string>
  renameProject(dir: string, name: string): Promise<ProjectInfo>
  /** Projeyi geri dönüşüm kutusuna taşır. */
  trashProject(dir: string): Promise<void>
  appInfo(): Promise<{ version: string; store: boolean }>
  setTheme(dark: boolean): Promise<void>
  checkUpdate(): Promise<void>
  installUpdate(): Promise<void>
  /** Windows bildirimi gösterir. Tıklanınca pencere öne gelir, bağlantı varsa açılır. */
  notify(title: string, body: string, link?: string): Promise<void>
  onUpdate(fn: (u: UpdateState) => void): void
  /** Kayıt yeri sorar ve dosyayı yazar. Kullanıcı vazgeçerse null. */
  save(data: ArrayBuffer, name: string, path?: string): Promise<string | null>
  /** Seçilen klasöre sormadan yazar; aynı adda dosya varsa numara ekler. */
  saveTo(data: ArrayBuffer, folder: string, name: string): Promise<string>
  chooseFolder(): Promise<string | null>
  /** Projelerin durduğu klasörü açar. */
  openProjects(): Promise<void>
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
