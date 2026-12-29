import { defineStore } from 'pinia'
import { Howl } from 'howler'
import { clamp01 } from '@/utils/math'

import themeMusic from '@assets/audio/theme.mp3'
import lobbyMusic from '@assets/audio/waiting_lobby.mp3'
import countDown52 from '@assets/audio/countdown_52.mp3'
import countDown33 from '@assets/audio/countdown_33.mp3'
import introGameMusic from '@assets/audio/intro_game.mp3'
import gameRound1Music from '@assets/audio/game_1.mp3'
import gameRound2Music from '@assets/audio/game_2.mp3'
import wrapMusic from '@assets/audio/wrap-2.mp3'
import gameEndMusic from '@assets/audio/game_end.mp3'
import countDown1m from '@assets/audio/countdown1m.mp3'
import wrapCzarMusic from '@assets/audio/wrap_czar.mp3'

type Track = string | null
type Seconds = '52' | '33'

const MUSIC_BASE_VOLUME = 0.5
const SFX_BASE_VOLUME = 0.7
const ONE_SHOT_BASE_VOLUME = 0.5
const FADE_OUT_MS = 400

const MUSIC = {
  main: { src: themeMusic, loop: true },
  lobby: { src: lobbyMusic, loop: true },
  intro_game: { src: introGameMusic, loop: false },
  game_round_1: { src: gameRound1Music, loop: false },
  game_round_2: { src: gameRound2Music, loop: false },
  game_end: { src: gameEndMusic, loop: false },
} as const
type MusicKey = keyof typeof MUSIC

const MUSIC_EFFECTS = {
  countdown_52: countDown52,
  countdown_33: countDown33,
  countdown_1m: countDown1m,
  wrap: wrapMusic,
  wrap_czar: wrapCzarMusic,
} as const
type MusicEffectKey = keyof typeof MUSIC_EFFECTS

const globUrls = (files: Record<string, string>) => Object.values(files)
const swooshUrls = globUrls(import.meta.glob('@/assets/audio/effects/swoosh-*.mp3', { eager: true, import: 'default' }) as Record<string, string>)
const popUrls = globUrls(import.meta.glob('@/assets/audio/effects/pop-*.mp3', { eager: true, import: 'default' }) as Record<string, string>)

type KeyedHowl = { howl: Howl; base: number }

const musicHowls = new Map<MusicKey, Howl>()
const musicEffectHowls = new Map<string, KeyedHowl>()
const effectHowls = new Map<string, KeyedHowl>()
let musicOneShot: { id: string; howl: Howl } | null = null
let roundLoopActive = false

const loadPromises = new WeakMap<Howl, Promise<void>>()
const fadeStopTimers = new Map<Howl, { timer: number; volume: number }>()

const pickRandom = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)]
const volumeFor = (enabled: boolean, master: number, base: number) => (enabled ? base * master : 0)

function waitForLoad(howl: Howl) {
  const existing = loadPromises.get(howl)
  if (existing) return existing

  const p = new Promise<void>((resolve, reject) => {
    if (howl.state() === 'loaded') return resolve()

    const onLoad = () => { cleanup(); resolve() }
    const onError = (_id: number, err: unknown) => { cleanup(); reject(err) }

    const cleanup = () => {
      howl.off('load', onLoad)
      howl.off('loaderror', onError)
    }

    howl.once('load', onLoad)
    howl.once('loaderror', onError)
  })

  loadPromises.set(howl, p)
  return p
}

function setHowlVolume(howl: Howl, volume: number) {
  const pending = fadeStopTimers.get(howl)
  if (pending) pending.volume = volume
  else howl.volume(volume)
}

function fadeOutHowl(howl: Howl, duration = FADE_OUT_MS) {
  if (fadeStopTimers.has(howl) || !howl.playing()) return
  const currentVolume = howl.volume()
  howl.fade(currentVolume, 0, duration)

  const timer = window.setTimeout(() => {
    const volume = fadeStopTimers.get(howl)?.volume ?? currentVolume
    fadeStopTimers.delete(howl)
    howl.stop()
    howl.volume(volume)
  }, duration + 20)
  fadeStopTimers.set(howl, { timer, volume: currentVolume })
}

