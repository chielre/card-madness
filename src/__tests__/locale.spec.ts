import { afterEach, describe, expect, it, vi } from 'vitest'
import { resolveInitialLocale, setLocaleCookie } from '@/utils/locale'

const setLanguages = (languages: string[], language = languages[0] ?? '') => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(languages)
    vi.spyOn(navigator, 'language', 'get').mockReturnValue(language)
}

const clearCookie = () => {
    document.cookie = 'cm_locale=; max-age=0; path=/'
}

describe('locale', () => {
    afterEach(() => {
        vi.restoreAllMocks()
        clearCookie()
    })

    it('uses the cookie first', () => {
        setLanguages(['en-US'])
        setLocaleCookie('nl')
        expect(resolveInitialLocale(['en', 'nl'])).toBe('nl')
    })

    it('normalizes the cookie value (case + region)', () => {
        setLanguages([])
        document.cookie = 'cm_locale=NL-be; path=/'
        expect(resolveInitialLocale(['en', 'nl'])).toBe('nl')
    })

    it('falls back to the browser languages in order', () => {
        setLanguages(['fr-FR', 'nl-NL', 'en'])
        expect(resolveInitialLocale(['en', 'nl'])).toBe('nl')
    })

    it('falls back to the given fallback', () => {
        setLanguages(['fr-FR'])
        expect(resolveInitialLocale(['en', 'nl'])).toBe('en')
        expect(resolveInitialLocale(['en', 'nl'], 'nl')).toBe('nl')
    })

    it('ignores an unsupported cookie', () => {
        setLanguages(['nl'])
        setLocaleCookie('de')
        expect(resolveInitialLocale(['en', 'nl'])).toBe('nl')
    })
})
