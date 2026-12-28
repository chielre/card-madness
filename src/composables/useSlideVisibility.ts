import { getCurrentInstance, onBeforeUnmount, ref, type Ref } from "vue"
import gsap from "gsap"

export function useSlideVisibility(elRef: Ref<HTMLElement | null>, opts: { axis: "x" | "y"; offset: number }) {
    const visible = ref(true)

    function setVisible(show: boolean) {
        const el = elRef.value
        if (!el) return
        if (show === visible.value) return
        visible.value = show

        gsap.killTweensOf(el)

        if (show) {
            gsap.set(el, { pointerEvents: "auto" })
            gsap.fromTo(
                el,
                { [opts.axis]: opts.offset, autoAlpha: 0 },
                { [opts.axis]: 0, autoAlpha: 1, duration: 0.4, ease: "power2.out" }
            )
        } else {
            gsap.to(el, {
                [opts.axis]: opts.offset,
                autoAlpha: 0,
                duration: 0.35,
                ease: "power2.in",
                onComplete: () => gsap.set(el, { pointerEvents: "none" }),
            })
        }
    }

    if (getCurrentInstance()) onBeforeUnmount(() => {
        if (elRef.value) gsap.killTweensOf(elRef.value)
    })

    return { visible, setVisible }
}
