import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

const howls = vi.hoisted(() => [] as { src: string; playing: () => boolean; volume: () => number }[])

vi.mock('howler', () => ({
    Howl: class {
        src: string
        current: number
        isPlaying = false
        fadeTimer: ReturnType<typeof setInterval> | undefined
        constructor({ src, volume }: { src: string[]; volume: number }) {
            this.src = src[0]
            this.current = volume
            howls.push(this)
        }
        state() { return 'loaded' }
        on() {}
        off() {}
        once() {}
        playing() { return this.isPlaying }
        play() { this.isPlaying = true }
        stop() { this.isPlaying = false; clearInterval(this.fadeTimer) }
        volume(value?: number) {
            if (value === undefined) return this.current
            clearInterval(this.fadeTimer)
            return (this.current = value)
        }
        fade(from: number, to: number, ms: number) {
            this.fadeTimer = setInterval(() => { this.current = Math.max(to, this.current - (from - to) / (ms / 10)) }, 10)
        }
    },
}))

beforeEach(() => {
    vi.useFakeTimers()
    setActivePinia(createPinia())
})
afterEach(() => { vi.useRealTimers() })

const playing = () => howls.filter((howl) => howl.playing())

it('keeps the music at the same volume, however fast the tracks follow each other', async () => {
    const { useAudioStore } = await import('@/store/AudioStore')
    const audio = useAudioStore()
    await audio.playRoundLoop()
    const [loop] = playing()
    const volume = loop.volume()

    for (let round = 0; round < 4; round += 1) {
        await audio.playCountDown('33')
        await vi.advanceTimersByTimeAsync(200)
        await audio.playWrapOnce()
        await vi.advanceTimersByTimeAsync(200)
        await audio.playWrapCzarOnce()
        await vi.advanceTimersByTimeAsync(3000)
        await audio.playRoundLoop()
        await vi.advanceTimersByTimeAsync(1000)
        expect(playing()).toEqual([loop])
        expect(loop.volume()).toBeCloseTo(volume)
    }
})

it('keeps a volume that is changed while a track fades out', async () => {
    const { useAudioStore } = await import('@/store/AudioStore')
    const audio = useAudioStore()
    await audio.playMain()
    const main = playing().at(-1)!
    await audio.playLobby()
    await vi.advanceTimersByTimeAsync(100)
    audio.setMusicMaster(1)
    await vi.advanceTimersByTimeAsync(1000)
    expect(main.volume()).toBeCloseTo(0.5)
})
