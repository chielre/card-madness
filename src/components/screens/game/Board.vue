<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue"
import gsap from "gsap"
import { Sortable } from "@shopify/draggable"

import { blackCardFontSize, isWrittenCard, resolveBlackCard, tryResolveWhiteCards, whiteCardFaceHtml, type ResolvedCard } from "@/utils/cards"
import { clamp } from "@/utils/math"
import { serverNow } from "@/utils/serverClock"
import { cssAttr } from "@/utils/dom"
import { prefersReducedMotion } from "@/utils/gsap"
import { getAnswerTextsFromHtml, useBlackCardTypewriter } from "@/composables/useBlackCardTypewriter"

import { useBoardScale } from "@/composables/useBoardScale"
import { LIST_WIDTH, isNarrow } from "@/utils/stoneLayout"
import { useLobbyStore } from "@/store/LobbyStore"
import { useAudioStore } from "@/store/AudioStore"

import CzarCursor from "@/components/game/CzarCursor.vue"
import { CZAR_HOVER_TYPE_MS } from "@/components/game/czarCursorConfig"

import BoardTimer from "@/components/game/BoardTimer.vue"

import RevealCards from "@/components/game/RevealCards.vue"
import StoneBoard from "@/components/game/StoneBoard.vue"
import { usePendingSelections } from "@/components/game/usePendingSelections"
import PlayerList from "@/components/game/PlayerList.vue"
import BlankCardModal from "@/components/modals/game/BlankCardModal.vue"
import GameHeaderActions from "@/components/game/GameHeaderActions.vue"
import AppLogo from "@/components/layout/AppLogo.vue"
import TrashCan from "vue-material-design-icons/TrashCan.vue"
import Pencil from "vue-material-design-icons/Pencil.vue"


const lobby = useLobbyStore()
const audioStore = useAudioStore()


const handRef = ref<HTMLElement | null>(null)
const playRef = ref<HTMLElement | null>(null)
const trashRef = ref<HTMLElement | null>(null)
const stoneRef = ref<InstanceType<typeof StoneBoard> | null>(null)
const revealRef = ref<InstanceType<typeof RevealCards> | null>(null)
const stoneEl = computed<HTMLElement | null>(() => stoneRef.value?.rootEl ?? null)
const handAreaRef = ref<HTMLElement | null>(null)
const sortableRef = ref<Sortable | null>(null)
const BlackCardRef = ref<HTMLElement | null>(null)
const czarCursorComponentRef = ref<InstanceType<typeof CzarCursor> | null>(null)


const currentPlayerId = computed(() => lobby.currentPlayerId)
const currentPlayerCards = computed(() => lobby.currentPlayerWhiteCards)
const isCurrentPlayerCzar = computed(() => lobby.isCurrentPlayerCzar)
const isBoardPhase = computed(() => lobby.phase === "board")
const isCzarPhase = computed(() => lobby.phase === "czar")
const isRoundActive = computed(() => isBoardPhase.value && lobby.roundStartedTick > lobby.roundTimeoutTick)
const isWaitingForRound = computed(() => lobby.isWaitingForRound)

const showTrash = computed(() => lobby.isCardSwapEnabled && isRoundActive.value && !isCurrentPlayerCzar.value && !isWaitingForRound.value)
const canSwapCard = computed(() => lobby.canSwapCard)
const swapCost = computed(() => lobby.points?.cardSwapCost ?? 0)

const blackCardHtml = computed(() => lobby.blackCardHtml || "...")
const blackCardTemplateHtml = computed(() => lobby.blackCardTemplateHtml)
const hoveredCards = shallowRef<Partial<ResolvedCard>[]>([])
const blackCardFont = computed(() => {
    const picked = lobby.currentRound?.cardSelector?.selectedCard?.cards
    const size = blackCardFontSize(picked?.length ? tryResolveWhiteCards(picked) : hoveredCards.value, blackCardTemplateHtml.value)
    return size && `calc(${size} * var(--black-card))`
})

const blankCard = ref<ResolvedCard | null>(null)
const canFillBlankCard = computed(() => isRoundActive.value && lobby.canPlayCard)
function openBlankCard(card: ResolvedCard | null) {
    if (card?.unfilled && canFillBlankCard.value) blankCard.value = card
}
watch(canFillBlankCard, (canFill) => {
    if (!canFill) blankCard.value = null
})

