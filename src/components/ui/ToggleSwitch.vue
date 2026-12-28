<script setup lang="ts">
import { computed } from "vue";

type ToggleValue = "on" | "off";

const props = withDefaults(
    defineProps<{
        modelValue: ToggleValue;
        name?: string;
        disabled?: boolean;
    }>(),
    {
        modelValue: "on",
        name: "toggle",
        disabled: false,
    }
);

const emit = defineEmits<{
    (e: "update:modelValue", value: ToggleValue): void;
}>();

const value = computed({
    get: () => props.modelValue,
    set: (v: ToggleValue) => {
        if (props.disabled) return;
        emit("update:modelValue", v);
    },
});
</script>

<template>
    <div class="bg-white border-3 border-b-6 rounded-xl border-black grid grid-cols-2 p-1" :class="disabled ? 'opacity-50' : ''">
        <label class="text-center" :class="disabled ? 'cursor-not-allowed' : 'cursor-pointer'">
            <input type="radio" :name="name" class="peer hidden" value="on" v-model="value" :disabled="disabled" />
            <div class="peer-checked:bg-gray-300 rounded-lg font-bold py-3 px-8  transition-all ease-in-out uppercase">
                {{ $t('toggle_on') }}
            </div>
        </label>

        <label class="text-center" :class="disabled ? 'cursor-not-allowed' : 'cursor-pointer'">
            <input type="radio" :name="name" class="peer hidden" value="off" v-model="value" :disabled="disabled" />
            <div class="peer-checked:bg-gray-300 rounded-lg font-bold py-3 px-6 transition-all ease-in-out uppercase">
                {{ $t('toggle_off') }}
            </div>
        </label>
    </div>
</template>
