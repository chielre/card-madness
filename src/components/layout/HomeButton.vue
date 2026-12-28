<script setup lang="ts">
import { useRouter } from 'vue-router'
import BaseButton from '@/components/ui/BaseButton.vue'

const router = useRouter()
</script>

<template>
    <div class="fixed top-4 right-4 z-40" data-page-fixed>
        <BaseButton size="md" color="pink" icon="Home" :title="$t('back_home')" :aria-label="$t('back_home')" @click="router.push({ name: 'main' })"></BaseButton>
    </div>
</template>
