<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import gsap from 'gsap'
import { prefersReducedMotion } from '@/utils/gsap'

const starLayers = [
    { name: 'far', cursorShift: 4 },
    { name: 'mid', cursorShift: 10 },
    { name: 'near', cursorShift: 20 },
    { name: 'twinkle', cursorShift: 14 },
]

const twinkles = [
    { left: 8, top: 22, size: 6, duration: 5.2, delay: 0.8 },
    { left: 21, top: 71, size: 5, duration: 6.4, delay: 3.1 },
    { left: 33, top: 12, size: 5, duration: 4.6, delay: 2.2 },
    { left: 46, top: 88, size: 6, duration: 7.1, delay: 5.5 },
    { left: 63, top: 28, size: 5, duration: 5.8, delay: 4.4 },
    { left: 74, top: 66, size: 7, duration: 6.7, delay: 1.5 },
    { left: 86, top: 14, size: 6, duration: 4.9, delay: 3.7 },
    { left: 94, top: 81, size: 5, duration: 6.1, delay: 0.3 },
]

const layerRefs = ref<HTMLElement[]>([])
let moveLayers: ((x: number, y: number) => void)[] = []

const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return
    const x = (event.clientX / window.innerWidth) * 2 - 1
    const y = (event.clientY / window.innerHeight) * 2 - 1
    moveLayers.forEach((move) => move(x, y))
}

onMounted(() => {
    if (prefersReducedMotion()) return

    moveLayers = layerRefs.value.map((el, index) => {
        const shift = starLayers[index].cursorShift
        const toX = gsap.quickTo(el, 'x', { duration: 1.2, ease: 'power2.out' })
        const toY = gsap.quickTo(el, 'y', { duration: 1.2, ease: 'power2.out' })
        return (x, y) => {
            toX(-x * shift)
            toY(-y * shift)
        }
    })
    window.addEventListener('pointermove', onPointerMove, { passive: true })
})

onBeforeUnmount(() => {
    window.removeEventListener('pointermove', onPointerMove)
    gsap.killTweensOf(layerRefs.value)
})
</script>

<template>
    <div aria-hidden="true" class="pointer-events-none">
        <div class="bg-noise"></div>
        <div class="bg-grid"></div>
        <div v-for="layer in starLayers" :key="layer.name" ref="layerRefs" class="bg-stars-layer">
            <template v-if="layer.name === 'twinkle'">
                <span
                    v-for="star in twinkles"
                    :key="star.left"
                    class="bg-twinkle"
                    :style="{ left: `${star.left}%`, top: `${star.top}%`, width: `${star.size}px`, height: `${star.size}px`, animationDuration: `${star.duration}s`, animationDelay: `-${star.delay}s` }"
                ></span>
            </template>
            <div v-else class="bg-stars" :class="`bg-stars-${layer.name}`"></div>
        </div>
    </div>
</template>
