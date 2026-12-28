<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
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
import { devFlag } from '@/utils/env'
import { killTweensWithin, motion, prefersReducedMotion } from '@/utils/gsap'

const lobby = useLobbyStore()
const router = useRouter();
const { locale, t } = useI18n()


const nameInput = ref('')
const errorMessage = ref('')
const isCreating = ref(false)
const formRef = ref<HTMLElement | null>(null)
const errorRef = ref<HTMLElement | null>(null)

const shouldSkipName = computed(() => devFlag('DEV_SKIP_NAME'))

const createLobby = async () => {
    if (isCreating.value) return
    if (!nameInput.value.trim()) return
    isCreating.value = true
    try {
        const res = await lobby.createLobby(nameInput.value, locale.value);
        if ((res as any)?.error === 'name_too_long') {
            errorMessage.value = t('error_name_too_long')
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

watch(errorMessage, async (message) => {
    if (!message || prefersReducedMotion()) return
    await nextTick()
    if (!errorRef.value) return
    gsap.fromTo(errorRef.value, { autoAlpha: 0, y: -8 }, { autoAlpha: 1, y: 0, ...motion.pop })
})

onBeforeUnmount(() => killTweensWithin(formRef.value))

onMounted(() => {
    animateFormIn()
    if (!shouldSkipName.value) return
    nameInput.value = 'Player 1'
    createLobby()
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
                <p v-if="errorMessage" ref="errorRef" class="text-red-600">{{ errorMessage }}</p>
            </Panel>
            <div v-if="!shouldSkipName" class="flex mt-4">
                <BaseButton :disabled="isCreating" @click="createLobby" size="lg">{{ $t('create_game') }}</BaseButton>
            </div>
        </div>
    </PageShell>

</template>
