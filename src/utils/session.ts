const TOKEN_KEY = 'cm_session'
const DEVICE_KEY = 'cm_device'

const memory = new Map<string, string>()

const createToken = () =>
    Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('')

const readOrCreate = (storage: () => Storage, key: string) => {
    const known = memory.get(key)
    if (known) return known
    let token = ''
    try {
        token = storage().getItem(key) || createToken()
        storage().setItem(key, token)
    } catch {
        token = token || createToken()
    }
    memory.set(key, token)
    return token
}

// The session lives per tab, so two tabs are two players. The device id only keeps kicked players out.
export const getSessionAuth = () => ({
    token: readOrCreate(() => sessionStorage, TOKEN_KEY),
    device: readOrCreate(() => localStorage, DEVICE_KEY),
})
