<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import ModalHeader from '@/components/ui/ModalHeader.vue'
import { useConnectionStore } from '@/store/ConnectionStore'
import { useLobbyStore } from '@/store/LobbyStore'
import { writtenTextSize, type ResolvedCard } from '@/utils/cards'
import { popEnter, popLeave } from '@/utils/transitionHooks'

const props = defineProps<{ card: ResolvedCard | null }>()
const emit = defineEmits<{ close: [] }>()

const lobby = useLobbyStore()
const connection = useConnectionStore()
const { t } = useI18n()

const modalRef = ref<InstanceType<typeof BaseModal> | null>(null)
const inputRef = ref<HTMLTextAreaElement | null>(null)
const text = ref('')
const errorMessage = ref('')
const isSaving = ref(false)
const maxLength = computed(() => connection.rules?.limits.blankCardTextMaxLength)

let draftCardId: number | null = null

watch(text, () => {
    errorMessage.value = ''
})

watch(() => props.card, async (card) => {
    if (!card) {
        modalRef.value?.close()
        return
    }
    if (card.card_id !== draftCardId) text.value = ''
    draftCardId = card.card_id
    errorMessage.value = ''
    await modalRef.value?.open()
    inputRef.value?.focus()
})

const save = async () => {
    const card = props.card
    if (!card || !text.value.trim() || isSaving.value) return

    isSaving.value = true
    const res = await lobby.fillBlankCard(card, text.value)
    isSaving.value = false
    if (props.card !== card) return
    if (res?.error && res.error !== 'already_filled') {
        errorMessage.value = t(res.error === 'text_required' ? 'error_blank_card_text' : 'error_blank_card_failed')
        return
    }
    emit('close')
}
</script>

<template>
    <BaseModal ref="modalRef" @request-close="emit('close')">
        <ModalHeader :title="$t('blank_card_title')" close-color="pink" @close="emit('close')" />

        <form class="mt-4 flex flex-col items-center" @submit.prevent="save" @keydown.esc="emit('close')">
            <div class="madness-card card-white card-written card-writing">
                <textarea
                    ref="inputRef"
                    v-model="text"
                    class="card-written__text block h-[236px] w-full resize-none bg-transparent outline-none placeholder:text-white/60"
                    :style="{ fontSize: `${writtenTextSize(text.length, 14.5)}cqw` }"
                    :maxlength="maxLength"
                    :placeholder="$t('blank_card_placeholder')"
                    :aria-label="$t('blank_card_title')"
                    @keydown.enter.prevent="save"
                ></textarea>
                <span v-if="maxLength" class="absolute bottom-3 right-3 text-tag">{{ text.length }}/{{ maxLength }}</span>
            </div>
            <Transition :css="false" @enter="popEnter" @leave="popLeave">
                <p v-if="errorMessage" role="alert" class="mt-3 text-red-600">{{ errorMessage }}</p>
            </Transition>
            <div class="flex w-full mt-6">
                <BaseButton class="flex-1" :disabled="!text.trim() || isSaving">{{ $t('blank_card_save') }}</BaseButton>
            </div>
        </form>
    </BaseModal>
</template>