const LOCK_BOOST_PULSE_MS = 220

let czarHoverPlayerId: string | null = null
const czarRevealReady = ref(false)


const {
    isCardLocked,
    startPendingSelection,
    refreshPendingSelection,
    clearPendingSelection,
    lockPendingSelection,
    resetPendingSelections,
    pulsePendingCard,
} = usePendingSelections({
    lobby,
    playRef,
    boardGridRef: stoneEl,
    getCurrentPlayerId: () => currentPlayerId.value,
    lockBoostPulseMs: LOCK_BOOST_PULSE_MS,
})

const answerCount = computed(() => lobby.blackCardAnswerCount)

const { scale, width: screenWidth, height: screenHeight } = useBoardScale(() => currentPlayerCards.value.length, () => lobby.players.length)
const ROOMY_REVEAL_WIDTH = 640
const revealArea = computed(() => {
    const { u, ui, stoneY } = scale.value
    const top = stoneY + 22 * u
    const height = screenHeight.value - top - 14
    const list = isNarrow(screenWidth.value, screenHeight.value) ? 8 : (LIST_WIDTH + 25) * ui
    const centered = screenWidth.value - 2 * list
    if (centered >= ROOMY_REVEAL_WIDTH) return { top, height, left: list, width: centered }
    return { top, height, left: list, width: screenWidth.value - list - 8 }
})

function slotEls(): HTMLElement[] {
    if (!playRef.value) return []
    return Array.from(playRef.value.querySelectorAll<HTMLElement>(".play-slot"))
}
function slotCardEl(slot: HTMLElement): HTMLElement | null {
    return slot.querySelector<HTMLElement>(".draggable-card")
}
function playCardEls(): HTMLElement[] {
    return slotEls()
        .map((slot) => slotCardEl(slot))
        .filter((el): el is HTMLElement => !!el)
}
function slotForPoint(x: number, y: number): HTMLElement | null {
    const els = document.elementsFromPoint(x, y)
    for (const slot of slotEls()) {
        if (els.some((el) => el === slot || slot.contains(el))) return slot
    }
    return null
}
function firstEmptySlot(): HTMLElement | null {
    return slotEls().find((slot) => !slotCardEl(slot)) ?? null
}
function isSetComplete() {
    const slots = slotEls()
    return slots.length > 0 && slots.every((slot) => !!slotCardEl(slot))
}
function orderedPlacedCards() {
    return playCardEls()
        .map((el) => getCardFromEl(el))
        .filter((c): c is NonNullable<typeof c> => !!c)
}
function setKeyOf(cards: { pack: string; card_id: number | string }[]) {
    return cards.map((c) => `${c.pack}:${c.card_id}`).join("|")
}
let lastEmittedSetKey: string | null = null
let lastEmittedCards: ReturnType<typeof orderedPlacedCards> = []

function clearPlayOverState() {
    if (!playRef.value) return
    playRef.value.classList.remove("play-set--over")
    playRef.value.querySelectorAll(".play-slot").forEach((s) => s.classList.remove("play-slot--over"))
}

function syncPlaySlotState() {
    if (!playRef.value) return
    slotEls().forEach((slot) => slot.classList.toggle("is-filled", !!slotCardEl(slot)))
}

function normalizePlayArea() {
    if (!playRef.value || !handRef.value) return
    Array.from(playRef.value.children).forEach((child) => {
        const el = child as HTMLElement
        if (el.classList?.contains("draggable-card")) {
            handRef.value!.appendChild(el)
        }
    })
    slotEls().forEach((slot) => {
        const cards = Array.from(slot.querySelectorAll(".draggable-card")) as HTMLElement[]
        cards.slice(1).forEach((extra) => {
            handRef.value!.appendChild(extra)
        })
    })
}

function clearPlaySlot() {
    if (!playRef.value) return
    playRef.value.querySelectorAll(".draggable-card").forEach((el) => el.remove())
    lastEmittedSetKey = null
    lastEmittedCards = []
    syncPlaySlotState()
}

