import * as tar from "tar";
import fs from "node:fs/promises"
import fsSync from "node:fs"
import path from "node:path"
import os from "node:os"
import https from "node:https"
import chalk from "chalk"
import dotenv from "dotenv"

dotenv.config({ path: path.resolve(process.cwd(), ".env"), quiet: true })

const COMMUNITY_PACKS_SOURCE_URL = "https://codeload.github.com/chielre/card-madness-packs/tar.gz/main"
const TRUTHY = new Set(["1", "true", "yes", "on"])
const MAX_REDIRECTS = 5
const DOWNLOAD_TIMEOUT_MS = 60_000

export function envFlag(name, fallback = false) {
  const raw = process.env[name]
  return raw == null ? fallback : TRUTHY.has(String(raw).trim().toLowerCase())
}

function resolvePacksDir(packsDirEnv) {
  return path.isAbsolute(packsDirEnv) ? packsDirEnv : path.resolve(process.cwd(), packsDirEnv)
}

function getPackFilterConfig() {
  return {
    includeNsfw: envFlag("COMMUNITY_PACKS_DOWNLOAD_INCLUDE_NSFW", true),
    onlyCm: envFlag("COMMUNITY_PACKS_DOWNLOAD_ONLY_CM"),
    includeDeprecated: envFlag("COMMUNITY_PACKS_DOWNLOAD_DEPRECATED"),
  }
}

function createSpinner(label) {
  const frames = ["|", "/", "-", "\\"]
  let index = 0
  let timer = null
  let current = label
  const tick = () => {
    const frame = frames[index % frames.length]
    index += 1
    process.stdout.write(`\r${chalk.cyan(frame)} ${current}`)
  }
  return {
    start() {
      if (timer) return
      tick()
      timer = setInterval(tick, 80)
    },
    update(next) {
      current = next
    },
    stop(message) {
      if (timer) clearInterval(timer)
      timer = null
      process.stdout.write(`\r${chalk.green("✔")} ${message}\n`)
    },
    fail(message) {
      if (timer) clearInterval(timer)
      timer = null
      process.stdout.write(`\r${chalk.red("✖")} ${message}\n`)
    },
  }
}

export function logError(err) {
  console.error(chalk.red(err?.message || err))
}

function downloadFile(url, destPath, redirectsLeft = MAX_REDIRECTS) {
  return new Promise((resolve, reject) => {
    const request = https.get(url, { timeout: DOWNLOAD_TIMEOUT_MS }, (res) => {
      if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume()
        if (redirectsLeft <= 0) return reject(new Error(`Too many redirects for ${url}`))
        const nextUrl = new URL(res.headers.location, url).toString()
        return resolve(downloadFile(nextUrl, destPath, redirectsLeft - 1))
      }
      if (res.statusCode !== 200) {
        res.resume()
        return reject(new Error(`Download failed (${res.statusCode}) for ${url}`))
      }
      const file = fsSync.createWriteStream(destPath)
      const fail = (err) => {
        file.destroy()
        fs.rm(destPath, { force: true }).finally(() => reject(err))
      }
      res.pipe(file)
      res.on("error", fail)
      file.on("error", fail)
      file.on("finish", () => file.close(resolve))
    })
    request.on("timeout", () => request.destroy(new Error(`Download timed out for ${url}`)))
    request.on("error", reject)
  })
}

async function extractArchive(archivePath, destDir) {
  await fs.mkdir(destDir, { recursive: true })
  await tar.x({
    file: archivePath,
    cwd: destDir,
    gzip: true,
  });
}

async function readPackMeta(packDir) {
  const packJsonPath = path.join(packDir, "pack.json")
  if (!fsSync.existsSync(packJsonPath)) return {}
  try {
    const raw = await fs.readFile(packJsonPath, "utf8")
    return raw.trim() ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

async function isPackDeprecated(packDir) {
  const deprecatedPath = path.join(packDir, "DEPRECATED.MD")
  return fsSync.existsSync(deprecatedPath)
}

async function shouldIncludePack(packDir, packName, filter) {
  if (filter.onlyCm && !packName.startsWith("cm_")) return false
  if (!filter.includeNsfw) {
    const meta = await readPackMeta(packDir)
    if (meta?.nsfw === true) return false
  }
  return true
}

async function copyPackDirs(sourceDir, targetDir, filter) {
  await fs.mkdir(targetDir, { recursive: true })
  const entries = await fs.readdir(sourceDir, { withFileTypes: true })
  let deprecatedCount = 0
  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    if (entry.name === ".github") continue
    const src = path.join(sourceDir, entry.name)
    const deprecated = await isPackDeprecated(src)
    if (deprecated && !filter.includeDeprecated) continue
    if (!(await shouldIncludePack(src, entry.name, filter))) continue
    const dst = path.join(targetDir, entry.name)
    await fs.rm(dst, { recursive: true, force: true })
    await fs.cp(src, dst, { recursive: true, force: true })
    if (deprecated) deprecatedCount += 1
  }
  return deprecatedCount
}

async function copyLicense(sourceDir, targetDir) {
  const licensePath = path.join(sourceDir, "LICENSE")
  if (!fsSync.existsSync(licensePath)) return
  await fs.mkdir(targetDir, { recursive: true })
  await fs.cp(licensePath, path.join(targetDir, "LICENSE"), { force: true })
}

async function fetchSource(tmpRoot) {
  const archivePath = path.join(tmpRoot, "packs.tar.gz")
  const extractDir = path.join(tmpRoot, "extract")

  await downloadFile(COMMUNITY_PACKS_SOURCE_URL, archivePath)
  await extractArchive(archivePath, extractDir)

  const topEntries = await fs.readdir(extractDir, { withFileTypes: true })
  return topEntries.length === 1 && topEntries[0].isDirectory()
    ? path.join(extractDir, topEntries[0].name)
    : extractDir
}

export async function installOrUpdatePacks(packsDirEnv, { label, updateOnly = false, clean } = {}) {
  const packsDir = resolvePacksDir(packsDirEnv)
  const filter = getPackFilterConfig()

  if (!envFlag("COMMUNITY_PACKS_ENABLED", true)) {
    console.log([
      `${chalk.red.bold('NOTE:')} ${chalk.red('Community packs are disabled')}\n`,
      `To enable community packs set the ${chalk.bgWhite.black.bold('COMMUNITY_PACKS_ENABLED')} variable in your .env file in the root folder of this project to ${chalk.bold('1')} \n`,
    ].join("\n"))
    return false
  }

  const spinner = createSpinner(label || "Downloading packs")
  spinner.start()
  const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), "card-madness-packs-"))

  try {
    const rootDir = await fetchSource(tmpRoot)
    if (clean ?? envFlag("COMMUNITY_PACKS_DOWNLOAD_CLEAN_DIR")) {
      spinner.update("Cleaning packs directory")
      await fs.rm(packsDir, { recursive: true, force: true })
    }
    spinner.update(updateOnly ? "Updating packs" : "Installing packs")
    await copyLicense(rootDir, packsDir)
    const deprecatedCount = await copyPackDirs(rootDir, packsDir, filter)
    spinner.stop(chalk.green(`${updateOnly ? "Packs updated" : "Packs installed"} to ${packsDir}`))
    if (deprecatedCount > 0) {
      console.log(chalk.yellow(`${deprecatedCount} deprecated pack(s).`))
    }
    return true
  } catch (err) {
    spinner.fail("Pack install failed")
    throw err
  } finally {
    await fs.rm(tmpRoot, { recursive: true, force: true })
  }
}
