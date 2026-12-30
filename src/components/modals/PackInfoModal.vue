<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref } from "vue";
import gsap from "gsap"
import { resolvePacks } from "@/utils/packs"
import { getPackSampleCards, loadCards, type SampleCard } from "@/utils/cards"
import { motion, prefersReducedMotion } from "@/utils/gsap"
import { useAudioStore } from '@/store/AudioStore'
import { useLobbyStore } from '@/store/LobbyStore'
import Badge from '@/components/ui/Badge.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import IconButton from '@/components/ui/IconButton.vue'

const audio = useAudioStore()
const lobby = useLobbyStore()

const resolvedPacks = computed(() => resolvePacks())
const selectedPackId = ref<string | null>(null)
const selectedPack = computed(() => resolvedPacks.value.find((p) => p.id === selectedPackId.value) || null)

const modalRef = ref<InstanceType<typeof BaseModal> | null>(null)
const cardsRef = ref<HTMLElement | null>(null)
const sampleCards = ref<SampleCard[]>([])
let isOpen = false
let cardsTl: gsap.core.Timeline | null = null

const cardSpots = [
    { x: -400, y: -170, r: -16 }, { x: -330, y: -30, r: -6 }, { x: -430, y: 110, r: 8 }, { x: -320, y: 230, r: -12 }, { x: -250, y: -250, r: -24 },
    { x: 400, y: -170, r: 16 }, { x: 330, y: -30, r: 6 }, { x: 430, y: 110, r: -8 }, { x: 320, y: 230, r: 12 }, { x: 250, y: -250, r: 24 },
]

const cardElements = () => (cardsRef.value ? gsap.utils.toArray<HTMLElement>('.madness-card', cardsRef.value) : [])

const killCards = () => {
    cardsTl?.kill()
    cardsTl = null
    gsap.killTweensOf(cardElements())
}

const animateCardsIn = async () => {
    killCards()
    await nextTick()
    const cards = cardElements()
    if (!cards.length) return

    if (prefersReducedMotion()) {
        gsap.fromTo(cards, { autoAlpha: 0 }, { autoAlpha: 1, ...motion.reducedFade })
        return
    }

    cardsTl = gsap.timeline()
        .fromTo(cards,
            { autoAlpha: 0, scale: 0.6, y: 40, rotate: () => gsap.utils.random(-12, 12) },
            { autoAlpha: 1, scale: 1, y: 0, rotate: 0, duration: 0.8, ease: 'cardBounce', stagger: { each: 0.08, from: 'random' } },
            0.4)
}

const animateCardsOut = () => {
    const cards = cardElements()
    killCards()
    if (cards.length) gsap.to(cards, { autoAlpha: 0, scale: 0.6, y: 40, ...motion.exit, stagger: { each: 0.03, from: 'random' } })
}

onBeforeUnmount(() => {
    isOpen = false
    killCards()
})

const showSampleCards = async (packId: string) => {
    await loadCards([packId])
    if (!isOpen || selectedPackId.value !== packId) return
    sampleCards.value = getPackSampleCards(packId, cardSpots.length, lobby.players.map((player) => player.name))
    void animateCardsIn()
}

const open = (packId: string) => {
    const targetPack = resolvedPacks.value.find((p) => p.id === packId)
    if (!targetPack) return

    selectedPackId.value = packId
    sampleCards.value = []
    isOpen = true
    modalRef.value?.open()
    void showSampleCards(packId)

    document.body.style.backgroundImage = `linear-gradient(135deg, ${targetPack.backgroundColors.join(', ')})`

    if (targetPack.musicUrl) {
        audio.playPackMusicOnce(targetPack.id, targetPack.musicUrl)
    }
}

const close = () => {
    animateCardsOut()
    modalRef.value?.close()
    if (!isOpen) return
    isOpen = false
    audio.playLobby()
    document.body.style.backgroundImage = ''
}

defineExpose({ open, close })
</script>

<template>
    <BaseModal ref="modalRef" modal-class="bg-white border-4 border-b-8 border-black rounded-2xl max-w-xl w-full mx-4 text-black shadow-2xl overflow-hidden" @request-close="close">
        <template #behind>
            <div ref="cardsRef" class="hidden md:block absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
                <div
                    v-for="(card, index) in sampleCards"
                    :key="`${selectedPackId}-${index}`"
                    class="absolute left-1/2 top-1/2 -ml-[75px] -mt-[112px]"
                    :style="{ transform: `translate(${cardSpots[index].x}px, ${cardSpots[index].y}px) rotate(${cardSpots[index].r}deg)` }"
                >
                    <div class="madness-card card-sm invisible" :class="{ 'card-white': card.color === 'white' }" v-html="card.text"></div>
                </div>
            </div>
        </template>

        <template v-if="selectedPack">
            <div class="relative h-56 flex flex-col overflow-hidden border-b-4 border-black" :style="{ backgroundImage: `linear-gradient(to bottom, ${selectedPack.backgroundColors.join(', ')})` }">
                <div v-if="selectedPack.bgUrl" class="pack-info-pattern absolute -inset-1/4 bg-repeat opacity-60 -rotate-12 pointer-events-none" :style="{ backgroundImage: `url(${selectedPack.bgUrl})` }"></div>
                <img v-if="selectedPack.logoUrl" :src="selectedPack.logoUrl" class="relative flex-1 min-h-0 w-full object-contain px-5 pt-5" alt="">
                <div class="relative flex items-center justify-center gap-3 px-4 py-3 text-white font-bold text-outline-black">
                    <template v-if="selectedPack.partnerUrl">
                        <span class="text-sm">In samenwerking met</span>
                        <img width="60" :src="selectedPack.partnerUrl" alt="">
                    </template>
                    <template v-else-if="selectedPack.authorUrl">
                        <span class="text-sm">Pack by</span>
                        <img width="60" :src="selectedPack.authorUrl" :alt="selectedPack.author?.name ?? ''">
                    </template>
                    <span v-else>
                        Pack by
                        <b class="font-black">{{ selectedPack.author?.name || 'CardMadness' }}</b>
                    </span>
                </div>
                <IconButton icon="Close" variant="ghost" class="absolute top-2 right-2 text-white rounded-full bg-black/40 backdrop-blur-sm [&_svg]:drop-shadow" :label="$t('close')" @click="close" />
            </div>

            <div class="p-6">
                <div class="text-tag text-gray-600">{{ $t('pack_info') }}</div>
                <div class="flex gap-4 items-center">
                    <h3 class="text-heading">{{ selectedPack.name }}</h3>
                    <Badge v-if="selectedPack.nsfw" weight="bold">NSFW</Badge>
                </div>

                <div v-if="selectedPack.deprecated" class="bg-red-100 border-red-500 border rounded-lg p-3 mt-6 text-sm">
                    <h3 class="text-red-900 font-bold">{{ $t('pack_leaving_soon') }}</h3>
                    <p class="text-xs text-red-900"> {{ selectedPack.deprecatedNote ?? $t('no_reason_given') }}</p>
                </div>

                <p class="mt-6 text-lg leading-relaxed">{{ selectedPack.description }}</p>

                <p v-if="selectedPack.authorUrl && !selectedPack.partnerUrl" class="mt-6 text-sm text-gray-600">
                    {{ $t('pack_not_a_collaboration', { author: selectedPack.author?.name || selectedPack.name }) }}
                </p>

            </div>
        </template>
    </BaseModal>
</template>