function reconcileSet() {
    const currentId = currentPlayerId.value
    if (!currentId) return
    if (isCardLocked(currentId)) return

    if (isSetComplete()) {
        const placed = orderedPlacedCards()
        const key = setKeyOf(placed)
        if (key === lastEmittedSetKey) return
        lastEmittedSetKey = key
        lastEmittedCards = placed
        lobby.queueSelectedCards(placed)
        return
    }

    if (lastEmittedSetKey !== null) {
        lastEmittedSetKey = null
        const placed = orderedPlacedCards()
        lobby.queueUnselectedCard(placed[0] ?? ({ pack: "", card_id: -1 } as any))
        clearPendingSelection(currentId)
    }
}

function findOwnCardEl(card: { pack: string; card_id: number | string }): HTMLElement | null {
    const sel = `.draggable-card[data-pack="${cssAttr(card.pack)}"][data-card-id="${cssAttr(card.card_id)}"]`
    return (playRef.value?.querySelector(sel) as HTMLElement | null)
        ?? (handRef.value?.querySelector(sel) as HTMLElement | null)
}

function restoreOwnSelection() {
    if (lobby.phase !== "board") return
    const currentId = currentPlayerId.value
    if (!currentId || !playRef.value) return

    const entry = lobby.currentRound?.playerSelectedCards?.find((e) => e.playerId === currentId)
    const cards = entry?.cards?.length ? entry.cards : lastEmittedCards
    if (!cards.length) return

    const slots = slotEls()
    cards.forEach((card, i) => {
        const slot = slots[i]
        if (!slot) return
        const el = findOwnCardEl(card)
        if (!el) return
        slot.appendChild(el)
    })
    lastEmittedSetKey = setKeyOf(cards)
    syncPlaySlotState()

    if (entry?.locked) clearPendingSelection(currentId)
}

function returnOwnSelection() {
    if (lastEmittedSetKey === null || !handRef.value) return
    slotEls().forEach((slot) => {
        const el = slotCardEl(slot) as HTMLElement | null
        if (!el) return
        handRef.value!.appendChild(el)
    })
    lastEmittedSetKey = null
    lastEmittedCards = []
    syncPlaySlotState()
    if (currentPlayerId.value) clearPendingSelection(currentPlayerId.value)
}

async function showPlayedCards() {
    czarRevealReady.value = false
    await stoneRef.value?.grind()
    if (!isCzarPhase.value) return
    await revealRef.value?.reveal(stoneRef.value?.hubCenter() ?? null)
    czarRevealReady.value = isCzarPhase.value
}

const DRAG_DISTANCE = Math.min(120, window.innerWidth / 10, window.innerHeight / 10)
const MAX_TRANSLATE = 14
const MAX_ROTATE = 12
const LIFT_Y = -10
const FOLLOW_FACTOR = 0.55

const hypot = (x: number, y: number) => Math.sqrt(x * x + y * y)

const drag = { source: null as HTMLElement | null, mirror: null as HTMLElement | null, startInPlay: false }
let dragOriginSlot: HTMLElement | null = null

let lastPointerX = 0
let lastPointerY = 0

let primingEl: HTMLElement | null = null
let startX = 0
let startY = 0
let activePointerId: number | null = null
let captured = false
let boostCandidateId: string | null = null

function applyPriming(el: HTMLElement, dx: number, dy: number) {
    const tx = clamp(dx * FOLLOW_FACTOR, -MAX_TRANSLATE, MAX_TRANSLATE)
    const ty = LIFT_Y + clamp(dy * FOLLOW_FACTOR, -MAX_TRANSLATE, MAX_TRANSLATE)

    const strength = clamp(hypot(dx, dy) / DRAG_DISTANCE, 0, 1)
    const rot = clamp((dx / DRAG_DISTANCE) * MAX_ROTATE, -MAX_ROTATE, MAX_ROTATE) * strength

    el.style.setProperty("--p-tx", `${tx}px`)
    el.style.setProperty("--p-ty", `${ty}px`)
    el.style.setProperty("--p-rot", `${rot}deg`)
}

function clearPrimingStyles(el: HTMLElement) {
    el.classList.remove("drag--priming")
    el.style.removeProperty("--p-tx")
    el.style.removeProperty("--p-ty")
    el.style.removeProperty("--p-rot")
}

