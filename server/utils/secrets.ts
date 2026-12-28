import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto"

const SALT_BYTES = 16
const KEY_BYTES = 32

const deriveKey = (password: string, salt: Buffer, length: number) => new Promise<Buffer>((resolve, reject) => {
    scrypt(password.normalize("NFKC"), salt, length, (err, key) => err ? reject(err) : resolve(key))
})

export const hashPassword = async (password: string) => {
    const salt = randomBytes(SALT_BYTES)
    const key = await deriveKey(password, salt, KEY_BYTES)
    return `${salt.toString("base64")}:${key.toString("base64")}`
}

export const verifyPassword = async (password: string, stored: string | null) => {
    const [salt, key] = (stored ?? "").split(":").map((part) => Buffer.from(part, "base64"))
    if (!salt?.length || !key?.length) return false
    const actual = await deriveKey(password, salt, key.length)
    return timingSafeEqual(actual, key)
}

const digest = (value: string) => createHash("sha256").update(value).digest()

export const safeEqual = (a: string, b: string) => timingSafeEqual(digest(a), digest(b))
