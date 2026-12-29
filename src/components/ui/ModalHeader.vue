<script setup lang="ts">
import IconButton from '@/components/ui/IconButton.vue'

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
        <h3 class="text-heading">{{ title }}</h3>
        <IconButton icon="Close" size="sm" :color="closeColor" :label="$t('close')" @click="emit('close')" />
    </div>
</template>
