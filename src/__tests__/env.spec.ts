import { describe, expect, it } from 'vitest'
import { devFlag, flag, isDev } from '@/utils/env'

describe('utils/env', () => {
    it('devFlag is flag gated by STAGE=development', () => {
        for (const key of ['DEV_SKIP_INTRO', 'DEV_SKIP_MUSIC_PRELOAD', 'DEV_SKIP_NAME', 'DEV_PHASE_BUTTONS'] as const) {
            expect(devFlag(key)).toBe(isDev && flag(key))
        }
    })
    it('flag compares with "1"', () => {
        expect(flag('SKIP_MAKER_INTRO')).toBe(String(import.meta.env.SKIP_MAKER_INTRO) === '1')
    })
})
