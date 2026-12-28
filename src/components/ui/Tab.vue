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
</script>

<template>
    <div v-show="isActive">
        <slot />
    </div>
</template>
