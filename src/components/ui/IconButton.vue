<script setup lang="ts">
import { computed, type Component } from 'vue'
import type { ButtonColor } from './colors'
import { icons, type IconName } from './icons'

const props = withDefaults(defineProps<{
    icon?: IconName | Component
    label?: string
    variant?: 'solid' | 'ghost'
    color?: ButtonColor
    size?: 'sm' | 'md' | 'lg'
    disabled?: boolean
}>(), {
    variant: 'solid',
    color: 'white',
    size: 'md',
    disabled: false,
})

const emit = defineEmits<{ click: [event: MouseEvent] }>()

const Icon = computed(() => (typeof props.icon === 'string' ? icons[props.icon] : props.icon))

const sizeClass = computed(() => `icon-btn-${props.size}`)
const colorClass = computed(() => (props.color === 'white' ? '' : `btn-${props.color}`))

const onClick = (event: MouseEvent) => {
    if (!props.disabled) emit('click', event)
}
</script>

<template>
    <button
        type="button"
        :disabled="disabled"
        :title="label"
        :aria-label="label"
        class="icon-btn inline-flex shrink-0 items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed"
        :class="[sizeClass, variant === 'solid' ? ['btn-animated btn-shallow', colorClass] : 'icon-btn-ghost']"
        @click="onClick"
    >
        <slot>
            <component :is="Icon" v-if="Icon" aria-hidden="true" />
        </slot>
    </button>
</template>
