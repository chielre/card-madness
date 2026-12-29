<script setup lang="ts">
import { computed } from 'vue'
import type { BadgeColor } from './colors'

type BadgeSize = 'sm' | 'md' | 'lg'

const props = withDefaults(defineProps<{
    color?: BadgeColor
    size?: BadgeSize
    shape?: 'pill' | 'tag'
    weight?: 'bold' | 'black'
}>(), {
    color: 'white',
    size: 'sm',
    shape: 'pill',
    weight: 'black',
})

const colorClasses: Record<BadgeColor, string> = {
    white: 'bg-white text-black',
    gray: 'bg-gray-200 text-black',
    black: 'bg-black text-white',
    purple: 'bg-purple-200 text-purple-900',
    pink: 'bg-pink-300 text-black',
    red: 'bg-red-600 text-white',
    orange: 'bg-orange-300 text-black',
    yellow: 'bg-yellow-300 text-black',
    green: 'bg-green-300 text-black',
    teal: 'bg-teal-300 text-black',
    blue: 'bg-blue-300 text-black',
}

const sizeClasses: Record<BadgeSize, string> = {
    sm: 'text-xs px-2 py-0.5 border-2 border-b-4',
    md: 'text-xs px-2 py-1 border-2 border-b-4',
    lg: 'text-sm px-2 py-1 border-4 border-b-8',
}

const classes = computed(() => [
    colorClasses[props.color],
    sizeClasses[props.size],
    props.shape === 'pill' ? 'rounded-full' : 'rounded-md uppercase',
    props.weight === 'bold' ? 'font-bold' : 'font-black',
    'border-black select-none',
])
</script>

<template>
    <span :class="classes">
        <slot />
    </span>
</template>
