import gsap from 'gsap'
import { motion, prefersReducedMotion } from '@/utils/gsap'

type Done = () => void

const ENTER_CLEAR = 'opacity,visibility,transform'
const COLLAPSE_CLEAR = 'height,marginTop,marginBottom,paddingTop,paddingBottom,overflow'

function fadeOnly(el: Element, show: boolean, done: Done) {
    gsap.killTweensOf(el)
    gsap.fromTo(el, { autoAlpha: show ? 0 : 1 }, { autoAlpha: show ? 1 : 0, ...motion.reducedFade, clearProps: show ? ENTER_CLEAR : '', onComplete: done })
}

export function popEnter(el: Element, done: Done) {
    if (prefersReducedMotion()) return fadeOnly(el, true, done)
    gsap.killTweensOf(el)
    gsap.fromTo(el, { autoAlpha: 0, scale: 0.7 }, { autoAlpha: 1, scale: 1, ...motion.pop, clearProps: ENTER_CLEAR, onComplete: done })
}

export function popLeave(el: Element, done: Done) {
    if (prefersReducedMotion()) return fadeOnly(el, false, done)
    gsap.killTweensOf(el)
    gsap.to(el, { autoAlpha: 0, scale: 0.8, ...motion.exit, onComplete: done })
}

export function expandEnter(el: Element, done: Done) {
    if (prefersReducedMotion()) return fadeOnly(el, true, done)
    gsap.killTweensOf(el)
    const { marginTop, marginBottom } = getComputedStyle(el)
    gsap.fromTo(
        el,
        { autoAlpha: 0, height: 0, marginTop: 0, marginBottom: 0, overflow: 'hidden' },
        { autoAlpha: 1, height: 'auto', marginTop, marginBottom, ...motion.enter, clearProps: `${ENTER_CLEAR},${COLLAPSE_CLEAR}`, onComplete: done },
    )
}

export function collapseLeave(el: Element, done: Done) {
    if (prefersReducedMotion()) return fadeOnly(el, false, done)
    gsap.killTweensOf(el)
    gsap.to(el, {
        autoAlpha: 0,
        height: 0,
        marginTop: 0,
        marginBottom: 0,
        paddingTop: 0,
        paddingBottom: 0,
        overflow: 'hidden',
        ...motion.exit,
        onComplete: done,
    })
}

let listBatch = 0

export function listEnter(el: Element, done: Done) {
    if (prefersReducedMotion()) return fadeOnly(el, true, done)
    if (listBatch === 0) queueMicrotask(() => (listBatch = 0))
    const delay = listBatch++ * motion.stagger
    gsap.killTweensOf(el)
    gsap.fromTo(el, { autoAlpha: 0, y: motion.offset }, { autoAlpha: 1, y: 0, ...motion.enter, delay, clearProps: ENTER_CLEAR, onComplete: done })
}

export const listLeave = collapseLeave