function detachPrimingListeners() {
    window.removeEventListener("pointermove", onPointerMove, true)
    window.removeEventListener("pointerup", onPointerUp, true)
    window.removeEventListener("pointercancel", onPointerUp, true)
    window.removeEventListener("blur", onPointerUp, true)
}

function cleanupPriming() {
    if (!primingEl) return
    clearPrimingStyles(primingEl)

    if (captured && activePointerId !== null) {
        try {
            primingEl.releasePointerCapture(activePointerId)
        } catch { }
    }

    primingEl = null
    activePointerId = null
    captured = false
}

function resetDragState() {
    drag.source?.classList.remove("drag--source")
    drag.mirror?.classList.remove("drag--mirror")
    drag.source = null
    drag.mirror = null
    drag.startInPlay = false
    clearPlayOverState()
    trashRef.value?.classList.remove("trash-zone--over")
    cleanupPriming()
    detachPrimingListeners()
}

function onPointerMove(e: PointerEvent) {
    if (!primingEl) return
    applyPriming(primingEl, e.clientX - startX, e.clientY - startY)
}

function onPointerUp(e?: Event) {
    if (boostCandidateId && e?.type === "pointerup") {
        lobby.requestLockBoost(boostCandidateId)
    }
    boostCandidateId = null
    cleanupPriming()
    detachPrimingListeners()
}

function onPointerDown(e: PointerEvent) {
    if (e.button !== 0 && e.pointerType === "mouse") return

    if (!lobby.canPlayCard) return

    const el = (e.target as HTMLElement | null)?.closest?.(".draggable-card") as HTMLElement | null
    if (!el) return
    const currentId = currentPlayerId.value

    if (currentId && playRef.value?.contains(el) && isUnselectBlocked(currentId)) return
    boostCandidateId = null
    if (currentId && playRef.value?.contains(el) && isBoardPhase.value && !isCardLocked(currentId)) {
        boostCandidateId = currentId
    }

    if (e.pointerType !== "mouse") e.preventDefault()

    cleanupPriming()
    detachPrimingListeners()

    primingEl = el
    startX = e.clientX
    startY = e.clientY
    activePointerId = e.pointerId

    primingEl.classList.add("drag--priming")
    applyPriming(primingEl, 0, 0)

    if (e.pointerType !== "mouse") {
        try {
            primingEl.setPointerCapture(e.pointerId)
            captured = true
        } catch { }
    }

    window.addEventListener("pointermove", onPointerMove, true)
    window.addEventListener("pointerup", onPointerUp, true)
    window.addEventListener("pointercancel", onPointerUp, true)
    window.addEventListener("blur", onPointerUp, true)
}



function isOverTrash(x: number, y: number) {
    if (!trashRef.value) return false
    const elements = document.elementsFromPoint(x, y)
    return elements.some((el) => el === trashRef.value || trashRef.value!.contains(el))
}

