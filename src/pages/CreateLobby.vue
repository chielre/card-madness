<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import gsap from 'gsap'
import { useI18n } from 'vue-i18n'

import BaseButton from '@/components/ui/BaseButton.vue'
import PageShell from '@/components/layout/PageShell.vue'
import AppLogo from '@/components/layout/AppLogo.vue'
import HomeButton from '@/components/layout/HomeButton.vue'
import Panel from '@/components/ui/Panel.vue'
import TextInput from '@/components/ui/TextInput.vue'
import { useRouter } from 'vue-router'
import { useLobbyStore } from '@/store/LobbyStore'
import { useConnectionStore } from '@/store/ConnectionStore'
import { killTweensWithin, motion, prefersReducedMotion } from '@/utils/gsap'
import { popEnter, popLeave } from '@/utils/transitionHooks'

const lobby = useLobbyStore()
const connection = useConnectionStore()
const router = useRouter();
const { locale, t } = useI18n()


const nameInput = ref('')
const errorMessage = ref('')
const isCreating = ref(false)
const formRef = ref<HTMLElement | null>(null)

const shouldSkipName = computed(() => !!connection.dev?.skipName)

const createLobby = async () => {
    if (isCreating.value) return
    if (!shouldSkipName.value && !nameInput.value.trim()) return
    isCreating.value = true
    try {
        const res = await lobby.createLobby(nameInput.value, locale.value);
        if ((res as any)?.error === 'name_too_long') {
            errorMessage.value = t('error_name_too_long', { max: connection.rules?.limits.nameMaxLength ?? '' })
            return
        }
        errorMessage.value = ''
        return router.push({ name: 'game', params: { id: lobby.lobbyId } })
    } catch (e) {
        errorMessage.value = e instanceof Error ? e.message : t('error_create_lobby')
    } finally {
        isCreating.value = false
    }
}

function animateFormIn() {
    const items = Array.from(formRef.value?.children ?? []).filter((el) => !el.classList.contains('logo'))
    if (!items.length || prefersReducedMotion()) return
    gsap.fromTo(
        items,
        { autoAlpha: 0, y: motion.offset, scale: 0.96 },
        { autoAlpha: 1, y: 0, scale: 1, ...motion.pop, stagger: motion.stagger, delay: motion.stagger, clearProps: 'opacity,visibility,transform' },
    )
}

onBeforeUnmount(() => killTweensWithin(formRef.value))

onMounted(() => {
    animateFormIn()
    if (shouldSkipName.value) createLobby()
})

</script>


<template>
    <PageShell>
        <HomeButton />
        <div ref="formRef">
            <AppLogo class="logo m-auto" />

            <Panel v-if="!shouldSkipName" class="mt-4">
                <div class="text-black space-y-3">
                    <TextInput v-model="nameInput" :placeholder="$t('your_name')" />
                </div>
                <Transition :css="false" @enter="popEnter" @leave="popLeave">
                    <p v-if="errorMessage" class="text-red-600">{{ errorMessage }}</p>
                </Transition>
            </Panel>
            <div v-if="!shouldSkipName" class="flex mt-4">
                <BaseButton :disabled="isCreating" @click="createLobby" size="lg" color="yellow">{{ $t('create_game') }}</BaseButton>
            </div>
        </div>
    </PageShell>

</template>
