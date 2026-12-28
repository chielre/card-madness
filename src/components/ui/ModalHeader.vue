<script setup lang="ts">
import BaseButton from '@/components/ui/BaseButton.vue'

withDefaults(defineProps<{
    title: string
    closeColor?: 'white' | 'pink'
}>(), {
    closeColor: 'white',
})

const emit = defineEmits<{ close: [] }>()
</script>

<template>
    <div class="flex items-center justify-between">
        <h3 class="text-2xl font-black">{{ title }}</h3>
        <BaseButton icon="Close" size="sm" :color="closeColor" @click="emit('close')" />
    </div>
</template>
