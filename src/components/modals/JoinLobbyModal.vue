<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import ModalHeader from '@/components/ui/ModalHeader.vue'
import CodeInput from '@/components/ui/CodeInput.vue'
import { useConnectionStore } from '@/store/ConnectionStore'
import { useLobbyStore } from '@/store/LobbyStore'
import { useUiStore } from '@/store/UiStore'
import { popEnter, popLeave } from '@/utils/transitionHooks'

const ui = useUiStore()
const lobby = useLobbyStore()
const connection = useConnectionStore()
const { t } = useI18n()

const modalRef = ref<InstanceType<typeof BaseModal> | null>(null)
const inputRef = ref<InstanceType<typeof CodeInput> | null>(null)
const lobbyCode = ref('')
const errorMessage = ref('')
const isJoining = ref(false)
const codeLength = computed(() => connection.rules?.limits.lobbyCodeLength)
const isComplete = computed(() => !!codeLength.value && lobbyCode.value.length === codeLength.value)

const close = () => ui.closeJoinLobby()

watch(lobbyCode, () => {
    errorMessage.value = ''
})

const submit = async () => {
    const code = lobbyCode.value
    if (!isComplete.value || isJoining.value) return

    isJoining.value = true
    try {
        const exists = await lobby.checkLobbyExists(code)
        if (!ui.isJoinLobbyOpen) return
        if (!exists) {
            errorMessage.value = t('error_lobby_not_found')
            return
        }
        close()
        await lobby.goToGame(code)
    } catch {
        errorMessage.value = t('error_join_failed')
    } finally {
        isJoining.value = false
    }
}

watch(
    () => ui.isJoinLobbyOpen,
    async (isOpen) => {
        if (!isOpen) {
            modalRef.value?.close()
            return
        }
        lobbyCode.value = ''
        errorMessage.value = ''
        await modalRef.value?.open()
        inputRef.value?.focus()
    },
)
</script>

<template>
    <BaseModal ref="modalRef" @request-close="close">
        <ModalHeader :title="$t('join_lobby')" close-color="pink" @close="close" />

        <form class="mt-4" @submit.prevent="submit" @keydown.esc="close">
            <p class="text-body">{{ $t('join_lobby_description') }}</p>
            <CodeInput
                v-if="codeLength"
                ref="inputRef"
                v-model="lobbyCode"
                class="mt-4"
                :length="codeLength"
                :label="$t('lobby_code')"
                @complete="submit"
            />
            <Transition :css="false" @enter="popEnter" @leave="popLeave">
                <p v-if="errorMessage" role="alert" class="mt-3 text-red-600">{{ errorMessage }}</p>
            </Transition>
            <div class="flex mt-6">
                <BaseButton class="flex-1" :disabled="!isComplete || isJoining">{{ $t('join_with_code') }}</BaseButton>
            </div>
        </form>
    </BaseModal>
</template>
