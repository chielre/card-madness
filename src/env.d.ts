/// <reference types="vite/client" />

declare module '*.vue' {
    import type { DefineComponent } from 'vue'
    const component: DefineComponent<{}, {}, any>
    export default component
}

declare module 'howler' {
    export type HowlOptions = { src: string[]; loop?: boolean; volume?: number; html5?: boolean; preload?: boolean }
    export class Howl {
        constructor(options: HowlOptions)
        play(id?: number): number
        stop(id?: number): this
        unload(): void
        playing(id?: number): boolean
        state(): 'unloaded' | 'loading' | 'loaded'
        volume(): number
        volume(value: number, id?: number): this
        fade(from: number, to: number, duration: number, id?: number): this
        on(event: string, fn: (...args: any[]) => void, id?: number): this
        once(event: string, fn: (...args: any[]) => void, id?: number): this
        off(event?: string, fn?: (...args: any[]) => void, id?: number): this
    }
}

interface ImportMetaEnv {
    readonly VITE_WS_SERVER_URL?: string
    readonly STAGE?: string
    readonly SKIP_MAKER_INTRO?: string
    readonly DEV_SKIP_INTRO?: string
    readonly DEV_SKIP_MUSIC_PRELOAD?: string
    readonly DEV_SKIP_NAME?: string
    readonly DEV_PHASE_BUTTONS?: string
}

interface ImportMeta {
    readonly env: ImportMetaEnv
}
