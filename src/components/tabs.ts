import type { InjectionKey, Ref } from 'vue'

export type TabDef = { name: string; label: string }

export type TabsContext = {
    registerTab: (tab: TabDef) => void
    active: Ref<string | null>
}

export const TABS_KEY: InjectionKey<TabsContext> = Symbol('tabs')