function animateCardToTrash(sourceEl: HTMLElement, x: number, y: number) {
    if (!trashRef.value) return
    const rect = sourceEl.getBoundingClientRect()
    const startLeft = Number.isFinite(x) ? x - rect.width / 2 : rect.left
    const startTop = Number.isFinite(y) ? y - rect.height / 2 : rect.top
    const trashRect = trashRef.value.getBoundingClientRect()

    const clone = sourceEl.cloneNode(true) as HTMLElement
    clone.classList.remove("drag--source", "drag--mirror", "drag--priming")
    Object.assign(clone.style, {
        position: "fixed",
        left: `${startLeft}px`,
        top: `${startTop}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
        margin: "0",
        zIndex: "70",
        pointerEvents: "none",
    })
    document.body.appendChild(clone)

    const targetX = trashRect.left + trashRect.width / 2 - (startLeft + rect.width / 2)
    const targetY = trashRect.top + trashRect.height / 2 - (startTop + rect.height / 2)

    gsap.timeline({ onComplete: () => clone.remove() })
        .to(clone, {
            x: targetX,
            y: targetY,
            scale: 0.15,
            autoAlpha: 0,
            rotate: gsap.utils.random(-40, 40),
            duration: 0.45,
            ease: "power2.in",
        })

    audioStore.playPop()
}

function getCardFromEl(el: HTMLElement) {
    const pack = el.dataset.pack
    const cardId = el.dataset.cardId
    if (!pack || !cardId) return null
    return lobby.getCurrentPlayerWhiteCard(pack, cardId)
}

function isUnselectBlocked(playerId: string | null) {
    if (!playerId) return false
    return isCardLocked(playerId)
}

let newBlackCardCloneEl: HTMLElement | null = null
const blackCardTypewriter = useBlackCardTypewriter()


function typeBlackCardAnswerTexts(targetTexts: string[], durationMs: number) {
    if (!BlackCardRef.value) return
    if (!czarRevealReady.value) return
    blackCardTypewriter.typeFromTo(BlackCardRef.value, blackCardTemplateHtml.value, targetTexts, durationMs)
}

function getHoverAnswerTexts(playerId: string): string[] {
    const entry = lobby.getSelectedEntryForPlayerId(playerId)
    const resolved = entry?.resolved
    if (!resolved || !resolved.length) return []

    const blackCard = lobby.currentRound?.blackCard
    if (!blackCard) return []

    try {
        const full = resolveBlackCard(blackCard, resolved.map((r) => r?.text ?? "")).text
        return getAnswerTextsFromHtml(full)
    } catch {
        return []
    }
}

function startCzarHoverTyping(playerId: string | null) {
    if (!isCzarPhase.value) return
    if (!czarRevealReady.value) return
    if (playerId === czarHoverPlayerId) return
    czarHoverPlayerId = playerId
    if (!playerId) {
        typeBlackCardAnswerTexts([], CZAR_HOVER_TYPE_MS)
        return
    }
    hoveredCards.value = lobby.getSelectedEntryForPlayerId(playerId)?.resolved ?? []
    typeBlackCardAnswerTexts(getHoverAnswerTexts(playerId), CZAR_HOVER_TYPE_MS)
}

function animateNextBlackCardIn() {
    const card = BlackCardRef.value
    if (!card) return

    if (newBlackCardCloneEl) {
        newBlackCardCloneEl.remove()
        newBlackCardCloneEl = null
    }

    const rect = card.getBoundingClientRect()
    newBlackCardCloneEl = card.cloneNode(true) as HTMLElement
    Object.assign(newBlackCardCloneEl.style, {
        position: "fixed",
        left: `${Math.round(rect.left)}px`,
        top: `${Math.round(rect.top)}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
        margin: "0",
        zIndex: "60",
        transformOrigin: "center",
    })
    document.body.appendChild(newBlackCardCloneEl)
    gsap.set(card, { autoAlpha: 0 })

    gsap.timeline({
        onComplete: () => {
            if (newBlackCardCloneEl) {
                newBlackCardCloneEl.remove()
                newBlackCardCloneEl = null
            }
            gsap.set(card, { autoAlpha: 1 })
        },
    })
        .set(newBlackCardCloneEl, {
            y: window.innerHeight - rect.top + rect.height + 40,
            rotate: gsap.utils.random(-8, 8),
        })
        .to(newBlackCardCloneEl, {
            y: -10,
            duration: 0.6,
            ease: "power2.out",
        })
        .to(newBlackCardCloneEl, {
            y: 0,
            rotate: gsap.utils.random(-3, 3),
            duration: 0.22,
            ease: "power2.in",
        })
}

function handleRoundStarted(tick: number) {
    if (!tick) return
    if (!playRef.value) return
    playRef.value.querySelectorAll(".draggable-card").forEach((el) => el.remove())
    lastEmittedSetKey = null
    lastEmittedCards = []
    syncPlaySlotState()
    resetPendingSelections()
    resetDragState()
    hoveredCards.value = []
    if (lobby.phase === "board") nextTick(showNextBlackCard)
}

let entranceTl: gsap.core.Timeline | null = null

function showNextBlackCard() {
    if (!entranceTl || entranceTl.progress() === 1) return animateNextBlackCardIn()
    gsap.set(BlackCardRef.value, { autoAlpha: 0 })
    entranceTl.eventCallback("onComplete", animateNextBlackCardIn)
}

