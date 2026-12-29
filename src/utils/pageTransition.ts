import gsap from 'gsap'
import { motion, prefersReducedMotion } from '@/utils/gsap'

const FIXED_SELECTOR = '[data-page-fixed]'
const WRAPPER_SELECTOR = '[data-page-wrapper]'

// A transform on an ancestor would unpin position: fixed children, so only animate below or beside them.
function pageContent(root: Element): HTMLElement[] {
    return Array.from(root.children).flatMap((child) => {
        if (child.matches(FIXED_SELECTOR)) return [child as HTMLElement]
        if (child.matches(WRAPPER_SELECTOR) || child.querySelector(FIXED_SELECTOR)) return pageContent(child)
        return [child as HTMLElement]
    })
}

export function onPageEnter(el: Element, done: () => void) {
    const targets = pageContent(el)
    if (!targets.length) return done()
    gsap.killTweensOf(targets)

    const reduced = prefersReducedMotion()
    const to = reduced ? { ...motion.reducedFade } : { y: 0, ...motion.enter, stagger: motion.stagger }

    gsap.fromTo(
        targets,
        { autoAlpha: 0, y: reduced ? 0 : motion.offset },
        { autoAlpha: 1, ...to, clearProps: 'opacity,visibility,transform', onComplete: done },
    )
}

export function onPageLeave(el: Element, done: () => void) {
    const targets = pageContent(el)
    if (!targets.length) return done()
    gsap.killTweensOf(targets)

    const to = prefersReducedMotion()
        ? { ...motion.reducedFade }
        : { y: -motion.offset / 2, ...motion.exit }

    gsap.to(targets, { autoAlpha: 0, ...to, onComplete: done })
}
