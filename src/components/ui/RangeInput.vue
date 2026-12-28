<script setup lang="ts">
import BaseButton from '@/components/ui/BaseButton.vue'

const props = withDefaults(defineProps<{
    min?: number
    max?: number
    step?: number
    disabled?: boolean
}>(), {
    min: 0,
    max: 100,
    step: 5,
    disabled: false,
})

const model = defineModel<number>({ required: true })

const stepBy = (direction: 1 | -1) => {
    model.value = Math.min(props.max, Math.max(props.min, model.value + direction * props.step))
}
</script>

<template>
    <div class="flex items-center justify-between gap-2">
        <BaseButton icon="Minus" size="sm" :disabled="disabled" @click="stepBy(-1)" />
        <input v-model.number="model" type="range" :min="min" :max="max" :step="step" :disabled="disabled" class="mt-2 w-full accent-black disabled:opacity-40" />
        <BaseButton icon="Plus" size="sm" :disabled="disabled" @click="stepBy(1)" />
    </div>
</template>
