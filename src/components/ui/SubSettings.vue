<script setup lang="ts">
import gsap from 'gsap'
import { collapseLeave, expandEnter } from '@/utils/transitionHooks'
import { prefersReducedMotion } from '@/utils/gsap'

const props = defineProps<{ open: boolean; scrollTo?: boolean }>()

const enter = (el: Element, done: () => void) => expandEnter(el, () => {
    done()
    if (props.scrollTo) el.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
    if (!prefersReducedMotion()) gsap.from(el, { backgroundColor: '#fde047', duration: 1.4, ease: 'power1.in', clearProps: 'backgroundColor' })
})
</script>

<template>
    <Transition :css="false" @enter="enter" @leave="collapseLeave">
        <div v-if="open" class="mt-3 scroll-mb-16 rounded-r-xl border-l-6 border-purple-600 bg-purple-100 p-4">
            <slot />
        </div>
    </Transition>
</template>
