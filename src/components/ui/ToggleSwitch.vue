<script setup lang="ts">
import { computed, nextTick, ref } from "vue";

type ToggleValue = "on" | "off";

const props = withDefaults(
    defineProps<{
        modelValue: ToggleValue;
        name?: string;
        disabled?: boolean;
        size?: "sm" | "md";
    }>(),
    {
        modelValue: "on",
        name: "toggle",
        disabled: false,
        size: "md",
    }
);

const emit = defineEmits<{
    (e: "update:modelValue", value: ToggleValue): void;
}>();

const rootRef = ref<HTMLElement | null>(null);

const showModelValue = () => {
    const input = rootRef.value?.querySelector<HTMLInputElement>(`input[value="${props.modelValue}"]`);
    if (input) input.checked = true;
};

const value = computed({
    get: () => props.modelValue,
    set: (v: ToggleValue) => {
        if (props.disabled) return;
        emit("update:modelValue", v);
        void nextTick(showModelValue);
    },
});
</script>

<template>
    <div ref="rootRef" class="bg-white border-black grid grid-cols-2 select-none" :class="[size === 'sm' ? 'border-2 border-b-4 rounded-lg p-0.5 text-sm' : 'border-3 border-b-6 rounded-xl p-1', { 'opacity-50': disabled }]">
        <label class="text-center" :class="disabled ? 'cursor-not-allowed' : 'cursor-pointer'">
            <input type="radio" :name="name" class="peer hidden" value="on" v-model="value" :disabled="disabled" />
            <div class="peer-checked:bg-gray-300 font-bold transition-all ease-in-out uppercase" :class="size === 'sm' ? 'rounded-md py-1 px-4' : 'rounded-lg py-3 px-8'">
                {{ $t('toggle_on') }}
            </div>
        </label>

        <label class="text-center" :class="disabled ? 'cursor-not-allowed' : 'cursor-pointer'">
            <input type="radio" :name="name" class="peer hidden" value="off" v-model="value" :disabled="disabled" />
            <div class="peer-checked:bg-gray-300 font-bold transition-all ease-in-out uppercase" :class="size === 'sm' ? 'rounded-md py-1 px-3' : 'rounded-lg py-3 px-6'">
                {{ $t('toggle_off') }}
            </div>
        </label>
    </div>
</template>
