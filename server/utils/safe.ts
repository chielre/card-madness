export const safe = <A extends unknown[]>(label: string, fn: (...args: A) => unknown) =>
    (...args: A) => {
        try {
            const result = fn(...args) as any
            if (result && typeof result.then === "function") {
                result.catch((err: unknown) => console.error(`[${label}]`, err))
            }
        } catch (err) {
            console.error(`[${label}]`, err)
        }
    }
