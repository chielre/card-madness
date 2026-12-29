import { getCurrentInstance, onBeforeUnmount } from "vue"

export function getAnswerTextsFromHtml(html: string): string[] {
    const tmp = document.createElement("div")
    tmp.innerHTML = html
    return Array.from(tmp.querySelectorAll(".card-answer")).map(
        (el) => ((el as HTMLElement).innerText || el.textContent || "").trim()
    )
}

type Slot = { el: HTMLElement; fromText: string; toText: string }

export function useBlackCardTypewriter() {
    let frame: number | null = null

    function cancel() {
        if (frame !== null) {
            cancelAnimationFrame(frame)
            frame = null
        }
    }

    function run(slots: Slot[], durationMs: number, textAt: (slot: Slot, t: number) => string) {
        const start = performance.now()
        const step = (now: number) => {
            const t = Math.min(1, (now - start) / durationMs)
            slots.forEach((slot) => {
                slot.el.textContent = textAt(slot, t)
            })
            frame = t < 1 ? requestAnimationFrame(step) : null
        }
        frame = requestAnimationFrame(step)
    }

    function typeFromTo(el: HTMLElement, templateHtml: string, targetTexts: string[], durationMs: number) {
        cancel()
        el.innerHTML = templateHtml
        const answerEls = Array.from(el.querySelectorAll<HTMLElement>(".card-answer"))
        if (!answerEls.length) return

        const placeholders = getAnswerTextsFromHtml(templateHtml)
        const hasTargets = targetTexts.some((t) => !!t)

        const slots = answerEls.map((answerEl, i) => {
            const placeholder = placeholders[i] ?? ""
            const target = targetTexts[i] ?? ""
            const fromText = (hasTargets ? placeholder : (answerEl.textContent ?? placeholder)) || placeholder
            const toText = target || placeholder
            answerEl.textContent = fromText
            return { el: answerEl, fromText, toText }
        })

        run(slots, durationMs, ({ fromText, toText }, t) => {
            const count = Math.floor(fromText.length + (toText.length - fromText.length) * t)
            return toText.length >= fromText.length ? toText.slice(0, count) : fromText.slice(0, count)
        })
    }

    function typeIn(container: HTMLElement, templateHtml: string, answerHtml: string, durationMs: number) {
        cancel()
        const placeholders = getAnswerTextsFromHtml(templateHtml)
        const answerEls = Array.from(container.querySelectorAll<HTMLElement>(".card-answer"))
        const texts = getAnswerTextsFromHtml(answerHtml)
        if (!answerEls.length) return

        const slots = answerEls.map((el, i) => {
            el.textContent = placeholders[i] ?? ""
            return { el, fromText: "", toText: texts[i] || "" }
        })

        run(slots, durationMs, ({ toText }, t) => toText.slice(0, Math.floor(toText.length * t)))
    }

    if (getCurrentInstance()) onBeforeUnmount(cancel)

    return { typeFromTo, typeIn, cancel }
}
