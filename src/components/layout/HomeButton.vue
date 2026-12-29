<script setup lang="ts">
import { useRouter } from 'vue-router'
import IconButton from '@/components/ui/IconButton.vue'

const router = useRouter()
</script>

<template>
    <div class="fixed top-4 right-4 z-40" data-page-fixed>
        <IconButton color="pink" icon="Home" :label="$t('back_home')" @click="router.push({ name: 'main' })" />
    </div>
</template>
