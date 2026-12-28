<script setup lang="ts">
import Panel from '@/components/ui/Panel.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import { formatBytes, formatDuration, formatTime } from '@/utils/format'
import type { AdminOverview } from '@/composables/useAdminConnection'

defineProps<{ stats: AdminOverview['stats'] }>()
const emit = defineEmits<{ 'clear-caches': []; 'free-memory': []; restart: [] }>()
</script>

<template>
    <Panel>
        <h2 class="text-2xl font-black mb-4">{{ $t('admin_server') }}</h2>
        <dl class="grid grid-cols-2 md:grid-cols-4 gap-4 font-bold">
            <div><dt class="text-sm text-gray-600">{{ $t('admin_uptime') }}</dt><dd>{{ formatDuration(stats.uptimeS) }}</dd></div>
            <div><dt class="text-sm text-gray-600">{{ $t('admin_started') }}</dt><dd>{{ formatTime(stats.startedAt) }}</dd></div>
            <div><dt class="text-sm text-gray-600">{{ $t('admin_lobbies') }}</dt><dd>{{ stats.lobbyCount }}</dd></div>
            <div><dt class="text-sm text-gray-600">{{ $t('admin_sockets') }}</dt><dd>{{ stats.socketCount }}</dd></div>
            <div><dt class="text-sm text-gray-600">RSS</dt><dd>{{ formatBytes(stats.memory.rss) }}</dd></div>
            <div><dt class="text-sm text-gray-600">Heap</dt><dd>{{ formatBytes(stats.memory.heapUsed) }} / {{ formatBytes(stats.memory.heapTotal) }}</dd></div>
            <div><dt class="text-sm text-gray-600">Node</dt><dd>{{ stats.node }}</dd></div>
            <div><dt class="text-sm text-gray-600">PID</dt><dd>{{ stats.pid }}</dd></div>
        </dl>
        <div class="flex flex-wrap gap-3 mt-6">
            <BaseButton size="sm" @click="emit('clear-caches')">{{ $t('admin_clear_caches') }}</BaseButton>
            <BaseButton size="sm" :disabled="!stats.gcAvailable" @click="emit('free-memory')">{{ $t('admin_free_memory') }}</BaseButton>
            <BaseButton size="sm" color="pink" @click="emit('restart')">{{ $t('admin_restart') }}</BaseButton>
        </div>
        <p v-if="!stats.gcAvailable" class="mt-2 text-sm text-gray-600">{{ $t('admin_gc_unavailable') }}</p>
    </Panel>
</template>
