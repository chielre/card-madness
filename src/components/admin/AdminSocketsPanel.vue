<script setup lang="ts">
import Panel from '@/components/ui/Panel.vue'
import { formatTime } from '@/utils/format'
import type { AdminSocket } from '@/composables/useAdminConnection'

defineProps<{ sockets: AdminSocket[] }>()
</script>

<template>
    <Panel>
        <h2 class="text-2xl font-black mb-4">{{ $t('admin_sockets') }}</h2>
        <p v-if="!sockets.length" class="font-bold">{{ $t('admin_no_sockets') }}</p>
        <div v-else class="overflow-x-auto">
            <table class="w-full text-left text-sm">
                <thead class="font-black border-b-4 border-black">
                    <tr>
                        <th class="py-1 pr-4">ID</th>
                        <th class="py-1 pr-4">{{ $t('admin_lobbies') }}</th>
                        <th class="py-1 pr-4">{{ $t('admin_connected_since') }}</th>
                        <th class="py-1 pr-4">{{ $t('admin_transport') }}</th>
                        <th class="py-1">{{ $t('admin_address') }}</th>
                    </tr>
                </thead>
                <tbody class="divide-y-2 divide-gray-200">
                    <tr v-for="socket in sockets" :key="socket.id">
                        <td class="py-1 pr-4 font-mono">{{ socket.id }}</td>
                        <td class="py-1 pr-4 font-mono">{{ socket.lobbies.join(', ') || '-' }}</td>
                        <td class="py-1 pr-4">{{ formatTime(socket.connectedAt) }}</td>
                        <td class="py-1 pr-4">{{ socket.transport ?? '-' }}</td>
                        <td class="py-1 font-mono">{{ socket.address ?? '-' }}</td>
                    </tr>
                </tbody>
            </table>
        </div>
    </Panel>
</template>
