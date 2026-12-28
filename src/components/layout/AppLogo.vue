<script setup lang="ts">
import logoUrl from '@/assets/images/logo.png'

withDefaults(defineProps<{ width?: number | string }>(), { width: 300 })
</script>

<template>
    <img :width="width" :src="logoUrl" alt="">
</template>