function playHowl(howl: Howl) {
  const pending = fadeStopTimers.get(howl)
  if (pending) {
    window.clearTimeout(pending.timer)
    fadeStopTimers.delete(howl)
    howl.stop()
    howl.volume(pending.volume)
  }
  howl.play()
}

function stopMusicHowls() {
  musicHowls.forEach((h) => fadeOutHowl(h))
  musicEffectHowls.forEach(({ howl }) => fadeOutHowl(howl))
  if (musicOneShot) fadeOutHowl(musicOneShot.howl)
}

function stopSfxHowls() {
  effectHowls.forEach(({ howl }) => fadeOutHowl(howl))
}

function applyMusicVolumes(enabled: boolean, master: number) {
  musicHowls.forEach((h) => setHowlVolume(h, volumeFor(enabled, master, MUSIC_BASE_VOLUME)))
  musicEffectHowls.forEach(({ howl, base }) => setHowlVolume(howl, volumeFor(enabled, master, base)))
  if (musicOneShot) setHowlVolume(musicOneShot.howl, volumeFor(enabled, master, ONE_SHOT_BASE_VOLUME))
}

function applySfxVolumes(enabled: boolean, master: number) {
  effectHowls.forEach(({ howl, base }) => setHowlVolume(howl, volumeFor(enabled, master, base)))
}

function ensureKeyed(map: Map<string, KeyedHowl>, key: string, src: string, base: number, volume: number) {
  const existing = map.get(key)
  if (existing) {
    existing.base = base
    setHowlVolume(existing.howl, volume)
    return existing.howl
  }
  const howl = new Howl({ src: [src], loop: false, volume })
  map.set(key, { howl, base })
  return howl
}

function onRound1End() {
  if (!roundLoopActive) return
  musicHowls.get('game_round_2')?.play()
}

function onRound2End() {
  if (!roundLoopActive) return
  musicHowls.get('game_round_1')?.play()
}

function wireRoundLoopHandlers(round1: Howl, round2: Howl) {
  round1.off('end', onRound1End)
  round2.off('end', onRound2End)
  round1.on('end', onRound1End)
  round2.on('end', onRound2End)
}

