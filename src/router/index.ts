import { createRouter, createWebHistory, RouteRecordRaw } from 'vue-router'
import CreateLobby from '@/pages/CreateLobby.vue'
import Main from '@/pages/Main.vue'
import Lobby from '@/pages/Lobby.vue'
import PublicLobbies from '@/pages/PublicLobbies.vue'
import ConnectionError from '@/pages/ConnectionError.vue'

const routes: RouteRecordRaw[] = [
    {
        path: '/',
        name: 'main',
        component: Main,
    },
    {
        path: '/lobby',
        name: 'lobby',
        component: CreateLobby,
    },
    {
        path: '/game/:id',
        name: 'game',
        component: Lobby,
    },
    {
        path: '/lobbies',
        name: 'lobbies',
        component: PublicLobbies,
    },
    {
        path: '/join',
        redirect: { name: 'lobbies' },
    },
    {
        path: '/error',
        name: 'error',
        component: ConnectionError,
    },
    ...(import.meta.env.STAGE === 'development'
        ? [
            { path: '/dev', name: 'dev', component: () => import('@/pages/Dev.vue') },
            { path: '/dev/ui', name: 'dev-ui', component: () => import('@/pages/DevUi.vue') },
            { path: '/dev/:state', name: 'dev-preview', component: () => import('@/pages/DevPreview.vue') },
        ]
        : []),
]

const router = createRouter({
    history: createWebHistory(import.meta.env.BASE_URL),
    routes,
})

export default router
