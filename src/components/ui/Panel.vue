<script setup lang="ts">
const paddingClasses = {
    sm: 'p-4',
    md: 'p-6',
    lg: 'p-8',
} as const

withDefaults(defineProps<{
    padding?: keyof typeof paddingClasses
}>(), {
    padding: 'lg',
})
</script>

<template>
    <div class="bg-white border-4 border-b-8 rounded-xl border-black text-black" :class="paddingClasses[padding]">
        <slot />
    </div>
</template>
