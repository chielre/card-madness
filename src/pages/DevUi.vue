<script setup lang="ts">
import { ref } from 'vue'
import Close from 'vue-material-design-icons/Close.vue'
import Cog from 'vue-material-design-icons/Cog.vue'

import PageShell from '@/components/layout/PageShell.vue'
import AppLogo from '@/components/layout/AppLogo.vue'
import Badge from '@/components/ui/Badge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import IconButton from '@/components/ui/IconButton.vue'
import ModalHeader from '@/components/ui/ModalHeader.vue'
import Panel from '@/components/ui/Panel.vue'
import PlayerChip from '@/components/ui/PlayerChip.vue'
import RangeInput from '@/components/ui/RangeInput.vue'
import SettingRow from '@/components/ui/SettingRow.vue'
import Tab from '@/components/ui/Tab.vue'
import Tabs from '@/components/ui/Tabs.vue'
import TextInput from '@/components/ui/TextInput.vue'
import ToggleSwitch from '@/components/ui/ToggleSwitch.vue'

const buttonColors = ['white', 'black', 'blue', 'pink', 'green'] as const
const buttonSizes = ['sm', 'md', 'lg'] as const
const badgeColors = ['white', 'gray', 'yellow', 'green', 'purple'] as const
const badgeSizes = ['sm', 'md', 'lg'] as const
const panelPaddings = ['sm', 'md', 'lg'] as const

const text = ref('')
const select = ref<string | number>('b')
const selectOptions = [
    { value: 'a', label: 'Option A' },
    { value: 'b', label: 'Option B' },
    { value: 'c', label: 'Option C' },
]
const toggle = ref<'on' | 'off'>('on')
const range = ref(50)
const clicks = ref(0)

const modalRef = ref<InstanceType<typeof BaseModal> | null>(null)
</script>

<template>
    <PageShell>
        <div class="relative w-full max-w-5xl mx-auto py-16 px-4 space-y-8">
            <div class="flex items-center gap-6">
                <AppLogo :width="200" />
                <h1 class="text-4xl font-black text-white text-outline-black">UI library</h1>
            </div>

            <Panel class="space-y-6">
                <h2 class="text-2xl font-black">BaseButton</h2>
                <div v-for="size in buttonSizes" :key="size" class="flex flex-wrap items-center gap-4">
                    <span class="w-24 font-bold">animated {{ size }}</span>
                    <BaseButton v-for="color in buttonColors" :key="color" :color="color" :size="size" @click="clicks++">{{ color }}</BaseButton>
                </div>
                <div class="flex flex-wrap items-center gap-4">
                    <span class="w-24 font-bold">block</span>
                    <BaseButton v-for="color in buttonColors" :key="color" type="block" :color="color">{{ color }}</BaseButton>
                </div>
                <div class="flex flex-wrap items-center gap-4">
                    <span class="w-24 font-bold">icons</span>
                    <BaseButton icon="Plus">Left icon</BaseButton>
                    <BaseButton icon="ContentCopy" icon-position="right">Right icon</BaseButton>
                    <BaseButton icon="Cog" color="pink" />
                    <BaseButton icon="Logout" color="pink" />
                    <BaseButton icon="Github" color="pink" />
                    <BaseButton icon="ScaleBalance" color="pink" />
                    <BaseButton icon="Close" size="sm" />
                    <BaseButton icon="Minus" size="sm" />
                </div>
                <div class="flex flex-wrap items-center gap-4">
                    <span class="w-24 font-bold">disabled</span>
                    <BaseButton disabled>Disabled</BaseButton>
                    <BaseButton disabled color="green" icon="Plus">Disabled</BaseButton>
                    <span class="text-sm text-gray-600">clicks: {{ clicks }}</span>
                </div>
            </Panel>

            <Panel class="space-y-6">
                <h2 class="text-2xl font-black">IconButton</h2>
                <div class="flex items-center gap-4">
                    <IconButton size="sm"><Close /></IconButton>
                    <IconButton><Close /></IconButton>
                    <IconButton><Cog /></IconButton>
                </div>
            </Panel>

            <Panel class="space-y-6">
                <h2 class="text-2xl font-black">Badge</h2>
                <div v-for="size in badgeSizes" :key="size" class="flex flex-wrap items-center gap-4">
                    <span class="w-24 font-bold">{{ size }}</span>
                    <Badge v-for="color in badgeColors" :key="color" :color="color" :size="size">{{ color }}</Badge>
                </div>
                <div class="flex flex-wrap items-center gap-4">
                    <span class="w-24 font-bold">tag</span>
                    <Badge color="yellow" shape="tag">czar</Badge>
                    <Badge color="green" shape="tag">winner</Badge>
                    <Badge weight="bold">NSFW</Badge>
                </div>
            </Panel>

            <Panel class="space-y-6">
                <h2 class="text-2xl font-black">Form controls</h2>
                <SettingRow title="TextInput" :description="`Value: ${text || '(empty)'}`">
                    <TextInput v-model="text" placeholder="Your name" />
                </SettingRow>
                <SettingRow title="BaseSelect" :description="`Value: ${select}`">
                    <BaseSelect v-model="select" :options="selectOptions" name="dev-select" />
                    <BaseSelect v-model="select" :options="selectOptions" size="sm" name="dev-select-sm" />
                    <BaseSelect v-model="select" :options="selectOptions" disabled name="dev-select-disabled" />
                </SettingRow>
                <SettingRow title="ToggleSwitch" :description="`Value: ${toggle}`">
                    <ToggleSwitch v-model="toggle" name="dev-toggle" />
                    <ToggleSwitch v-model="toggle" name="dev-toggle-disabled" disabled />
                </SettingRow>
                <SettingRow title="RangeInput" :description="`Value: ${range}`">
                    <RangeInput v-model="range" class="w-full" />
                    <RangeInput v-model="range" class="w-full" disabled />
                </SettingRow>
            </Panel>

            <Panel class="space-y-6">
                <h2 class="text-2xl font-black">Tabs</h2>
                <Tabs>
                    <Tab name="one" label="First tab">
                        <p>Content of the first tab.</p>
                    </Tab>
                    <Tab name="two" label="Second tab">
                        <p>Content of the second tab.</p>
                    </Tab>
                </Tabs>
            </Panel>

            <div class="grid grid-cols-3 gap-6">
                <Panel v-for="padding in panelPaddings" :key="padding" :padding="padding">
                    <h2 class="text-xl font-black">Panel {{ padding }}</h2>
                </Panel>
            </div>

            <Panel class="space-y-6">
                <h2 class="text-2xl font-black">PlayerChip</h2>
                <div class="flex gap-4">
                    <PlayerChip name="Alice" />
                    <PlayerChip name="Bob" />
                </div>
            </Panel>

            <Panel class="space-y-6">
                <h2 class="text-2xl font-black">BaseModal + ModalHeader</h2>
                <BaseButton color="blue" @click="modalRef?.open()">Open modal</BaseButton>
            </Panel>
        </div>

        <BaseModal ref="modalRef" @request-close="modalRef?.close()">
            <ModalHeader title="Modal title" @close="modalRef?.close()" />
            <p class="mt-4 text-lg text-gray-700">Modal body text.</p>
            <div class="mt-6 flex justify-end gap-3">
                <BaseButton color="black" @click="modalRef?.close()">Cancel</BaseButton>
                <BaseButton color="green" @click="modalRef?.close()">Confirm</BaseButton>
            </div>
        </BaseModal>
    </PageShell>
</template>
