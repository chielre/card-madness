import path from "node:path"
import { spawn } from "node:child_process"
import { envFlag } from "../utils/env.js"
import { PROJECT_ROOT } from "../utils/paths.js"

export async function updatePacksOnStart() {
    if (!envFlag("COMMUNITY_PACKS_UPDATE_ON_SERVER_START")) return

    const scriptPath = path.join(PROJECT_ROOT, "scripts", "install-packs.mjs")
    await new Promise<void>((resolve, reject) => {
        const child = spawn(process.execPath, [scriptPath], { stdio: "inherit", cwd: PROJECT_ROOT })
        child.on("error", reject)
        child.on("close", (code) => {
            if (code === 0) resolve()
            else reject(new Error(`install-packs exited with code ${code}`))
        })
    })
}
