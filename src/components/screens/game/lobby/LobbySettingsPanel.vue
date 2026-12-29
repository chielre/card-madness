<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import ChevronDown from 'vue-material-design-icons/ChevronDown.vue'
import { useLobbyStore } from '@/store/LobbyStore'
import { buildNumberOptions, buildTimeOptions, useLobbySettingModel } from '@/composables/useLobbySettingModel'
import Tabs from '@/components/ui/Tabs.vue'
import Tab from '@/components/ui/Tab.vue'
import ToggleSwitch from '@/components/ui/ToggleSwitch.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import SettingRow from '@/components/ui/SettingRow.vue'
import SubSettings from '@/components/ui/SubSettings.vue'
import TextInput from '@/components/ui/TextInput.vue'
import IconButton from '@/components/ui/IconButton.vue'
import { useConnectionStore } from '@/store/ConnectionStore'
import type { CzarSelectionMode, LobbyVisibility } from '@/types/lobbySettings'
import { resolvePacks } from '@/utils/packs'

const lobby = useLobbyStore()
const lobbySettings = computed(() => lobby.settings)
const { canEditSettings, applyLobbySettings, toggleModel, numberModel } = useLobbySettingModel()
const { t } = useI18n()
const connection = useConnectionStore()
const settingOptions = computed(() => connection.rules?.settings.options)

const keepLobbyOpenToggle = toggleModel('keepLobbyOpen')
const cardSwapEnabledToggle = toggleModel('cardSwapEnabled')
const czarRatingEnabledToggle = toggleModel('czarRatingEnabled')
const blankCardsEnabledToggle = toggleModel('blankCardsEnabled')

const selectedRoundTimeMs = numberModel('roundTimeMs')
const selectedCzarPickTimeMs = numberModel('czarPickTimeMs')
const selectedRoundCount = numberModel('roundCount')
const selectedSelectionLockTimeMs = numberModel('selectionLockTimeMs')
const selectedCzarRatingTimeMs = numberModel('czarRatingTimeMs')
const selectedMaxPlayers = numberModel('maxPlayers')
const selectedBlankCardsPerPlayer = numberModel('blankCardsPerPlayer')

const selectedCzarVoteTimeMs = numberModel('czarVoteTimeMs')
const selectedCzarSelectionMode = computed<CzarSelectionMode>({
    get: () => lobbySettings.value.czarSelectionMode,
    set: (value) => { void applyLobbySettings({ czarSelectionMode: value }) },
})
const isCzarSelectionOn = computed(() => !!lobbySettings.value.czarSelectionMode && lobbySettings.value.czarSelectionMode !== 'off')
const hasCzarQuestions = computed(() => resolvePacks()
    .filter((pack) => !lobby.selectedPacks.length || lobby.selectedPacks.includes(pack.id))
    .some((pack) => pack.czarQuestionCount > 0))

const visibilityDraft = ref<LobbyVisibility | null>(null)
const passwordInput = ref('')
const passwordError = ref('')
const passwordSaved = ref(false)

const selectedVisibility = computed<LobbyVisibility>({
    get: () => visibilityDraft.value ?? lobbySettings.value.visibility,
    set: (value) => {
        passwordError.value = ''
        passwordSaved.value = false
        if (value === 'password' && lobbySettings.value.visibility !== 'password') {
            visibilityDraft.value = 'password'
            return
        }
        visibilityDraft.value = null
        void applyLobbySettings({ visibility: value })
    },
})

const showPasswordInput = computed(() => canEditSettings.value && selectedVisibility.value === 'password')

const PASSWORD_ERRORS: Record<string, string> = {
    password_required: 'error_password_required',
    password_too_long: 'error_password_too_long',
}

const savePassword = async () => {
    if (!passwordInput.value || !lobby.lobbyId) return
    const res = await lobby.updateLobbySettings(lobby.lobbyId, { visibility: 'password' }, passwordInput.value)
    if (res?.error) {
        passwordError.value = t(PASSWORD_ERRORS[res.error] ?? 'error_settings_failed')
        return
    }
    visibilityDraft.value = null
    passwordInput.value = ''
    passwordError.value = ''
    passwordSaved.value = true
}

const visibilityOptions = computed(() => (settingOptions.value?.visibility ?? []).map((value) => ({ value, label: t(`visibility_${value}`) })))
const maxPlayersOptions = computed(() => buildNumberOptions(settingOptions.value?.maxPlayers))
const blankCardsOptions = computed(() => buildNumberOptions(settingOptions.value?.blankCardsPerPlayer))
const czarSelectionModeOptions = computed(() => (settingOptions.value?.czarSelectionMode ?? []).map((value) => ({ value, label: t(`czar_selection_mode_${value}`) })))
const czarVoteTimeOptions = computed(() => buildTimeOptions(settingOptions.value?.czarVoteTimeMs))
const roundTimeOptions = computed(() => buildTimeOptions(settingOptions.value?.roundTimeMs))
const czarPickTimeOptions = computed(() => buildTimeOptions(settingOptions.value?.czarPickTimeMs))
const roundCountOptions = computed(() => buildNumberOptions(settingOptions.value?.roundCount))
const czarRatingTimeOptions = computed(() => buildTimeOptions(settingOptions.value?.czarRatingTimeMs))
const selectionLockTimeOptions = computed(() => buildTimeOptions(settingOptions.value?.selectionLockTimeMs))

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
let settingsResizeObserver: ResizeObserver | null = null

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
    if (el && typeof ResizeObserver !== 'undefined') {
        settingsResizeObserver = new ResizeObserver(() => updateSettingsScroll())
        settingsResizeObserver.observe(el)
        if (el.firstElementChild) settingsResizeObserver.observe(el.firstElementChild)
    }
})

