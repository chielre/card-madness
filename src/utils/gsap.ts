import gsap from 'gsap'
import { CustomEase } from 'gsap/CustomEase'

gsap.registerPlugin(CustomEase)
CustomEase.create('readyBounce', '0.16,1.45,0.34,1')
CustomEase.create('cardBounce', '0.18,1.4,0.35,1')

export const motion = {
    enter: { duration: 0.45, ease: 'power2.out' },
    exit: { duration: 0.25, ease: 'power2.in' },
    pop: { duration: 0.35, ease: 'back.out(1.6)' },
    stagger: 0.06,
    offset: 24,
    reducedFade: { duration: 0.15, ease: 'none' },
} as const

export function prefersReducedMotion() {
    return typeof window !== 'undefined'
        && typeof window.matchMedia === 'function'
        && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function killTweensWithin(root: Element | null | undefined) {
    if (!root) return
    gsap.killTweensOf([root, ...Array.from(root.querySelectorAll('*'))])
}
