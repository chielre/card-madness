<script setup lang="ts">
import { computed } from "vue"

const props = defineProps<{
  rank: 1 | 2 | 3
  name: string
  points: number
}>()

const STYLE: Record<1 | 2 | 3, string> = {
  1: "bg-yellow-200 border-4 border-b-8 border-black rounded-2xl px-6 py-6 shadow-[0_14px_24px_rgba(0,0,0,0.18)] md:order-2",
  2: "bg-slate-200 border-4 border-b-8 border-black rounded-2xl px-6 py-6 shadow-[0_10px_20px_rgba(0,0,0,0.15)] md:order-1",
  3: "bg-orange-200 border-4 border-b-8 border-black rounded-2xl px-6 py-6 shadow-[0_10px_20px_rgba(0,0,0,0.15)] md:order-3",
}

const rootClass = computed(() => `relative ${STYLE[props.rank]}`)
</script>

<template>
  <div :class="rootClass">
    <div class="absolute -top-4 left-4 w-9 h-9 rounded-full bg-black text-white flex items-center justify-center text-lg font-black">{{ rank }}</div>
    <div v-if="rank === 1" class="text-sm font-black uppercase text-yellow-900">{{ $t('winner') }}</div>
    <div class="mt-2 font-black" :class="rank === 1 ? 'text-2xl' : 'text-xl'">{{ name }}</div>
    <div class="mt-1 text-lg font-bold">{{ $t('points_short', { points }) }}</div>
  </div>
</template>