export const useAudioStore = defineStore('audio', {
  state: () => ({
    current: null as Track,
    musicEnabled: true,
    sfxEnabled: true,
    musicMaster: .5,
    sfxMaster: .5,
  }),
  actions: {
    setMusicEnabled(enabled: boolean) {
      this.musicEnabled = enabled
      applyMusicVolumes(enabled, this.musicMaster)
      if (!enabled) {
        stopMusicHowls()
        this.current = null
      }
    },
    setSfxEnabled(enabled: boolean) {
      this.sfxEnabled = enabled
      applySfxVolumes(enabled, this.sfxMaster)
      if (!enabled) stopSfxHowls()
    },
    setMusicMaster(value: number) {
      this.musicMaster = clamp01(value)
      applyMusicVolumes(this.musicEnabled, this.musicMaster)
    },
    setSfxMaster(value: number) {
      this.sfxMaster = clamp01(value)
      applySfxVolumes(this.sfxEnabled, this.sfxMaster)
      this.playPop()
    },

    ensureMusic(key: MusicKey) {
      let howl = musicHowls.get(key)
      if (!howl) {
        const { src, loop } = MUSIC[key]
        howl = new Howl({ src: [src], loop, volume: volumeFor(this.musicEnabled, this.musicMaster, MUSIC_BASE_VOLUME) })
        musicHowls.set(key, howl)
      }
      return howl
    },
    ensureMusicEffect(key: MusicEffectKey, volume = SFX_BASE_VOLUME) {
      return ensureKeyed(musicEffectHowls, key, MUSIC_EFFECTS[key], volume, volumeFor(this.musicEnabled, this.musicMaster, volume))
    },
    ensureEffect(key: string, src: string, volume = SFX_BASE_VOLUME) {
      return ensureKeyed(effectHowls, key, src, volume, volumeFor(this.sfxEnabled, this.sfxMaster, volume))
    },
    ensureMusicOneShot(id: string, src: string) {
      if (musicOneShot && musicOneShot.id === id) return musicOneShot.howl
      musicOneShot?.howl.unload()
      const howl = new Howl({ src: [src], loop: false, volume: volumeFor(this.musicEnabled, this.musicMaster, ONE_SHOT_BASE_VOLUME) })
      musicOneShot = { id, howl }
      return howl
    },

    readyCountDown(seconds: Seconds) {
      return waitForLoad(this.ensureMusicEffect(`countdown_${seconds}`))
    },

    stopAll() {
      roundLoopActive = false
      stopMusicHowls()
      stopSfxHowls()
    },

    async switchTo(track: string, getHowl: () => Howl) {
      if (!this.musicEnabled) return
      if (this.current === track) return
      this.stopAll()
      const howl = getHowl()
      await waitForLoad(howl)
      playHowl(howl)
      this.current = track
    },

    playMain() { return this.switchTo('main', () => this.ensureMusic('main')) },
    playLobby() { return this.switchTo('lobby', () => this.ensureMusic('lobby')) },
    playIntroGame() { return this.switchTo('intro_game', () => this.ensureMusic('intro_game')) },
    playGameEnd() { return this.switchTo('game_end', () => this.ensureMusic('game_end')) },
    playCountDown(seconds: Seconds) {
      return this.switchTo(`once:countdown_${seconds}`, () => this.ensureMusicEffect(`countdown_${seconds}`))
    },
    playCountDown1m() { return this.switchTo('once:countdown_1m', () => this.ensureMusicEffect('countdown_1m')) },
    playWrapOnce() { return this.switchTo('once:wrap', () => this.ensureMusicEffect('wrap')) },
    playWrapCzarOnce() { return this.switchTo('once:wrap_czar', () => this.ensureMusicEffect('wrap_czar')) },
    playPackMusicOnce(key: string, src: string) {
      return this.switchTo(`pack:${key}`, () => this.ensureMusicOneShot(`pack:${key}`, src))
    },

    async playRoundLoop() {
      if (!this.musicEnabled) return
      if (this.current === 'game_round_loop' && roundLoopActive) return
      this.stopAll()
      const round1 = this.ensureMusic('game_round_1')
      const round2 = this.ensureMusic('game_round_2')
      await Promise.all([waitForLoad(round1), waitForLoad(round2)])
      wireRoundLoopHandlers(round1, round2)
      roundLoopActive = true
      playHowl(round1)
      this.current = 'game_round_loop'
    },

    async playRandomEffect(prefix: string, urls: string[]) {
      if (!this.sfxEnabled) return
      if (!urls.length) return
      const src = pickRandom(urls)
      const howl = this.ensureEffect(`${prefix}:${src}`, src)
      await waitForLoad(howl)
      playHowl(this.ensureEffect(`${prefix}:${src}`, src))
    },
    playReadySwoosh() { return this.playRandomEffect('swoosh', swooshUrls) },
    playPop() { return this.playRandomEffect('pop', popUrls) },

    async preloadAllAudioWithProgress(onProgress?: (loaded: number, total: number) => void) {
      const howls = new Set<Howl>()

      ;(Object.keys(MUSIC) as MusicKey[]).forEach((key) => howls.add(this.ensureMusic(key)))
      ;(Object.keys(MUSIC_EFFECTS) as MusicEffectKey[]).forEach((key) => howls.add(this.ensureMusicEffect(key)))
      swooshUrls.forEach((src) => howls.add(this.ensureEffect(`swoosh:${src}`, src)))
      popUrls.forEach((src) => howls.add(this.ensureEffect(`pop:${src}`, src)))

      const items = Array.from(howls)
      const total = items.length
      let loaded = 0

      const jobs = items.map((howl) =>
        waitForLoad(howl).finally(() => {
          loaded += 1
          onProgress?.(loaded, total)
        })
      )

      await Promise.allSettled(jobs)
      return { loaded, total }
    },
  },
})
