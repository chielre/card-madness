let offsetMs = 0

export const syncServerClock = (serverTime: number, sentAt: number, receivedAt: number) => {
    offsetMs = serverTime - (sentAt + receivedAt) / 2
}

export const serverNow = () => Date.now() + offsetMs
