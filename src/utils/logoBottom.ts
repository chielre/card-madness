const SAMPLE_WIDTH = 100
const MIN_ALPHA = 40

const cache = new Map<string, Promise<number>>()

/** Where the visible part of an RGBA image ends, from 0 (top) to 1 (bottom). */
export function visibleBottom(pixels: ArrayLike<number>, width: number, height: number): number {
    for (let i = width * height * 4 - 1; i >= 0; i -= 4) {
        if (pixels[i] > MIN_ALPHA) return (Math.floor(i / (width * 4)) + 1) / height
    }
    return 1
}

async function measure(url: string): Promise<number> {
    const image = new Image()
    image.crossOrigin = "anonymous"
    await new Promise((resolve, reject) => {
        image.onload = resolve
        image.onerror = reject
        image.src = url
    })
    const canvas = document.createElement("canvas")
    canvas.width = SAMPLE_WIDTH
    canvas.height = Math.max(1, Math.round(SAMPLE_WIDTH * image.naturalHeight / image.naturalWidth))
    const context = canvas.getContext("2d")!
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    return visibleBottom(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)
}

export function getLogoBottom(url: string): Promise<number> {
    if (!cache.has(url)) cache.set(url, measure(url).catch(() => 1))
    return cache.get(url)!
}