onBeforeUnmount(() => {
    settingsMutationObserver?.disconnect()
    settingsMutationObserver = null
    settingsResizeObserver?.disconnect()
    settingsResizeObserver = null
    window.removeEventListener('resize', updateSettingsScroll)
})
</script>

<template>
    <div class="relative">
        <div
            ref="settingsScrollRef"
            @scroll="updateSettingsScroll"
            class="settings-scroll bg-white border-4 border-b-8 rounded-xl border-black p-6 text-black lg:overflow-y-auto lg:h-[calc(100vh-280px)]"
        >
            <Tabs stable-height="below-lg">
                <Tab name="lobby" :label="$t('settings_lobby_tab')">
                    <div class="space-y-5">
                        <SettingRow :title="$t('settings_lobby_open')" :description="$t('settings_lobby_open_description')">
                            <ToggleSwitch class="mt-1" name="lobby-open-setting" v-model="keepLobbyOpenToggle" :disabled="!canEditSettings" />
                        </SettingRow>
                        <div>
                            <SettingRow :title="$t('settings_visibility')" :description="$t('settings_visibility_description')">
                                <BaseSelect v-model="selectedVisibility" :options="visibilityOptions" :disabled="!canEditSettings" name="visibility-setting" />
                            </SettingRow>
                            <SubSettings :open="showPasswordInput" :scroll-to="canEditSettings">
                                <SettingRow :title="$t('settings_password')" :description="$t('settings_password_description')">
                                    <form class="flex flex-col gap-2 w-full" @submit.prevent="savePassword">
                                        <div class="flex items-center gap-2">
                                            <TextInput v-model="passwordInput" size="sm" type="password" autocomplete="new-password" :maxlength="connection.rules?.limits.passwordMaxLength" :placeholder="$t('settings_password_placeholder')" />
                                            <IconButton icon="ContentSave" size="sm" color="black" :label="$t('settings_password_save')" :disabled="!passwordInput" @click="savePassword" />
                                        </div>
                                        <p v-if="passwordError" class="text-red-600 text-sm font-bold">{{ passwordError }}</p>
                                        <p v-else-if="passwordSaved" class="text-green-700 text-sm font-bold">{{ $t('settings_password_saved') }}</p>
                                    </form>
                                </SettingRow>
                            </SubSettings>
                        </div>
                        <SettingRow :title="$t('settings_max_players')" :description="$t('settings_max_players_description')">
                            <BaseSelect v-model="selectedMaxPlayers" :options="maxPlayersOptions" :disabled="!canEditSettings" name="max-players-setting" />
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
                        <div>
                            <SettingRow :title="$t('settings_czar_selection')" :description="$t('settings_czar_selection_description')">
                                <BaseSelect v-model="selectedCzarSelectionMode" :options="czarSelectionModeOptions" :disabled="!canEditSettings" name="czar-selection-setting" />
                                <p v-if="isCzarSelectionOn && !hasCzarQuestions" class="text-red-600 text-sm font-bold">{{ $t('settings_czar_selection_no_questions') }}</p>
                            </SettingRow>
                            <SubSettings :open="isCzarSelectionOn" :scroll-to="canEditSettings">
                                <SettingRow :title="$t('settings_czar_vote_time')" :description="$t('settings_czar_vote_time_description')">
                                    <BaseSelect v-model="selectedCzarVoteTimeMs" :options="czarVoteTimeOptions" :disabled="!canEditSettings" name="czar-vote-time-setting" />
                                </SettingRow>
                            </SubSettings>
                        </div>
                        <SettingRow :title="$t('settings_selection_lock_time')" :description="$t('settings_selection_lock_time_description')">
                            <BaseSelect v-model="selectedSelectionLockTimeMs" :options="selectionLockTimeOptions" :disabled="!canEditSettings" name="selection-lock-time-setting" />
                        </SettingRow>
                        <SettingRow :title="$t('settings_card_swap')" :description="$t('settings_card_swap_description', lobby.points?.cardSwapCost ?? 0)">
                            <ToggleSwitch class="mt-1" name="card-swap-setting" v-model="cardSwapEnabledToggle" :disabled="!canEditSettings" />
                        </SettingRow>
                        <div>
                            <SettingRow :title="$t('settings_blank_cards')" :description="$t('settings_blank_cards_description')">
                                <ToggleSwitch class="mt-1" name="blank-cards-setting" v-model="blankCardsEnabledToggle" :disabled="!canEditSettings" />
                            </SettingRow>
                            <SubSettings :open="lobbySettings.blankCardsEnabled" :scroll-to="canEditSettings">
                                <SettingRow :title="$t('settings_blank_cards_count')" :description="$t('settings_blank_cards_count_description')">
                                    <BaseSelect v-model="selectedBlankCardsPerPlayer" :options="blankCardsOptions" :disabled="!canEditSettings" name="blank-cards-count-setting" />
                                </SettingRow>
                            </SubSettings>
                        </div>
                        <div>
                            <SettingRow :title="$t('settings_czar_rating')" :description="$t('settings_czar_rating_description')">
                                <ToggleSwitch class="mt-1" name="czar-rating-setting" v-model="czarRatingEnabledToggle" :disabled="!canEditSettings" />
                            </SettingRow>
                            <SubSettings :open="lobbySettings.czarRatingEnabled" :scroll-to="canEditSettings">
                                <SettingRow :title="$t('settings_czar_rating_time')" :description="$t('settings_czar_rating_time_description')">
                                    <BaseSelect v-model="selectedCzarRatingTimeMs" :options="czarRatingTimeOptions" :disabled="!canEditSettings" name="czar-rating-time-setting" />
                                </SettingRow>
                            </SubSettings>
                        </div>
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
