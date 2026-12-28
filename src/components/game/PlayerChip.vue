<script setup lang="ts">
import PersonIcon from "vue-material-design-icons/Account.vue"

defineProps<{ name: string }>()
</script>

<template>
  <div class="flex gap-2 bg-white border-3 text-lg border-purple-950 border-b-6 px-3 py-2 rounded-xl text-purple-950 font-black">
    <PersonIcon />
    {{ name }}
  </div>
</template>
