import { randomInt as cryptoRandomInt } from "node:crypto"

export const randomInt = (max: number) => Math.floor(Math.random() * max)

export const secureRandomInt = (min: number, max: number) => cryptoRandomInt(min, max)

export const pickRandom = <T>(items: readonly T[]): T | undefined => items[randomInt(items.length)]

export const pickRandomDistinct = <T>(items: readonly T[], count: number): T[] => {
    const pool = [...items]
    const picked: T[] = []
    while (picked.length < count && pool.length) {
        picked.push(pool.splice(randomInt(pool.length), 1)[0])
    }
    return picked
}

export const shuffle = <T>(items: readonly T[]): T[] => {
    const out = [...items]
    for (let i = out.length - 1; i > 0; i -= 1) {
        const j = randomInt(i + 1)
        ;[out[i], out[j]] = [out[j], out[i]]
    }
    return out
}
