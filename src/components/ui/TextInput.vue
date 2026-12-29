<script setup lang="ts">
withDefaults(defineProps<{
    type?: 'text' | 'password'
    size?: 'sm' | 'md'
}>(), {
    type: 'text',
    size: 'md',
})
const model = defineModel<string>({ default: '' })
</script>

<template>
    <input
        v-model="model"
        :type="type"
        class="field w-full bg-white font-black border-black rounded-xl"
        :class="size === 'sm' ? 'border-3 text-base px-3 py-1.5' : 'border-4 text-xl px-4 py-2'"
    />
</template>
