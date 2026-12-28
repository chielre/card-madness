import { describe, expect, it } from 'vitest'
import { formatBytes, formatDuration } from '@/utils/format'

describe('format', () => {
    it('formatDuration skips leading zero units', () => {
        expect(formatDuration(5)).toBe('0m 5s')
        expect(formatDuration(3725)).toBe('1h 2m 5s')
        expect(formatDuration(90_061)).toBe('1d 1h 1m 1s')
    })

    it('formatBytes shows megabytes', () => {
        expect(formatBytes(1024 * 1024 * 1.5)).toBe('1.5 MB')
    })
})
