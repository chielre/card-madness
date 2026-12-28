<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useLobbyStore } from '@/store/LobbyStore'
import BaseButton from '@/components/ui/BaseButton.vue'
import PageShell from '@/components/layout/PageShell.vue'
import AppLogo from '@/components/layout/AppLogo.vue'
import HomeButton from '@/components/layout/HomeButton.vue'
import Panel from '@/components/ui/Panel.vue'
import TextInput from '@/components/ui/TextInput.vue'

const lobbyCode = ref('')
const errorMessage = ref('')
const lobby = useLobbyStore()
const { t } = useI18n()

const normalizeLobbyCode = (value: string) => value.replace(/\D/g, '').slice(0, 5)

const onLobbyCodeInput = (value: string) => {
    lobbyCode.value = normalizeLobbyCode(value)
    if (errorMessage.value) errorMessage.value = ''
}

async function submitLobbyCode() {
    const code = lobbyCode.value
    if (!code) return
    if (code.length !== 5) {
        errorMessage.value = t("error_code_length")
        return
    }

    const exists = await lobby.checkLobbyExists(code)
    if (!exists) {
        errorMessage.value = t("error_lobby_not_found")
        return
    }

    await lobby.goToGame(code)
}

</script>

<template>
    <PageShell>
        <HomeButton />
        <div>
            <AppLogo class="logo m-auto" />

            <Panel class="mt-4">

                <div class="text-black space-y-3">
                    <TextInput :model-value="lobbyCode" @update:model-value="onLobbyCodeInput" inputmode="numeric" pattern="[0-9]*" maxlength="5" :placeholder="$t('lobby_code')" />



                    <p v-if="errorMessage" class="text-red-600">{{ errorMessage }}</p>
                </div>

            </Panel>
            <div class="flex ">
                <BaseButton @click="submitLobbyCode" class="mt-4 flex-1" size="md">{{ $t('join_with_code') }}</BaseButton>
            </div>
        </div>
    </PageShell>
</template>
