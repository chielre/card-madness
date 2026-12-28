<script setup lang="ts">
defineProps<{
    title: string
    description: string
}>()
</script>

<template>
    <div class="flex flex-col gap-2 items-start">
        <div>
            <h2 class="font-bold text-lg">{{ title }}</h2>
            <p class="mt-1 text-sm text-gray-600">{{ description }}</p>
        </div>
        <slot />
    </div>
</template>
