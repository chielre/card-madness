<script setup lang="ts">
import { inject, onMounted, computed } from "vue";
import { TABS_KEY } from "./tabs";

const props = defineProps<{
    name: string;
    label: string;
}>();

const tabs = inject(TABS_KEY);

onMounted(() => {
    tabs?.registerTab({ name: props.name, label: props.label });
});

const isActive = computed(() => tabs?.active.value === props.name);

const stackClasses = {
    never: { base: '', hidden: 'hidden' },
    always: { base: 'col-start-1 row-start-1', hidden: 'invisible' },
    'below-lg': { base: 'max-lg:col-start-1 max-lg:row-start-1', hidden: 'max-lg:invisible lg:hidden' },
} as const

const classes = computed(() => {
    const stack = stackClasses[tabs?.stableHeight ?? 'never']
    return ['min-w-0', stack.base, isActive.value ? '' : stack.hidden]
});
</script>

<template>
    <div :class="classes" :aria-hidden="!isActive" :inert="!isActive">
        <slot />
    </div>
</template>
