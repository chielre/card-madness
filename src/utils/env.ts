const FLAGS = {
    SKIP_MAKER_INTRO: import.meta.env.SKIP_MAKER_INTRO,
    DEV_SKIP_MUSIC_PRELOAD: import.meta.env.DEV_SKIP_MUSIC_PRELOAD,
}
type FlagKey = keyof typeof FLAGS

export const isDev = import.meta.env.STAGE === 'development'

export const flag = (key: FlagKey) => String(FLAGS[key]) === '1'

export const devFlag = (key: FlagKey) => isDev && flag(key)