function playEntrance() {
    if (prefersReducedMotion() || !stoneEl.value) return
    entranceTl?.kill()
    entranceTl = gsap.timeline({ delay: 0.45 })
        .from(stoneEl.value, { y: window.innerHeight * 0.6, rotate: 5, autoAlpha: 0, duration: 0.8, ease: "cardBounce", clearProps: "opacity,visibility,transform" }, 0)
        .from(handAreaRef.value, { y: 260, autoAlpha: 0, duration: 0.6, ease: "cardBounce", clearProps: "opacity,visibility,transform" }, 0.25)
}

defineExpose({ playEntrance })

function handlePhaseChange(phase: string, prev: string) {
    if (phase === prev) return

    if (phase !== "board") resetPendingSelections()

    if (phase === "czar") {
        czarRevealReady.value = false
    } else {
        czarCursorComponentRef.value?.clearHover()
        startCzarHoverTyping(null)
    }

    if (phase === "czar" && lobby.roundStartedTick > 0) {
        audioStore.playWrapOnce()
        clearPlaySlot()
        void showPlayedCards()
    }
    if (phase === "board") stoneRef.value?.reset()
}

function handleSelectedCardAnim(tick: number) {
    if (!tick) return
    const action = (lobby.lastSelectedCard?.action ?? "selected") as "selected" | "unselected"
    const playerId = lobby.lastSelectedCard?.playerId
    const isSync = !!lobby.lastSelectedCard?.sync
    if (playerId) {
        if (action === "selected" && lobby.phase === "board") {
            const isSelf = playerId === currentPlayerId.value
            const staleSelfEcho = isSelf && !isSync && lastEmittedSetKey === null
            if (!staleSelfEcho) {
                const remainingMs = Math.max(0, lobby.selectionLockExpiresAt - serverNow())
                startPendingSelection(playerId, remainingMs, lobby.selectionLockDurationMs)
            }
        }
        if (action === "unselected") clearPendingSelection(playerId)
    }
}

function handleSelectionLockBoost(tick: number) {
    if (!tick) return
    const payload = lobby.lastSelectionLockBoost
    if (!payload?.playerId) return
    if (isCardLocked(payload.playerId)) return
    if (payload.playerId === currentPlayerId.value && lastEmittedSetKey === null) return
    const remainingMs = payload.selectionLockExpiresAt
        ? Math.max(0, payload.selectionLockExpiresAt - serverNow())
        : Math.max(0, payload.selectionLockDurationMs ?? 0)
    if (remainingMs <= 0) return
    refreshPendingSelection(payload.playerId, remainingMs)
    nextTick(() => pulsePendingCard(payload.playerId))
}

function getPointerPosition(evt: any) {
    const clientX = evt?.sensorEvent?.clientX
    const clientY = evt?.sensorEvent?.clientY
    if (typeof clientX === "number" && typeof clientY === "number") {
        lastPointerX = clientX
        lastPointerY = clientY
    }
    return { x: lastPointerX, y: lastPointerY }
}

watch(() => lobby.roundStartedTick, handleRoundStarted)
watch(() => lobby.phase, handlePhaseChange)
watch(() => lobby.selectedCardAnimTick, handleSelectedCardAnim)
watch(() => lobby.selectionLockBoostTick, handleSelectionLockBoost)
watch(() => lobby.lockedPlayerIds, (ids) => ids.forEach(lockPendingSelection))
watch(() => lobby.ownSelectionConfirmedTick, () => nextTick(restoreOwnSelection))
watch(() => lobby.ownSelectionMissingTick, () => nextTick(returnOwnSelection))


