<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import ChevronDown from 'vue-material-design-icons/ChevronDown.vue'
import { useLobbyStore } from '@/store/LobbyStore'
import { buildTimeOptions, useLobbySettingModel, type SelectOption } from '@/composables/useLobbySettingModel'
import Tabs from '@/components/ui/Tabs.vue'
import Tab from '@/components/ui/Tab.vue'
import ToggleSwitch from '@/components/ui/ToggleSwitch.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import SettingRow from '@/components/ui/SettingRow.vue'

const lobby = useLobbyStore()
const lobbySettings = computed(() => lobby.settings)
const { canEditSettings, toggleModel, numberModel } = useLobbySettingModel()

const keepLobbyOpenToggle = toggleModel('keepLobbyOpen')
const cardSwapEnabledToggle = toggleModel('cardSwapEnabled')
const czarRatingEnabledToggle = toggleModel('czarRatingEnabled')

const selectedRoundTimeMs = numberModel('roundTimeMs')
const selectedCzarPickTimeMs = numberModel('czarPickTimeMs')
const selectedRoundCount = numberModel('roundCount')
const selectedSelectionLockTimeMs = numberModel('selectionLockTimeMs')
const selectedCzarRatingTimeMs = numberModel('czarRatingTimeMs')

const roundTimeOptions = buildTimeOptions([40_000, 60_000, 120_000])
const czarPickTimeOptions = buildTimeOptions([40_000, 60_000, 120_000])
const roundCountOptions: SelectOption[] = [1, 2, 3, 4, 5, 6, 7, 8].map((value) => ({
    value,
    label: `${value}`,
}))
const czarRatingTimeOptions = buildTimeOptions([10_000, 30_000, 60_000, 120_000])
const selectionLockTimeOptions = buildTimeOptions([3_000, 5_000, 10_000, 15_000])

const settingsScrollRef = ref<HTMLElement | null>(null)
const settingsCanScroll = ref(false)
const settingsAtBottom = ref(true)

const updateSettingsScroll = () => {
    const el = settingsScrollRef.value
    if (!el) return
    settingsCanScroll.value = el.scrollHeight - el.clientHeight > 4
    settingsAtBottom.value = el.scrollHeight - el.scrollTop - el.clientHeight <= 4
}

let settingsMutationObserver: MutationObserver | null = null

onMounted(() => {
    void nextTick(updateSettingsScroll)
    const el = settingsScrollRef.value
    if (el && typeof MutationObserver !== 'undefined') {
        settingsMutationObserver = new MutationObserver(() => {
            void nextTick(updateSettingsScroll)
        })
        settingsMutationObserver.observe(el, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['style', 'class'],
        })
    }
    window.addEventListener('resize', updateSettingsScroll)
})

onBeforeUnmount(() => {
    settingsMutationObserver?.disconnect()
    settingsMutationObserver = null
    window.removeEventListener('resize', updateSettingsScroll)
})
</script>

<template>
    <div class="relative">
        <div
            ref="settingsScrollRef"
            @scroll="updateSettingsScroll"
            class="settings-scroll bg-white border-4 border-b-8 rounded-xl border-black p-6 text-black overflow-y-auto max-h-[calc(100vh-280px)]"
        >
            <Tabs>
                <Tab name="lobby" :label="$t('settings_lobby_tab')">
                    <div class="space-y-5">
                        <SettingRow :title="$t('settings_lobby_open')" :description="$t('settings_lobby_open_description')">
                            <ToggleSwitch class="mt-1" name="lobby-open-setting" v-model="keepLobbyOpenToggle" :disabled="!canEditSettings" />
                        </SettingRow>
                    </div>
                </Tab>

                <Tab name="game" :label="$t('settings_game_tab')">
                    <div class="space-y-5">
                        <SettingRow :title="$t('settings_round_time')" :description="$t('settings_round_time_description')">
                            <BaseSelect v-model="selectedRoundTimeMs" :options="roundTimeOptions" :disabled="!canEditSettings" name="round-time-setting" />
                        </SettingRow>
                        <SettingRow :title="$t('settings_czar_pick_time')" :description="$t('settings_czar_pick_time_description')">
                            <BaseSelect v-model="selectedCzarPickTimeMs" :options="czarPickTimeOptions" :disabled="!canEditSettings" name="czar-pick-time-setting" />
                        </SettingRow>
                        <SettingRow :title="$t('settings_round_count')" :description="$t('settings_round_count_description')">
                            <BaseSelect v-model="selectedRoundCount" :options="roundCountOptions" :disabled="!canEditSettings" name="round-count-setting" />
                        </SettingRow>
                        <SettingRow :title="$t('settings_selection_lock_time')" :description="$t('settings_selection_lock_time_description')">
                            <BaseSelect v-model="selectedSelectionLockTimeMs" :options="selectionLockTimeOptions" :disabled="!canEditSettings" name="selection-lock-time-setting" />
                        </SettingRow>
                        <SettingRow :title="$t('settings_card_swap')" :description="$t('settings_card_swap_description')">
                            <ToggleSwitch class="mt-1" name="card-swap-setting" v-model="cardSwapEnabledToggle" :disabled="!canEditSettings" />
                        </SettingRow>
                        <SettingRow :title="$t('settings_czar_rating')" :description="$t('settings_czar_rating_description')">
                            <ToggleSwitch class="mt-1" name="czar-rating-setting" v-model="czarRatingEnabledToggle" :disabled="!canEditSettings" />
                        </SettingRow>
                        <SettingRow v-if="lobbySettings.czarRatingEnabled" :title="$t('settings_czar_rating_time')" :description="$t('settings_czar_rating_time_description')">
                            <BaseSelect v-model="selectedCzarRatingTimeMs" :options="czarRatingTimeOptions" :disabled="!canEditSettings" name="czar-rating-time-setting" />
                        </SettingRow>
                    </div>
                </Tab>
            </Tabs>
        </div>

        <div
            v-show="settingsCanScroll && !settingsAtBottom"
            class="pointer-events-none absolute inset-x-1 bottom-1 flex h-16 items-end justify-center rounded-b-xl bg-linear-to-t from-white via-white/90 to-transparent pb-2"
        >
            <span class="flex items-center gap-1 text-xs font-black text-gray-500 animate-bounce">
                <ChevronDown :size="16" /> {{ $t('settings_more') }}
            </span>
        </div>
    </div>
</template>
