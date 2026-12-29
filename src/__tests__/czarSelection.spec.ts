import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import CzarSelection from '@/components/screens/game/CzarSelection.vue'
import { i18n } from '@/i18n'
import { useConnectionStore } from '@/store/ConnectionStore'
import { useLobbyStore, type CzarSelection as Selection } from '@/store/LobbyStore'
import { installPacks } from './packFixtures'
import { RULES, SETTINGS } from './serverFixtures'

const voting = (extra: Partial<Selection> = {}): Selection => ({
    question: { pack: 'cm_base', question_id: 0 }, attempt: 1, maxAttempts: 4, status: 'voting', votedIds: [], ranking: [], drawn: false, ...extra,
})

describe('czar selection', () => {
    beforeAll(installPacks)

    beforeEach(() => {
        setActivePinia(createPinia())
        ;(i18n.global.locale as any).value = 'nl'
        useConnectionStore().$patch({ rules: RULES, playerId: 'me' })
        useLobbyStore().applyServerState({
            lobbyId: '12345', host: 'me', phase: 'czar-selection', selectedPacks: [], settings: SETTINGS,
            players: [{ id: 'me', name: 'Me' }, { id: 'p2', name: 'Two' }, { id: 'p3', name: 'Three' }], czarSelection: voting(),
        })
    })

    const mountScreen = () => mount(CzarSelection, { global: { plugins: [i18n] } })
    const tile = (w: ReturnType<typeof mountScreen>, id: string) => w.find(`[data-vote-player="${id}"]`)

    it('shows the question as plain text and sends one vote', async () => {
        const send = vi.spyOn(useConnectionStore(), 'emitWithAck').mockResolvedValue({ ok: true })
        const w = mountScreen()
        expect(w.find('[data-czar-question]').text()).toBe('Wie <b>test</b> er?')
        await tile(w, 'me').find('button').trigger('click')
        await tile(w, 'p2').find('button').trigger('click')
        expect(send.mock.calls).toEqual([['czar:selection-vote', { lobbyId: '12345', playerId: 'me' }]])
    })

    it('keeps the own vote until the next question, also after a resync', () => {
        const lobby = useLobbyStore()
        lobby.czarSelection!.myVote = 'p2'
        lobby.setCzarSelection(voting({ votedIds: ['me'] }))
        expect(lobby.czarSelection?.myVote).toBe('p2')
        lobby.setCzarSelection(voting({ attempt: 2 }))
        expect(lobby.czarSelection?.myVote).toBeNull()
        lobby.setCzarSelection(voting({ attempt: 2, votedIds: ['me'], myVote: 'p3' }))
        expect(lobby.czarSelection?.myVote).toBe('p3')
    })

    it('shows the winner, the order and who voted for whom', async () => {
        const w = mountScreen()
        useLobbyStore().setCzarSelection(voting({
            status: 'decided', votedIds: ['me', 'p2', 'p3'], votes: { me: 'p2', p2: 'p2', p3: 'me' },
            ranking: [{ playerId: 'p2', votes: 2 }, { playerId: 'me', votes: 1 }, { playerId: 'p3', votes: 0 }],
        }))
        useLobbyStore().setLobbySettings({ czarSelectionMode: 'once' })
        await nextTick()
        expect(w.find('[role="status"]').text()).toBe('Two is de czar!')
        expect(tile(w, 'p2').text()).toContain('2 stemmen')
        expect(tile(w, 'p2').text()).toContain('Me, Two')
        expect(tile(w, 'me').text()).toContain('2.')
        expect(tile(w, 'p3').text()).toContain('3.')
    })
})