onMounted(() => {
    if (!handRef.value || !playRef.value) return
    if (lobby.ownSelection) nextTick(restoreOwnSelection)
    if (isCzarPhase.value) {
        stoneRef.value?.skipGrind()
        void revealRef.value?.reveal(null).then(() => { czarRevealReady.value = isCzarPhase.value })
    }

    handRef.value.addEventListener("pointerdown", onPointerDown, true)
    playRef.value.addEventListener("pointerdown", onPointerDown, true)

    const sortable = new Sortable([handRef.value, playRef.value], {
        draggable: ".draggable-card",
        distance: DRAG_DISTANCE,
        mirror: { constrainDimensions: true, appendTo: document.body },
    })

    sortable.on("drag:start", (evt: any) => {
        boostCandidateId = null

        if (!lobby.canPlayCard) {
            evt.cancel(); return
        }

        const currentId = currentPlayerId.value
        if (currentId && isUnselectBlocked(currentId)) {
            evt.cancel()
            return
        }

        if (playRef.value) {
            const source = evt.source as HTMLElement
            if (currentId && source && playRef.value.contains(source) && isUnselectBlocked(currentId)) {
                evt.cancel()
                return
            }
        }
        audioStore.playPop()

        cleanupPriming()
        detachPrimingListeners()

        drag.source = evt.source as HTMLElement
        drag.source.classList.add("drag--source")
        drag.startInPlay = playRef.value ? playRef.value.contains(drag.source) : false
        dragOriginSlot = drag.source.closest(".play-slot") as HTMLElement | null
    })

    sortable.on("drag:move", (evt: any) => {
        const { x, y } = getPointerPosition(evt)
        if (playRef.value) {
            const targetSlot = slotForPoint(x, y)
            slotEls().forEach((slot) => slot.classList.toggle("play-slot--over", slot === targetSlot))
        }
        if (trashRef.value) {
            const overTrash = isOverTrash(x, y)
            trashRef.value.classList.toggle("trash-zone--over", overTrash && !drag.startInPlay && canSwapCard.value)
        }
    })

    sortable.on("sortable:sort", (evt: any) => {
        if (!playRef.value) return
        if (evt.overContainer === playRef.value) evt.cancel()
    })

    sortable.on("mirror:created", (evt: any) => {
        drag.mirror = evt.mirror as HTMLElement
        drag.mirror.classList.add("drag--mirror")
        drag.mirror.classList.toggle("drag--mirror-played", drag.startInPlay)
    })

    sortable.on("drag:stop", (evt: any) => {
        if (playRef.value && handRef.value && drag.source) {

            const { x, y } = getPointerPosition(evt)
            const overTrash = isOverTrash(x, y)
            const targetSlot = slotForPoint(x, y)
            const wasInPlay = drag.startInPlay
            const currentId = currentPlayerId.value
            const unselectBlocked = currentId ? isUnselectBlocked(currentId) : false

            const returnToHand = () => {
                handRef.value!.appendChild(drag.source!)
            }

            if (overTrash && !targetSlot && !wasInPlay && canSwapCard.value) {
                const card = getCardFromEl(drag.source)
                if (card) {
                    returnToHand()
                    animateCardToTrash(drag.source, x, y)
                    lobby.queueSwapCard(card)
                    clearPlayOverState()
                    trashRef.value?.classList.remove("trash-zone--over")
                    resetDragState()
                    syncPlaySlotState()
                    return
                }
            }

            if (wasInPlay && unselectBlocked) {
                const slot = (drag.source.closest(".play-slot") as HTMLElement | null) ?? firstEmptySlot()
                if (slot) {
                    slot.appendChild(drag.source)
                }
            } else if (wasInPlay) {
                if (targetSlot && targetSlot !== dragOriginSlot) {
                    const occupant = slotCardEl(targetSlot)
                    if (occupant && occupant !== drag.source && dragOriginSlot) {
                        dragOriginSlot.appendChild(occupant)
                    }
                    targetSlot.appendChild(drag.source)
                } else {
                    returnToHand()
                }
            } else if (targetSlot && getCardFromEl(drag.source)?.unfilled) {
                returnToHand()
                openBlankCard(getCardFromEl(drag.source))
            } else if (targetSlot) {
                const occupant = slotCardEl(targetSlot)
                if (!occupant || occupant === drag.source) {
                    targetSlot.appendChild(drag.source)
                } else {
                    const empty = firstEmptySlot()
                    if (empty) {
                        empty.appendChild(drag.source)
                    } else {
                        returnToHand()
                    }
                }
            } else {
                if (playRef.value.contains(drag.source)) returnToHand()
            }
        }

        clearPlayOverState()
        resetDragState()
    })

    sortable.on("drag:stopped", () => {
        normalizePlayArea()
        reconcileSet()
        syncPlaySlotState()
    })

    sortableRef.value = sortable
    syncPlaySlotState()
})

