import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import gsap from 'gsap'
import CzarSelection from '@/components/screens/game/CzarSelection.vue'
import { i18n } from '@/i18n'
import { useConnectionStore } from '@/store/ConnectionStore'
import { useLobbyStore, type CzarSelection as Selection } from '@/store/LobbyStore'
import { loadCards } from '@/utils/cards'
import { serverNow } from '@/utils/serverClock'
import { installPacks } from './packFixtures'
import { RULES, SETTINGS } from './serverFixtures'

const voting = (extra: Partial<Selection> = {}): Selection => ({
    question: { pack: 'cm_base', question_id: 0 }, attempt: 1, maxAttempts: 4, status: 'voting', votedIds: [], ranking: [], ...extra,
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

    afterEach(() => { gsap.globalTimeline.timeScale(1) })

    const decided = voting({
        status: 'decided', votedIds: ['me', 'p2', 'p3'], votes: { me: 'p2', p2: 'p2', p3: 'me' },
        ranking: [{ playerId: 'p2', votes: 2 }, { playerId: 'me', votes: 1 }, { playerId: 'p3', votes: 0 }],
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

    it('draws the question first and opens the vote after the lottery', async () => {
        useLobbyStore().selectedPacks = ['cm_base']
        ;(i18n.global.locale as any).value = 'en'
        await loadCards(['cm_base'], 'en')
        const send = vi.spyOn(useConnectionStore(), 'emitWithAck').mockResolvedValue({ ok: true })
        useLobbyStore().setCzarSelection(voting({ votingOpensAt: serverNow() + 5000 }))
        const w = mountScreen()
        await nextTick()
        expect(w.find('[role="status"]').text()).toBe('Which question will it be?')
        await tile(w, 'me').find('button').trigger('click')
        expect(send).not.toHaveBeenCalled()
        gsap.globalTimeline.timeScale(50)
        await vi.waitFor(() => expect(w.find('[role="status"]').text()).toContain('Choose'))
        await tile(w, 'me').find('button').trigger('click')
        expect(send).toHaveBeenCalledTimes(1)
    })

    it('introduces the vote before the lottery', async () => {
        useLobbyStore().setCzarSelection(voting({ lotteryStartsAt: serverNow() + 3200, votingOpensAt: serverNow() + 8200 }))
        const send = vi.spyOn(useConnectionStore(), 'emitWithAck').mockResolvedValue({ ok: true })
        const w = mountScreen()
        await nextTick()
        expect(w.find('[data-czar-intro]').text()).toContain('Three')
        await tile(w, 'me').find('button').trigger('click')
        expect(send).not.toHaveBeenCalled()
        gsap.globalTimeline.timeScale(50)
        await vi.waitFor(() => expect(w.find('[data-czar-intro]').exists()).toBe(false))
    })

    it('shows the winner at once after a reconnect', () => {
        useLobbyStore().setCzarSelection(decided)
        expect(mountScreen().find('[role="status"]').text()).toBe('Two is de czar!')
    })

    it('forgets the last vote when the phase ends', () => {
        const lobby = useLobbyStore()
        lobby.setPhase('board')
        expect(lobby.czarSelection).toBeNull()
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
        useLobbyStore().setLobbySettings({ czarSelectionMode: 'once' })
        const w = mountScreen()
        useLobbyStore().setCzarSelection(decided)
        await nextTick()
        expect(w.find('[role="status"]').text()).toBe('De stemmen worden geteld...')
        expect(tile(w, 'me').text()).not.toContain('2.')
        gsap.globalTimeline.timeScale(50)
        await vi.waitFor(() => expect(w.find('[role="status"]').text()).toBe('Two is de czar!'))
        expect(w.find('[data-czar-winner]').text()).toBe('Two')
        expect(w.find('[role="status"]').text()).toBe('Two is de czar!')
        expect(tile(w, 'p2').text()).toContain('2 stemmen')
        expect(tile(w, 'p2').text()).toContain('Me, Two')
        expect(tile(w, 'me').text()).toContain('2.')
        expect(tile(w, 'p3').text()).toContain('3.')
    })
})
