<script setup lang="ts">
import { computed } from 'vue'
import {
    SelectContent,
    SelectIcon,
    SelectItem,
    SelectItemIndicator,
    SelectItemText,
    SelectPortal,
    SelectRoot,
    SelectTrigger,
    SelectValue,
    SelectViewport,
} from 'reka-ui'
import ChevronDown from 'vue-material-design-icons/ChevronDown.vue'
import Check from 'vue-material-design-icons/Check.vue'

type SelectValue = string | number

const props = withDefaults(defineProps<{
    modelValue: SelectValue
    options: { value: SelectValue; label: string }[]
    disabled?: boolean
    name?: string
    size?: 'sm' | 'md'
}>(), {
    disabled: false,
    name: 'select',
    size: 'md',
})

const emit = defineEmits<{ 'update:modelValue': [value: SelectValue] }>()

const optionMap = computed(() => new Map(props.options.map((option) => [String(option.value), option.value])))

const value = computed({
    get: () => String(props.modelValue ?? ''),
    set: (next: string) => emit('update:modelValue', optionMap.value.get(next) ?? next),
})
</script>

<template>
    <SelectRoot v-model="value" :name="name" :disabled="disabled">
        <SelectTrigger
            class="field group w-full flex items-center justify-between gap-2 bg-white border-black rounded-xl text-black text-left leading-tight cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
            :class="size === 'sm' ? 'border-2 border-b-4 px-3 py-2 font-bold' : 'border-3 border-b-6 px-4 py-3 text-lg font-black'"
        >
            <SelectValue class="truncate" />
            <SelectIcon as-child>
                <ChevronDown class="shrink-0 transition-transform duration-200 group-data-[state=open]:rotate-180" />
            </SelectIcon>
        </SelectTrigger>

        <SelectPortal>
            <SelectContent
                position="popper"
                :side-offset="8"
                class="select-content z-100 min-w-(--reka-select-trigger-width) max-h-(--reka-select-content-available-height) overflow-hidden bg-white border-3 border-b-6 border-black rounded-xl"
            >
                <SelectViewport class="p-1">
                    <SelectItem
                        v-for="option in options"
                        :key="String(option.value)"
                        :value="String(option.value)"
                        class="flex items-center justify-between gap-3 px-3 py-2 rounded-lg font-bold text-black cursor-pointer outline-none select-none data-highlighted:bg-yellow-300 data-[state=checked]:font-black"
                    >
                        <SelectItemText>{{ option.label }}</SelectItemText>
                        <SelectItemIndicator>
                            <Check class="h-5 w-5" />
                        </SelectItemIndicator>
                    </SelectItem>
                </SelectViewport>
            </SelectContent>
        </SelectPortal>
    </SelectRoot>
</template>