onBeforeUnmount(() => {
    entranceTl?.kill()
    sortableRef.value?.destroy()

    handRef.value?.removeEventListener("pointerdown", onPointerDown, true)
    playRef.value?.removeEventListener("pointerdown", onPointerDown, true)


    resetDragState()
    resetPendingSelections()
})

</script>

<template>
    <div class="board">
        <BlankCardModal :card="blankCard" @close="blankCard = null" />
        <CzarCursor ref="czarCursorComponentRef" :reveal-ref="revealRef?.rootEl ?? null" :black-card-ref="BlackCardRef" :czar-reveal-ready="czarRevealReady" @hover-change="startCzarHoverTyping" />

        <div class="board__header absolute top-0 inset-x-0 px-8 flex justify-between z-30">
            <div class="p-4 flex-1 flex items-center">
                <AppLogo :width="150" />
            </div>

            <BoardTimer :phase="lobby.phase" :round-started-tick="lobby.roundStartedTick" :round-timer-expires-at="lobby.roundTimerExpiresAt" :round-timer-duration-ms="lobby.roundTimerDurationMs" :phase-timer-phase="lobby.phaseTimerPhase" :phase-timer-expires-at="lobby.phaseTimerExpiresAt" :phase-timer-duration-ms="lobby.phaseTimerDurationMs" :round-count="lobby.settings.roundCount" :game-round="lobby.currentGameRound" />

            <GameHeaderActions />
        </div>

        <StoneBoard ref="stoneRef" :is-card-locked="isCardLocked">
            <div ref="BlackCardRef" class="madness-card card-black card-anim stone__black-card" :style="{ fontSize: blackCardFont }" v-html="blackCardHtml"></div>
            <template #own>
                <div ref="playRef" class="play-set">
                    <div v-for="i in answerCount" :key="i" class="play-slot stone__recess" :data-slot-index="i - 1">
                        <div class="play-placeholder">{{ answerCount > 1 ? $t('board_drop_card_n', { n: i }) : $t('board_drop_card') }}</div>
                    </div>
                </div>
            </template>
        </StoneBoard>

        <PlayerList />

        <RevealCards ref="revealRef" :width="revealArea.width" :height="revealArea.height" :style="{ left: `${revealArea.left}px`, width: `${revealArea.width}px`, top: `${revealArea.top}px`, height: `${revealArea.height}px` }" />

        <div v-show="showTrash" ref="trashRef" class="trash-zone" :class="{ 'trash-zone--disabled': !canSwapCard }" :title="canSwapCard ? $t('swap_hint', swapCost) : $t('swap_need_points', swapCost)">
            <TrashCan :size="44" />
            <span class="trash-zone__label">{{ $t('swap') }}<br />{{ $t('swap_cost', swapCost) }}</span>
        </div>

        <div ref="handAreaRef" class="hand-area absolute left-0 right-0 flex justify-center pointer-events-none">
            <div v-show="isRoundActive" ref="handRef" class="hand-deck z-10 relative" :class="{ 'hand-deck--active': isRoundActive, 'hand-deck--czar': isCurrentPlayerCzar }">
                <div v-for="(white_card, index) in currentPlayerCards" :key="`${white_card.pack}-${white_card.card_id}-${index}`" class="madness-card card-white card-sm draggable-card" :data-pack="white_card.pack" :data-card-id="white_card.card_id" :class="{ 'card-unfilled': white_card.unfilled, 'card-written': isWrittenCard(white_card) }" @click="openBlankCard(white_card)">
                    <div v-if="white_card.unfilled" class="card-unfilled__prompt">
                        <Pencil :size="32" />
                        <span>{{ $t('blank_card_prompt') }}</span>
                        <span class="card-unfilled__action">{{ $t('blank_card_action') }}</span>
                    </div>
                    <div v-else v-html="whiteCardFaceHtml(white_card)"></div>
                </div>

                <div v-if="isCurrentPlayerCzar" class="hand-czar-banner">{{ $t('you_are_czar') }}</div>
                <div v-if="isWaitingForRound" class="hand-czar-banner">{{ $t('joining_next_round') }}</div>
            </div>
        </div>
    </div>
</template>
