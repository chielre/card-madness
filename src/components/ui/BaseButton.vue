<script setup lang="ts">
import { computed, useSlots } from 'vue'

import { popEnter, popLeave } from '@/utils/transitionHooks'
import Badge from './Badge.vue'
import type { BadgeColor, ButtonColor } from './colors'
import { icons, type IconName } from './icons'

type ButtonType = 'animated' | 'block'
type ButtonSize = 'md' | 'lg' | 'sm'

const props = withDefaults(defineProps<{
  type?: ButtonType
  color?: ButtonColor
  size?: ButtonSize
  disabled?: boolean
  icon?: IconName
  iconPosition?: 'left' | 'right'
  iconClass?: string
  badge?: string | number
  badgeColor?: BadgeColor
}>(), {
  type: 'animated',
  color: 'white',
  size: 'md',
  disabled: false,
  iconPosition: 'left',
  iconClass: 'h-5 w-5',
  badgeColor: 'white',
})

const emit = defineEmits<{ click: [] }>()

const Icon = computed(() => (props.icon ? icons[props.icon] : null))
const isIconOnly = computed(() => !!props.icon && !useSlots().default)


const onClick = () => {
  if (props.disabled) return
  emit('click')
}

const baseClasses = 'btn'

const typeClasses = computed(() => {
  switch (props.type) {
    case 'block':
      return 'btn-block'
    default:
      return 'btn-animated'
  }
})

const sizeClasses = computed(() => {
  switch (props.size) {
    case 'lg':
      return 'btn-lg'
    case 'sm':
      return 'btn-sm'
    default:
      return 'btn-md'
  }
})

const iconGap = computed(() => (props.icon ? 'gap-2' : ''))
</script>

<template>
  <button :class="[
    baseClasses,
    typeClasses,
    `btn-${color}`,
    sizeClasses,
    iconGap,
    'inline-flex items-center justify-center',
    {
      'opacity-50 cursor-not-allowed': disabled,
      'btn-icon-only': isIconOnly,
      'relative': badge !== undefined,
    }
  ]" :disabled="disabled" @click="onClick">
    <component v-if="Icon && iconPosition === 'left'" :is="Icon" :class="iconClass" aria-hidden="true" />
    <slot />
    <component v-if="Icon && iconPosition === 'right'" :is="Icon" :class="iconClass" aria-hidden="true" />
    <Transition :css="false" @enter="popEnter" @leave="popLeave">
      <Badge v-if="badge !== undefined" class="absolute -top-3 -right-4 text-shadow-none" shape="tag" :color="badgeColor" :size="size === 'sm' ? 'sm' : 'lg'">{{ badge }}</Badge>
    </Transition>
  </button>
</template>
