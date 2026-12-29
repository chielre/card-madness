export function sortByPoints<T extends { name: string }>(
    list: readonly T[],
    getPoints: (item: T) => number = (item) => (item as { points?: number }).points ?? 0,
): T[] {
    return [...list].sort((a, b) => {
        const diff = getPoints(b) - getPoints(a)
        if (diff !== 0) return diff
        return a.name.localeCompare(b.name)
    })
}
