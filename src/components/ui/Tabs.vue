<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, provide, ref, watch } from 'vue'
import gsap from 'gsap'
import { TABS_KEY, type TabDef, type TabsStableHeight } from './tabs'
import { motion, prefersReducedMotion } from '@/utils/gsap'

const props = withDefaults(defineProps<{ stableHeight?: TabsStableHeight }>(), { stableHeight: 'never' })

const tabs = ref<TabDef[]>([])
const active = ref<string | null>(null)

const barRef = ref<HTMLElement | null>(null)
const indicatorRef = ref<HTMLElement | null>(null)
const buttonRefs = new Map<string, HTMLElement>()
let placed = false

const registerTab = (tab: TabDef) => {
    if (!tabs.value.find(t => t.name === tab.name)) {
        tabs.value.push(tab)
        if (!active.value) active.value = tab.name
    }
}

provide(TABS_KEY, { registerTab, active, stableHeight: props.stableHeight })

const setButtonRef = (name: string) => (el: unknown) => {
    if (el instanceof HTMLElement) buttonRefs.set(name, el)
    else buttonRefs.delete(name)
}

const moveIndicator = (animate: boolean) => {
    const indicator = indicatorRef.value
    const button = active.value ? buttonRefs.get(active.value) : null
    if (!indicator || !button || !button.offsetWidth) return
    const target = { x: button.offsetLeft, y: button.offsetTop, width: button.offsetWidth, height: button.offsetHeight }
    gsap.killTweensOf(indicator)
    if (!animate || !placed || prefersReducedMotion()) gsap.set(indicator, { ...target, visibility: 'visible' })
    else gsap.to(indicator, { ...target, ...motion.pop })
    placed = true
}

watch(active, () => nextTick(() => moveIndicator(true)))
watch(() => tabs.value.length, () => nextTick(() => moveIndicator(false)))

let resizeObserver: ResizeObserver | null = null

onMounted(() => {
    nextTick(() => moveIndicator(false))
    if (typeof ResizeObserver !== 'undefined' && barRef.value) {
        resizeObserver = new ResizeObserver(() => moveIndicator(false))
        resizeObserver.observe(barRef.value)
    }
})

onBeforeUnmount(() => {
    resizeObserver?.disconnect()
    if (indicatorRef.value) gsap.killTweensOf(indicatorRef.value)
})
</script>

<template>
    <div class="col-span-2 space-y-8 max-h-full">
        <div ref="barRef" class="sticky top-0 z-10 bg-gray-200 rounded-xl p-1 gap-2 grid grid-cols-2">
            <div ref="indicatorRef" class="invisible absolute top-0 left-0 bg-white border-2 border-b-4 border-gray-500 rounded-lg pointer-events-none" aria-hidden="true" />
            <button
                v-for="tab in tabs"
                :key="tab.name"
                :ref="setButtonRef(tab.name)"
                type="button"
                class="relative px-6 py-2 border-2 border-b-4 border-transparent font-black rounded-lg text-center transition-colors duration-200"
                :class="active === tab.name ? 'text-gray-500 cursor-default' : 'text-gray-400 hover:bg-gray-300 cursor-pointer'"
                @click="active = tab.name"
            >
                {{ tab.label }}
            </button>
        </div>

        <div class="grid">
            <slot />
        </div>
    </div>
</template>
