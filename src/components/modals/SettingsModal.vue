<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import BaseModal from '@/components/ui/BaseModal.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import ModalHeader from '@/components/ui/ModalHeader.vue'
import RangeInput from '@/components/ui/RangeInput.vue'

import { useAudioStore } from '@/store/AudioStore'
import { useLobbyStore } from '@/store/LobbyStore'
import { useUiStore } from '@/store/UiStore'
import { setLocaleCookie } from '@/utils/locale'
import { clamp01 } from '@/utils/math'

const modalRef = ref<InstanceType<typeof BaseModal> | null>(null)

const audio = useAudioStore()
const lobby = useLobbyStore()
const ui = useUiStore()
const { locale, availableLocales } = useI18n()

const localeLabels: Record<string, string> = {
  en: 'English',
  nl: 'Nederlands',
}

const localeOptions = computed(() =>
  availableLocales.map((value) => ({
    value,
    label: localeLabels[value] ?? value.toUpperCase(),
  }))
)

const applyLocale = (value: string) => {
  if (!availableLocales.includes(value)) return
  if (value === locale.value) return
  locale.value = value
  setLocaleCookie(value)
  if (lobby.lobbyId) {
    void lobby.setPlayerLanguage(lobby.lobbyId, value)
  }
}

const selectedLocale = computed({
  get: () => locale.value,
  set: (value) => {
    if (typeof value !== 'string') return
    applyLocale(value)
  },
})

const musicVolume = computed({
  get: () => Math.round(audio.musicMaster * 100),
  set: (value: number) => audio.setMusicMaster(clamp01(value / 100)),
})

const sfxVolume = computed({
  get: () => Math.round(audio.sfxMaster * 100),
  set: (value: number) => audio.setSfxMaster(clamp01(value / 100)),
})

watch(
  () => ui.isSettingsOpen,
  async (isOpen) => {
    if (isOpen) await modalRef.value?.open()
    else modalRef.value?.close()
  },
  { immediate: true }
)

const close = () => ui.closeSettings()
</script>

<template>
  <BaseModal ref="modalRef" @request-close="close">
    <ModalHeader :title="$t('settings_title')" close-color="pink" @close="close" />

    <div class="mt-6 space-y-6">
      <div>
        <div class="w-1/2">
          <div class="text-lg font-black">{{ $t('settings_language') }}</div>
          <p class="text-sm text-gray-600">{{ $t('settings_language_description') }}</p>
        </div>

        <div class="mt-3">
          <BaseSelect v-model="selectedLocale" :options="localeOptions" size="sm" name="locale" />
        </div>
      </div>

      <div>
        <div class="w-1/2">
          <div class="text-lg font-black">{{ $t('settings_music') }}</div>
          <p class="text-sm text-gray-600">{{ $t('settings_music_description') }}</p>
        </div>

        <RangeInput v-model="musicVolume" class="mt-3" :disabled="!audio.musicEnabled" />
      </div>

      <div class="mt-9">
        <div class="w-1/2">
          <div class="text-lg font-black">{{ $t('settings_effects') }}</div>
          <p class="text-sm text-gray-600">{{ $t('settings_effects_description') }}</p>
        </div>

        <RangeInput v-model="sfxVolume" class="mt-3" :disabled="!audio.sfxEnabled" />
      </div>
    </div>
  </BaseModal>
</template>
