<script setup lang="ts">
import BaseButton from '@/components/ui/BaseButton.vue'
import AppLogo from '@/components/layout/AppLogo.vue'
import HomeButton from '@/components/layout/HomeButton.vue'
import Panel from '@/components/ui/Panel.vue'
import TextInput from '@/components/ui/TextInput.vue'
import { collapseLeave, expandEnter, popEnter, popLeave } from '@/utils/transitionHooks'

withDefaults(defineProps<{
    nameInput: string
    errorMessage: string
    passwordInput?: string
    passwordRequired?: boolean
}>(), { passwordInput: '', passwordRequired: false })

const emit = defineEmits<{ join: []; 'update:nameInput': [value: string]; 'update:passwordInput': [value: string] }>()
</script>

<template>
    <div>
        <HomeButton />
        <AppLogo class="logo m-auto" />

        <Panel class="mt-4">

            <div class="text-black space-y-3">
                <TextInput :model-value="nameInput" @update:model-value="(value) => emit('update:nameInput', value)" :placeholder="$t('your_name')" />
                <Transition :css="false" @enter="expandEnter" @leave="collapseLeave">
                    <div v-if="passwordRequired">
                        <TextInput :model-value="passwordInput" @update:model-value="(value) => emit('update:passwordInput', value)" type="password" autocomplete="off" :placeholder="$t('lobby_password')" />
                    </div>
                </Transition>



                <Transition :css="false" @enter="popEnter" @leave="popLeave">
                    <p v-if="errorMessage" class="text-red-600">{{ errorMessage }}</p>
                </Transition>
            </div>

        </Panel>
        <div class="flex ">
            <BaseButton @click="emit('join')" class="mt-4 flex-1" size="md">{{ $t('join_game') }}</BaseButton>
        </div>
    </div>
</template>
