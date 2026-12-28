const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

const toMatcher = (pattern: string) => {
    const trimmed = pattern.trim().replace(/\/+$/, "")
    if (trimmed.endsWith(":*")) {
        const base = escapeRegExp(trimmed.slice(0, -2))
        return new RegExp(`^${base}(:\\d+)?$`)
    }
    return new RegExp(`^${escapeRegExp(trimmed)}$`)
}

export const DEV_DEFAULT_ORIGINS = ["http://localhost:*", "http://127.0.0.1:*"]

export const createOriginCheck = (raw: string | undefined, { dev }: { dev: boolean }) => {
    const configured = (raw ?? "").split(",").map((o) => o.trim()).filter(Boolean)
    const patterns = configured.length ? configured : (dev ? DEV_DEFAULT_ORIGINS : [])
    const matchers = patterns.map(toMatcher)
    const warning = configured.length || dev
        ? null
        : "[cors] SERVER_WS_ORIGINS is not set: browser clients are refused. Set it to the client origin(s), e.g. https://example.com"

    return {
        warning,
        isAllowed: (origin: string | undefined) => !origin || matchers.some((m) => m.test(origin)),
    }
}
