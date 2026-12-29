<script setup lang="ts">
import PageShell from '@/components/layout/PageShell.vue'
import AppLogo from '@/components/layout/AppLogo.vue'
import Panel from '@/components/ui/Panel.vue'
import { previewGroups } from '@/dev/previewStates'

const linkClass = 'block rounded-lg border-2 border-b-4 border-black px-3 py-2 font-bold hover:bg-yellow-200 transition duration-150'
</script>

<template>
    <PageShell>
        <div class="w-full max-w-6xl mx-auto py-12 px-4">
            <div class="flex items-center gap-6 mb-8">
                <AppLogo :width="150" />
                <h1 class="text-title text-white text-outline-black">Dev previews</h1>
            </div>

            <div class="grid md:grid-cols-2 lg:grid-cols-3 gap-6 items-start">
                <Panel v-for="group in previewGroups" :key="group.title" padding="sm">
                    <h2 class="text-subheading mb-3">{{ group.title }}</h2>
                    <ul class="space-y-2">
                        <li v-for="state in group.states" :key="state.id">
                            <RouterLink :to="{ name: 'dev-preview', params: { state: state.id } }" :class="linkClass">{{ state.title }}</RouterLink>
                        </li>
                    </ul>
                </Panel>
                <Panel padding="sm">
                    <h2 class="text-subheading mb-3">Componenten</h2>
                    <RouterLink :to="{ name: 'dev-ui' }" :class="linkClass">UI library</RouterLink>
                </Panel>
            </div>
        </div>
    </PageShell>
</template>
