import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

type FakeHowl = {
    opts: { src: string[]; loop: boolean; volume: number }
    vol: number
    play: ReturnType<typeof vi.fn>
    handlers: Record<string, Function[]>
}

const created: FakeHowl[] = []

vi.mock('howler', () => {
    class Howl {
        opts: any
        vol: number
        handlers: Record<string, Function[]> = {}
        play = vi.fn(() => 1)
        constructor(opts: any) {
            this.opts = opts
            this.vol = opts.volume
            created.push(this as any)
        }
        state() { return 'loaded' }
        playing() { return false }
        volume(v?: number) { if (v === undefined) return this.vol; this.vol = v; return this }
        fade() { return this }
        stop() { return this }
        unload() { }
        on(ev: string, fn: Function) { (this.handlers[ev] ??= []).push(fn); return this }
        once(ev: string, fn: Function) { return this.on(ev, fn) }
        off(ev: string, fn: Function) { this.handlers[ev] = (this.handlers[ev] ?? []).filter((f) => f !== fn); return this }
    }
    return { Howl }
})

import { useAudioStore } from '@/store/AudioStore'

const base = (src: string) => src.split('/').pop()!.replace(/\?.*$/, '')
const snapshot = () => created
    .map((h) => `${base(h.opts.src[0])}|loop=${h.opts.loop}|vol=${h.opts.volume}`)
    .sort()

describe('AudioStore', () => {
    beforeEach(() => {
        setActivePinia(createPinia())
    })

    it('preloads a fixed set of howls', async () => {
        created.length = 0
        const audio = useAudioStore()
        const progress: number[] = []
        const res = await audio.preloadAllAudioWithProgress((loaded) => progress.push(loaded))
        expect(res.total).toBe(created.length)
        expect(progress.length).toBe(res.total)
        expect(snapshot()).toMatchSnapshot()
    })

    it('alternates the round loop tracks', async () => {
        const audio = useAudioStore()
        await audio.playRoundLoop()
        const r1 = created.find((h) => base(h.opts.src[0]).startsWith('game_1'))!
        const r2 = created.find((h) => base(h.opts.src[0]).startsWith('game_2'))!
        expect(r1.play).toHaveBeenCalledTimes(1)
        r1.handlers.end.forEach((fn) => fn())
        expect(r2.play).toHaveBeenCalledTimes(1)
        r2.handlers.end.forEach((fn) => fn())
        expect(r1.play).toHaveBeenCalledTimes(2)
        expect(audio.current).toBe('game_round_loop')
    })

    it('master volume scales music and sfx', async () => {
        const audio = useAudioStore()
        await audio.playMain()
        const main = created.find((h) => base(h.opts.src[0]).startsWith('theme'))!
        audio.setMusicMaster(2)
        expect(audio.musicMaster).toBe(1)
        expect(main.vol).toBe(0.5)
        audio.setMusicMaster(0.4)
        expect(main.vol).toBeCloseTo(0.2)
        audio.setSfxMaster(-1)
        expect(audio.sfxMaster).toBe(0)
    })

    it('switches tracks and skips a replay of the current track', async () => {
        const audio = useAudioStore()
        await audio.playCountDown('52')
        expect(audio.current).toBe('once:countdown_52')
        await audio.playCountDown1m()
        expect(audio.current).toBe('once:countdown_1m')
        await audio.playPackMusicOnce('cm_base', '/x/music.mp3')
        expect(audio.current).toBe('pack:cm_base')
        const pack = created.find((h) => h.opts.src[0] === '/x/music.mp3')!
        expect(pack.opts.volume).toBeCloseTo(0.5 * audio.musicMaster)
        await audio.playPackMusicOnce('cm_base', '/x/music.mp3')
        expect(pack.play).toHaveBeenCalledTimes(1)
        await audio.playWrapOnce()
        await audio.playWrapCzarOnce()
        await audio.playGameEnd()
        await audio.playIntroGame()
        await audio.playLobby()
        expect(audio.current).toBe('lobby')
    })
})
