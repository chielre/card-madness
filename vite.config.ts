import { defineConfig, loadEnv } from "vite"
import vue from "@vitejs/plugin-vue"
import path from "path"
import tailwindcss from "@tailwindcss/vite"

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, process.cwd(), "")

    return {
        plugins: [vue(), tailwindcss()],
        base: '/card-madness/',
        define: {
            'import.meta.env.STAGE': JSON.stringify(env.STAGE),
            'import.meta.env.SKIP_MAKER_INTRO': JSON.stringify(env.SKIP_MAKER_INTRO),
            'import.meta.env.DEV_SKIP_MUSIC_PRELOAD': JSON.stringify(env.DEV_SKIP_MUSIC_PRELOAD),
        },

        resolve: {
            alias: {
                "@": path.resolve(__dirname, "./src"),
                "@components": path.resolve(__dirname, "./src/components"),
                "@store": path.resolve(__dirname, "./src/store"),
                "@ws": path.resolve(__dirname, "./src/ws"),
                "@assets": path.resolve(__dirname, "./src/assets"),
            },
        },

        server: {
            port: Number(env.VITE_DEV_PORT || 5173),
            open: true,
        },

        build: {
            sourcemap: false,
            target: "esnext",
            outDir: "dist",
            rollupOptions: {
                output: {
                    manualChunks(id) {
                        if (id.includes("node_modules/three")) {
                            return "three"
                        }

                        if (id.includes("node_modules/vue")) {
                            return "vue"
                        }

                        if (
                            id.includes("node_modules/gsap") ||
                            id.includes("node_modules/howler")
                        ) {
                            return "vendor"
                        }
                    },
                },
            },
        },
    }
})
