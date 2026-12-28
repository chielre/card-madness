const TRUTHY = new Set(["1", "true", "yes", "on"])

export const envFlag = (name: string) => TRUTHY.has(String(process.env[name] ?? "").trim().toLowerCase())

export const isDevStage = () => process.env.STAGE === "development"
