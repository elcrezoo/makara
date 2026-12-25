import { create } from 'zustand'

/** Kırpma oranı kilidi yalnızca arayüzle ilgilidir, belgeye kaydedilmez. */
export const useCropAspect = create<{ key: string; aspect: number | null }>(() => ({ key: 'free', aspect: null }))
