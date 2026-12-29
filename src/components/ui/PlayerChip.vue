<script setup lang="ts">
import PersonIcon from 'vue-material-design-icons/Account.vue'
import type { ChipColor } from './colors'

withDefaults(defineProps<{
    name: string
    color?: ChipColor
    size?: 'sm' | 'md' | 'lg'
}>(), {
    color: 'purple',
    size: 'md',
})

const colors: Record<ChipColor, string> = {
    purple: 'bg-white border-purple-950 text-purple-950',
    black: 'bg-white border-black text-black',
    yellow: 'bg-yellow-300 border-black text-black',
    pink: 'bg-pink-200 border-pink-900 text-pink-900',
    blue: 'bg-blue-200 border-blue-900 text-blue-900',
    green: 'bg-green-200 border-green-900 text-green-900',
    red: 'bg-red-200 border-red-900 text-red-900',
    orange: 'bg-orange-200 border-orange-900 text-orange-900',
    teal: 'bg-teal-200 border-teal-900 text-teal-900',
}

const sizes = {
    sm: 'gap-1 text-sm border-2 border-b-4 px-2 py-1 rounded-lg',
    md: 'gap-2 text-lg border-3 border-b-6 px-3 py-2 rounded-xl',
    lg: 'gap-2 text-2xl border-4 border-b-8 px-4 py-3 rounded-xl',
} as const

const iconSizes = { sm: 16, md: 24, lg: 30 } as const
</script>

<template>
  <div class="inline-flex items-center font-black select-none" :class="[colors[color], sizes[size]]">
    <PersonIcon :size="iconSizes[size]" />
    {{ name }}
  </div>
</template>
