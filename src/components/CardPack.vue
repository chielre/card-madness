<script setup lang="ts">
import { ref, watch } from "vue"
import InformationSymbol from 'vue-material-design-icons/InformationSymbol.vue';
import { strLimit } from "@/utils/str"
import { getLogoBottom } from "@/utils/logoBottom"
import type { ResolvedPack } from "@/utils/packs"
import Badge from "@/components/ui/Badge.vue"

const props = defineProps<{
    pack: ResolvedPack;
    selected: boolean;
}>()

const emit = defineEmits<{
    (e: 'show-info', packId: string): void
}>()

const logoBottom = ref(1)
watch(() => props.pack.nsfw && props.pack.logoUrl, async (url) => {
    logoBottom.value = 1
    if (!url) return
    const bottom = await getLogoBottom(url)
    if (url === props.pack.logoUrl) logoBottom.value = bottom
}, { immediate: true })

const openInfo = () => {
    emit('show-info', props.pack.id)
}

const isOfficialPack = () => {
    return props.pack.id.startsWith('cm_');
}

</script>

<template>
    <div class="madness-pack cursor-pointer shrink-0 aspect-[0.65/1] w-full select-none relative rounded-xl border-2 border-black outline-2 outline-white/50 -outline-offset-8 p-8 overflow-hidden text-left transition transform hover:-translate-y-1  active:scale-95  disabled:cursor-not-allowed " :class="selected ? 'scale-95 ring-8 ring-yellow-400/50' : 'group hover:scale-105 hover:-rotate-2 hover:z-20 hover:shadow-2xl '" :style="{ backgroundImage: `linear-gradient(to bottom, ${pack.backgroundColors.join(', ')})` }" :data-pack-id="pack.id" :data-selected="selected ? 'true' : 'false'">

        <div class="z-20 absolute inset-0 flex items-center justify-center backdrop-blur-xs bg-white/20" :class="selected ? 'block ' : 'hidden'">
            <div class="-rotate-20 text-white font-bold  text-outline-black" :class="selected ? 'text-2xl' : 'text-xl'">{{ $t('pack_selected') }}</div>
        </div>


        <button type="button" :aria-label="$t('pack_info')" :title="$t('pack_info')" class="group/info cursor-pointer transition-transform z-30 absolute top-0 right-0 w-16 h-16 rounded-bl-3xl flex items-center justify-center" :class="selected ? 'translate-x-0 translate-y-0' : 'group-hover:translate-x-0 group-hover:translate-y-0 delay-100 translate-x-20 -translate-y-20'" @click.stop="openInfo">
            <span class="w-10 h-10 rounded-full text-xl bg-black text-white outline-1 -outline-offset-4 flex items-center justify-center transition-colors group-hover/info:bg-white group-hover/info:text-black">
                <information-symbol />
            </span>
        </button>

        <div class="pack-background absolute top-[50%] left-[50%] translate-x-[-50%] translate-y-[-50%] w-[150%] h-[150%] bg-center bg-repeat opacity-60 pointer-events-none -rotate-12" :style="{ backgroundImage: `url(${pack.bgUrl})`, backgroundSize: '100px' }"></div>
        <div class="relative text-white font-bold flex flex-col h-full items-center justify-between w-full ">

            <div v-if="pack.deprecated" class="group-hover:scale-0  transition duration-250 absolute bottom-0 left-0  right-0 z-10 bg-red-600 border-2 border-b-4 shadow-lg py-1 px-3 rotate-1 border-red-800 text-center rounded-xl">
                Leaving Soon
            </div>

            <div class="relative mt-8 group-hover:scale-110 transition duration-250">
                <img width="100%" class=" " :src="pack.logoUrl">
                <img v-if="pack.nsfw" width="50" src="../assets/images/pack_nsfw.png" class="absolute left-3 mt-1.5 rotate-12" :style="{ top: `${logoBottom * 100}%` }" alt="">
            </div>

            <div class="group-hover:translate-y-24 group-hover:scale-0 transition duration-250">
                <div v-if="pack.partnerUrl" class="flex gap-2">
                    <div v-if="isOfficialPack()">
                        <img class="" width="75" src="../assets/images/logo.png" alt="">
                    </div>

                    <img class="" width="75" :src="pack.partnerUrl" alt="">
                </div>

                <img v-else-if="pack.authorUrl" width="75" :src="pack.authorUrl" :alt="pack.author?.name ?? ''">

                <div v-else-if="isOfficialPack()">
                    <img class="" width="75" src="../assets/images/logo.png" alt="">
                </div>
            </div>




        </div>
        <div class="absolute left-0 bottom-0  group-hover:opacity-100 translate-y-24 group-hover:translate-y-0 opacity-0 transition duration-250 bg-linear-to-t from-black/80 to-black/0 p-6  ">
            <div class="flex gap-4 items-center">
                <Badge v-if="pack.nsfw" weight="bold">NSFW</Badge>
                <Badge v-if="pack.extension?.base_pack" weight="bold">{{ $t('pack_extension') }}</Badge>
            </div>
            <div class="mt-2 text-outline-black text-white font-black">
                {{ strLimit(pack.name) }}
            </div>
            <div class="text-sm text-white font-bold mt-2 text-outline-black">

                {{ strLimit(pack.description) }}

            </div>
        </div>
    </div>
</template>
