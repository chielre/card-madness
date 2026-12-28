<script setup lang="ts">
withDefaults(defineProps<{ type?: 'text' | 'password' }>(), { type: 'text' })
const model = defineModel<string>({ default: '' })
</script>

<template>
    <input v-model="model" :type="type" class="border-4 text-xl font-black border-black rounded-xl px-4 py-2 w-full" />
</template>
