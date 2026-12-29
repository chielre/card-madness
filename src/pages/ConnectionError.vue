<script setup lang="ts">
import BaseButton from '@/components/ui/BaseButton.vue'
import AppLogo from '@/components/layout/AppLogo.vue'
import { useConnectionStore } from '@/store/ConnectionStore'

const reconnect = () => {
    let connection = useConnectionStore();
    connection.connect();
}


</script>

<template>
    <div class="flex-1 min-h-screen overflow-hidden">
        <div class="page-main min-h-screen flex justify-center items-center">
            <div class="flex flex-col items-center">
                <AppLogo class="m-auto" />
                <div class="bg-white text-black border-black rounded-xl border-8 p-8 text-2xl font-bold max-w-1/2 mt-8 text-center">
                    <h1 class="font-bold text-4xl mb-5">{{ $t('whoops') }}</h1>
                    {{ $t('connection_error_text') }}  <br>
                    <BaseButton @click="reconnect" class="mt-8 block" size="lg">{{ $t('connection_retry') }}</BaseButton>
                </div>
            </div>
        </div>
    </div>
</template>