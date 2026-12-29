export function cssAttr(value: unknown): string {
    return String(value ?? '').replace(/["\\]/g, '\\$&').replace(/[\n\r\f]/g, ' ')
}

export function makeRefSetter(map: Map<string, HTMLElement>) {
    return (el: unknown, id: string) => {
        if (!id) return
        if (el) map.set(id, el as HTMLElement)
        else map.delete(id)
    }
}
