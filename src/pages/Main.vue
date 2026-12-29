<script setup lang="ts">
import { useRouter } from 'vue-router'
import { useUiStore } from '@/store/UiStore'
import { usePublicLobbies } from '@/composables/usePublicLobbies'

import BaseButton from '@/components/ui/BaseButton.vue'
import IconButton from '@/components/ui/IconButton.vue'
import PageShell from '@/components/layout/PageShell.vue'
import FallingCards from '@/components/layout/FallingCards.vue'
import AppLogo from '@/components/layout/AppLogo.vue'

const router = useRouter()
const ui = useUiStore()
const { lobbies } = usePublicLobbies()

const CreateLobby = () => {
    router.push({ name: 'lobby' })
}

const openPublicLobbies = () => {
    router.push({ name: 'lobbies' })
}


const openGithubRepository = () => {

    window.open('https://github.com/chielre/card-madness/', '_blank', 'noopener,noreferrer')
}
const openLicense = () => {

    window.open('https://github.com/chielre/card-madness/blob/main/LICENSE', '_blank', 'noopener,noreferrer')
}
</script>


<template>
    <PageShell>
        <FallingCards />
        <div>
            <AppLogo class="logo" />
            <div class="mt-16 flex flex-col gap-4">
                <BaseButton @click="CreateLobby" size="lg" color="yellow">{{ $t('create_lobby') }}</BaseButton>
                <BaseButton @click="ui.openJoinLobby" size="lg">{{ $t('join_lobby') }}</BaseButton>
                <BaseButton @click="openPublicLobbies" size="lg" :badge="lobbies.length || undefined">{{ $t('lobby_list_title') }}</BaseButton>
            </div>

            <div class="flex justify-between items-center mt-8">
                <div class="flex justify-between items-center gap-3">
                    <IconButton color="pink" icon="Github" label="GitHub" @click="openGithubRepository()" />
                    <IconButton color="pink" icon="ScaleBalance" :label="$t('license')" @click="openLicense()" />
                </div>
                <div class="flex justify-between items-center gap-3">
                    <IconButton color="pink" icon="Cog" :label="$t('settings_title')" @click="ui.openSettings" />
                </div>

            </div>
        </div>
    </PageShell>

</template>
