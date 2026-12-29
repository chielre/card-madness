<script setup lang="ts">
const model = defineModel<string>({ default: '' })
</script>

<template>
    <input v-model="model" type="text" class="border-4 text-xl font-black border-black rounded-xl px-4 py-2 w-full" />
</template>
