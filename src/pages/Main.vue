<script setup lang="ts">
import { useRouter } from 'vue-router'
import { useUiStore } from '@/store/UiStore'

import BaseButton from '@/components/ui/BaseButton.vue'
import IconButton from '@/components/ui/IconButton.vue'
import PageShell from '@/components/layout/PageShell.vue'
import FallingCards from '@/components/layout/FallingCards.vue'
import AppLogo from '@/components/layout/AppLogo.vue'

const router = useRouter()
const ui = useUiStore()

const CreateLobby = () => {
    router.push('lobby')
}

const JoinLobby = () => {
    router.push('join')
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
                <BaseButton @click="CreateLobby" size="lg">{{ $t('create_lobby') }}</BaseButton>
                <BaseButton @click="JoinLobby" size="lg">{{ $t('join_lobby') }}</BaseButton>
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
