import { defineConfig, mergeConfig } from 'vitest/config'
import viteConfig from './vite.config'

export default defineConfig((env) => mergeConfig(viteConfig(env), {
    test: {
        environment: 'happy-dom',
        env: { VITE_WS_SERVER_URL: 'http://localhost:3001' },
        include: ['src/**/*.spec.ts'],
    },
}))
