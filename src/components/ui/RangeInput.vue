<script setup lang="ts">
import { computed } from 'vue'
import { SliderRange, SliderRoot, SliderThumb, SliderTrack } from 'reka-ui'
import IconButton from '@/components/ui/IconButton.vue'

const props = withDefaults(defineProps<{
    min?: number
    max?: number
    step?: number
    disabled?: boolean
    label?: string
}>(), {
    min: 0,
    max: 100,
    step: 5,
    disabled: false,
})

const model = defineModel<number>({ required: true })

const sliderValue = computed({
    get: () => [model.value],
    set: (next: number[] | undefined) => {
        if (next?.length) model.value = next[0]
    },
})

const stepBy = (direction: 1 | -1) => {
    model.value = Math.min(props.max, Math.max(props.min, model.value + direction * props.step))
}
</script>

<template>
    <div class="flex items-center gap-3" :class="{ 'opacity-50': disabled }">
        <IconButton icon="Minus" size="sm" :disabled="disabled || model <= min" @click="stepBy(-1)" />
        <SliderRoot
            v-model="sliderValue"
            :min="min"
            :max="max"
            :step="step"
            :disabled="disabled"
            class="relative flex flex-1 items-center h-8 select-none touch-none data-disabled:cursor-not-allowed"
        >
            <SliderTrack class="relative h-4 grow overflow-hidden rounded-full bg-gray-200 border-3 border-black">
                <SliderRange class="absolute h-full bg-yellow-400" />
            </SliderTrack>
            <SliderThumb
                :aria-label="label"
                class="field block h-7 w-7 rounded-lg bg-white border-3 border-b-6 border-black cursor-grab transition-transform duration-150 hover:scale-110 active:cursor-grabbing active:scale-95 data-disabled:cursor-not-allowed"
            />
        </SliderRoot>
        <IconButton icon="Plus" size="sm" :disabled="disabled || model >= max" @click="stepBy(1)" />
    </div>
</template>
