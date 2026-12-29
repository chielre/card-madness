import { onBeforeUnmount, onMounted, ref, watchEffect } from 'vue'
import { boardScale } from '@/utils/stoneLayout'

const VARIABLES = ['--ui', '--list', '--list-y', '--hand', '--u', '--black-card', '--stone-y', '--hand-overlap', '--hand-sink']

/** Cards that fly around are appended to <body>, so the scale is set on the root element. */
export function useBoardScale(handSize: () => number, players: () => number) {
    const width = ref(window.innerWidth)
    const height = ref(window.innerHeight)
    const scale = ref(boardScale(width.value, height.value, handSize(), players()))

    const measure = () => {
        width.value = window.innerWidth
        height.value = window.innerHeight
    }

    watchEffect(() => {
        const next = boardScale(width.value, height.value, handSize(), players())
        scale.value = next
        const values = [next.ui, next.list, `${next.listY}px`, next.hand, `${next.u}px`, next.blackCard, `${next.stoneY}px`, `${next.handOverlap}px`, `${next.handSink}px`]
        VARIABLES.forEach((name, i) => document.documentElement.style.setProperty(name, String(values[i])))
    })

    onMounted(() => window.addEventListener('resize', measure))
    onBeforeUnmount(() => {
        window.removeEventListener('resize', measure)
        VARIABLES.forEach((name) => document.documentElement.style.removeProperty(name))
    })

    return { scale, width, height }
}
