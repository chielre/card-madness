<script setup lang="ts">
defineProps<{
    title: string
    description: string
}>()
</script>

<template>
    <div class="flex flex-col gap-2 items-start">
        <div>
            <h2 class="text-label">{{ title }}</h2>
            <p class="mt-1 text-caption">{{ description }}</p>
        </div>
        <slot />
    </div>
</template>
