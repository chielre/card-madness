<script setup lang="ts">
import { ref } from 'vue'
import Cog from 'vue-material-design-icons/Cog.vue'

import PageShell from '@/components/layout/PageShell.vue'
import AppLogo from '@/components/layout/AppLogo.vue'
import Badge from '@/components/ui/Badge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import BaseSelect from '@/components/ui/BaseSelect.vue'
import CodeInput from '@/components/ui/CodeInput.vue'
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
import { badgeColors, buttonColors, chipColors } from '@/components/ui/colors'
import { icons, type IconName } from '@/components/ui/icons'

const buttonSizes = ['sm', 'md', 'lg'] as const
const badgeSizes = ['sm', 'md', 'lg'] as const
const panelPaddings = ['sm', 'md', 'lg'] as const
const iconNames = Object.keys(icons) as IconName[]
const typeScale = [
    { cls: 'text-display', use: 'Big moments: READY, winner reveal' },
    { cls: 'text-title', use: 'Page titles' },
    { cls: 'text-heading', use: 'Panel and modal titles' },
    { cls: 'text-subheading', use: 'Section titles inside a panel' },
    { cls: 'text-label', use: 'Setting titles, list item names' },
    { cls: 'text-body', use: 'Running text' },
    { cls: 'text-caption', use: 'Descriptions and hints under a label' },
    { cls: 'text-tag', use: 'Small tags and counters' },
] as const

const text = ref('')
const smallText = ref('')
const code = ref('')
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

            <Panel class="space-y-4">
                <h2 class="text-heading">Typography</h2>
                <div v-for="item in typeScale" :key="item.cls" class="flex items-baseline gap-6 border-b-2 border-gray-200 pb-3" :class="item.cls === 'text-display' ? 'bg-purple-900 rounded-xl px-4 pt-3' : ''">
                    <span :class="item.cls">Card Madness</span>
                    <span class="ml-auto shrink-0 font-mono text-xs" :class="item.cls === 'text-display' ? 'text-white' : 'text-gray-500'">.{{ item.cls }} · {{ item.use }}</span>
                </div>
            </Panel>

            <Panel class="space-y-6">
                <h2 class="text-heading">BaseButton</h2>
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
                    <BaseButton icon="Refresh" size="sm" color="black">Small with icon</BaseButton>
                </div>
                <div class="flex flex-wrap items-center gap-6">
                    <span class="w-24 font-bold">badge</span>
                    <BaseButton v-for="size in buttonSizes" :key="size" :size="size" :badge="3">{{ size }}</BaseButton>
                    <BaseButton color="yellow" :badge="12">Two digits</BaseButton>
                    <BaseButton color="pink" badge="new">Text in the badge</BaseButton>
                    <BaseButton :badge="clicks || undefined" @click="clicks++">Click to count</BaseButton>
                </div>
                <div class="flex flex-wrap items-center gap-x-8 gap-y-6">
                    <span class="w-24 font-bold">badge color</span>
                    <BaseButton v-for="color in badgeColors" :key="color" size="sm" :badge="3" :badge-color="color">{{ color }}</BaseButton>
                </div>
                <div class="flex flex-wrap items-center gap-4">
                    <span class="w-24 font-bold">disabled</span>
                    <BaseButton disabled>Disabled</BaseButton>
                    <BaseButton disabled color="green" icon="Plus">Disabled</BaseButton>
                    <span class="text-sm text-gray-600">clicks: {{ clicks }}</span>
                </div>
            </Panel>

            <Panel class="space-y-6">
                <h2 class="text-heading">IconButton</h2>
                <div v-for="size in buttonSizes" :key="size" class="flex flex-wrap items-center gap-4">
                    <span class="w-24 font-bold">solid {{ size }}</span>
                    <IconButton v-for="color in buttonColors" :key="color" icon="Cog" :color="color" :size="size" :label="color" />
                    <IconButton icon="Cog" :size="size" disabled label="disabled" />
                </div>
                <div class="flex flex-wrap items-center gap-4">
                    <span class="w-24 font-bold">ghost</span>
                    <IconButton variant="ghost" size="sm" icon="Close" label="Close" />
                    <IconButton variant="ghost" icon="Close" label="Close" />
                    <IconButton variant="ghost" :icon="Cog" label="Component as icon" />
                </div>
                <div class="flex flex-wrap items-center gap-3">
                    <span class="w-24 font-bold">icons</span>
                    <IconButton v-for="name in iconNames" :key="name" :icon="name" size="sm" color="black" :label="name" />
                </div>
            </Panel>

            <Panel class="space-y-6">
                <h2 class="text-heading">Badge</h2>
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
                <h2 class="text-heading">Form controls</h2>
                <SettingRow title="TextInput" :description="`Value: ${text || '(empty)'} / ${smallText || '(empty)'}`">
                    <TextInput v-model="text" placeholder="Your name" />
                    <TextInput v-model="smallText" size="sm" placeholder="Small" />
                    <TextInput model-value="secret" type="password" size="sm" />
                    <TextInput model-value="Disabled" disabled />
                </SettingRow>
                <SettingRow title="CodeInput" :description="`Value: ${code || '(empty)'}`">
                    <CodeInput v-model="code" :length="5" label="Code" />
                    <CodeInput model-value="123" :length="5" label="Disabled code" disabled />
                </SettingRow>
                <SettingRow title="BaseSelect" :description="`Value: ${select}`">
                    <BaseSelect v-model="select" :options="selectOptions" name="dev-select" />
                    <BaseSelect v-model="select" :options="selectOptions" size="sm" name="dev-select-sm" />
                    <BaseSelect v-model="select" :options="selectOptions" disabled name="dev-select-disabled" />
                </SettingRow>
                <SettingRow title="ToggleSwitch" :description="`Value: ${toggle}`">
                    <ToggleSwitch v-model="toggle" name="dev-toggle" />
                    <ToggleSwitch v-model="toggle" name="dev-toggle-sm" size="sm" />
                    <ToggleSwitch v-model="toggle" name="dev-toggle-disabled" disabled />
                </SettingRow>
                <SettingRow title="RangeInput" :description="`Value: ${range}`">
                    <RangeInput v-model="range" class="w-full" />
                    <RangeInput v-model="range" class="w-full" disabled />
                </SettingRow>
            </Panel>

            <Panel class="space-y-6">
                <h2 class="text-heading">Tabs</h2>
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
                    <h2 class="text-subheading">Panel {{ padding }}</h2>
                </Panel>
            </div>

            <Panel class="space-y-6">
                <h2 class="text-heading">PlayerChip</h2>
                <div v-for="size in buttonSizes" :key="size" class="flex flex-wrap items-center gap-4">
                    <span class="w-24 font-bold">{{ size }}</span>
                    <PlayerChip v-for="color in chipColors" :key="color" :name="color" :color="color" :size="size" />
                </div>
            </Panel>

            <Panel class="space-y-6">
                <h2 class="text-heading">BaseModal + ModalHeader</h2>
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
