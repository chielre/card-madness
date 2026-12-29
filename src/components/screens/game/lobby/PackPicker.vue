<script setup lang="ts">
import { computed, ref } from 'vue'
import { useLobbyStore } from '@/store/LobbyStore'
import { resolvePacks, type ResolvedPack } from '@/utils/packs'
import CardPack from '@/components/CardPack.vue'

const emit = defineEmits<{
    (e: 'show-info', packId: string): void
}>()

const lobby = useLobbyStore()

const selectedPackIds = computed(() => lobby.selectedPacks)
const resolvedPacks = computed(() => resolvePacks())

type PackFilter = 'nsfw'

const activeFilters = ref<Set<PackFilter>>(new Set())

const resetFilters = () => {
    activeFilters.value = new Set()
}

const toggleFilter = (f: PackFilter) => {
    const next = new Set(activeFilters.value)
    next.has(f) ? next.delete(f) : next.add(f)
    activeFilters.value = next
}

const packPredicates: Record<PackFilter, (pack: ResolvedPack) => boolean> = {
    nsfw: (pack) => !!pack.nsfw,
}

const filteredPacks = computed(() => {
    const filters = [...activeFilters.value]
    if (filters.length === 0) return resolvedPacks.value

    return resolvedPacks.value.filter((pack) =>
        filters.some((f) => packPredicates[f](pack))
    )
})

const selectPack = (packId: string) => {
    if (!lobby.isHost) return

    const exists = selectedPackIds.value.includes(packId)
    const next = exists
        ? selectedPackIds.value.filter((id) => id !== packId)
        : [...selectedPackIds.value, packId]

    lobby.setSelectedPacks(lobby.lobbyId, next)
}

defineExpose({ resetFilters })
</script>

<template>
    <div class="w-full max-w-5xl bg-black/50 backdrop-blur-sm rounded-xl border-black p-4 transition-all">
        <div class="flex gap-2 justify-between">
            <div class="flex-1 flex gap-3 mb-4 bg-black/50 p-4 rounded-xl text-white">
                <button class="font-bold cursor-pointer" @click="resetFilters">
                    {{ $t('all_packs') }}
                </button>

                <button class="font-bold cursor-pointer" :class="activeFilters.has('nsfw') ? ' underline text-outline-black' : ''" @click="toggleFilter('nsfw')">
                    NSFW
                </button>
            </div>
            <div class="mb-4 bg-black/50 p-4 rounded-xl text-white font-bold">
                <div v-if="!selectedPackIds.length">
                    {{ $t('packs_selected') }}: <span class="underline">{{ $t('all_packs') }}</span>
                </div>
                <div v-else>
                    {{ $t('packs_selected') }}: ({{ selectedPackIds.length }}/{{ resolvedPacks.length }})
                </div>
            </div>

        </div>
        <div class="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 auto-rows-max lg:max-h-[calc(100vh-300px)] content-start lg:overflow-y-auto gap-3 p-3">
            <CardPack v-for="pack in filteredPacks" :pack="pack" :key="pack.id" :selected="selectedPackIds.includes(pack.id)" @click="selectPack(pack.id)" @show-info="(id) => emit('show-info', id)" />
        </div>
    </div>
</template>
