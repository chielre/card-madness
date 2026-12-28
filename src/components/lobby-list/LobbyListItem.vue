<script setup lang="ts">
import { computed, ref } from 'vue'
import Lock from 'vue-material-design-icons/Lock.vue'
import AccountMultiple from 'vue-material-design-icons/AccountMultiple.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import TextInput from '@/components/ui/TextInput.vue'
import { getBasePackById, type ResolvedPack } from '@/utils/packs'
import type { LobbyListEntry } from '@/store/LobbyStore'
import { collapseLeave, expandEnter, popEnter, popLeave } from '@/utils/transitionHooks'

const MAX_VISIBLE_PACKS = 4

const props = defineProps<{ entry: LobbyListEntry }>()
const emit = defineEmits<{ join: [lobbyId: string, password: string] }>()

const passwordOpen = ref(false)
const password = ref('')

const isLocked = computed(() => props.entry.visibility === 'password')
const isFull = computed(() => props.entry.playerCount >= props.entry.maxPlayers)
const packs = computed(() => props.entry.packs.map(getBasePackById).filter((pack): pack is ResolvedPack => !!pack))
const visiblePacks = computed(() => packs.value.slice(0, MAX_VISIBLE_PACKS))
const hiddenPackCount = computed(() => packs.value.length - visiblePacks.value.length)

const onJoin = () => {
    if (!props.entry.joinable) return
    if (isLocked.value && !passwordOpen.value) {
        passwordOpen.value = true
        return
    }
    if (isLocked.value && !password.value) return
    emit('join', props.entry.lobbyId, password.value)
}
</script>

<template>
    <li class="bg-white border-4 border-b-8 border-black rounded-xl p-4 text-black" :class="{ 'opacity-60': !entry.joinable }" :data-lobby-id="entry.lobbyId">
        <div class="flex items-center gap-4">
            <div class="flex -space-x-4 shrink-0">
                <div
                    v-for="pack in visiblePacks"
                    :key="pack.id"
                    class="w-14 aspect-[0.65/1] rounded-lg border-2 border-black flex items-center justify-center p-1 -rotate-3 odd:rotate-3"
                    :style="{ backgroundImage: `linear-gradient(to bottom, ${pack.backgroundColors.join(', ')})` }"
                    :title="pack.name"
                >
                    <img v-if="pack.logoUrl" :src="pack.logoUrl" :alt="pack.name" class="w-full" />
                </div>
                <div v-if="hiddenPackCount > 0" class="w-14 aspect-[0.65/1] rounded-lg border-2 border-black bg-black text-white font-black flex items-center justify-center">
                    +{{ hiddenPackCount }}
                </div>
                <div v-if="!visiblePacks.length" class="h-20 px-3 rounded-lg border-2 border-dashed border-black font-black text-sm flex items-center">
                    {{ $t('lobby_list_all_packs') }}
                </div>
            </div>

            <div class="flex-1 min-w-0">
                <div class="flex items-center gap-2 font-black text-xl">
                    <Transition :css="false" @enter="popEnter" @leave="popLeave">
                        <Lock v-if="isLocked" :size="20" :title="$t('visibility_password')" />
                    </Transition>
                    <span class="font-mono">{{ entry.lobbyId }}</span>
                </div>
                <div class="flex flex-wrap items-center gap-2 mt-1 text-sm font-bold">
                    <span class="flex items-center gap-1">
                        <AccountMultiple :size="18" />
                        {{ $t('lobby_list_players', { count: entry.playerCount, max: entry.maxPlayers }) }}
                    </span>
                    <Transition :css="false" @enter="popEnter" @leave="popLeave">
                        <span v-if="entry.started" class="bg-yellow-300 border-2 border-black rounded-full px-2">{{ $t('lobby_list_started') }}</span>
                    </Transition>
                    <Transition :css="false" @enter="popEnter" @leave="popLeave">
                        <span v-if="isFull" class="bg-red-500 text-white border-2 border-black rounded-full px-2">{{ $t('lobby_list_full') }}</span>
                    </Transition>
                </div>
            </div>

            <BaseButton size="sm" :disabled="!entry.joinable" @click="onJoin">{{ $t('lobby_list_join') }}</BaseButton>
        </div>

        <Transition :css="false" @enter="expandEnter" @leave="collapseLeave">
            <form v-if="isLocked && passwordOpen" class="flex gap-2 mt-3" @submit.prevent="onJoin">
                <TextInput v-model="password" type="password" autocomplete="off" :placeholder="$t('lobby_password')" />
            </form>
        </Transition>
    </li>
</template>
