import { addClips, needProject, setMode } from '../store'
import type { Media } from '../engine/media'
import { useStudio } from './state'
import { keepStudio } from './engine'

/** Biten kaydı düzenleyicide açar; açık bir video varsa sonuna ekler. */
export async function openRecording(path: string, read: (paths: string[]) => Promise<Media[]>) {
  await needProject(path.split(/[\\/]/).at(-1)!.replace(/\.\w+$/, ''))
  const items = await read([path])
  if (!items.length) return
  setMode('video')
  addClips(items)
  useStudio.setState({ view: null })
  keepStudio()
}
