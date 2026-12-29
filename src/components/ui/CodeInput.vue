<script setup lang="ts">
import { computed, ref } from 'vue'
import { PinInputInput, PinInputRoot } from 'reka-ui'

defineProps<{
    length: number
    label: string
    disabled?: boolean
}>()

const emit = defineEmits<{ complete: [] }>()
const model = defineModel<string>({ default: '' })

const rootRef = ref<InstanceType<typeof PinInputRoot> | null>(null)

const digits = computed({
    get: () => Array.from(model.value, Number),
    set: (next: number[]) => {
        model.value = next.join('')
    },
})

defineExpose({
    focus: () => rootRef.value?.$el.querySelector('input')?.focus(),
})
</script>

<template>
    <PinInputRoot
        ref="rootRef"
        v-model="digits"
        type="number"
        otp
        role="group"
        :aria-label="label"
        :disabled="disabled"
        class="relative flex gap-2 sm:gap-3"
        @complete="emit('complete')"
    >
        <PinInputInput
            v-for="position in length"
            :key="position"
            :index="position - 1"
            :aria-label="`${label} ${position}/${length}`"
            autocomplete="off"
            class="field h-16 w-full min-w-0 flex-1 rounded-xl border-4 border-black bg-white text-center text-3xl font-black disabled:opacity-50"
        />
    </PinInputRoot>
</template>
