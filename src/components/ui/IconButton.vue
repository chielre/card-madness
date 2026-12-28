<script setup lang="ts">
withDefaults(defineProps<{
    size?: 'sm' | 'md'
}>(), {
    size: 'md',
})
</script>

<template>
    <button type="button" class="flex items-center justify-center hover:bg-gray-200 rounded-lg" :class="size === 'sm' ? 'w-7 h-7' : 'w-10 h-10'">
        <slot />
    </button>
</template>
