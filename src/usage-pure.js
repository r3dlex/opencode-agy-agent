const WINDOW_SECONDS = {
  "5h": 5 * 3600,
  daily: 86_400,
  weekly: 7 * 86_400,
  "7d": 7 * 86_400,
  monthly: 30 * 86_400,
}

const NOT_LOGGED_IN = /not logged in|sign in|log in|unauthenticated|authenticate/i
const EFFORT_SUFFIX = /-(?:low|medium|high|xhigh|max)$/i

export function parseUsageOutput(stdout, stderr = "", exitCode = 0) {
  let payload
  try {
    payload = JSON.parse(stdout.trim())
  } catch {
    const text = `${stderr}\n${stdout}`
    return { configured: !NOT_LOGGED_IN.test(text), ok: false, groups: [] }
  }
  const groups = payload?.command?.data?.groups
  if (exitCode === 0 && payload?.status === "SUCCESS" && Array.isArray(groups) && groups.length > 0) {
    return { configured: true, ok: true, groups }
  }
  const text = `${payload?.response ?? ""}\n${payload?.error ?? ""}\n${stderr}`
  return { configured: !NOT_LOGGED_IN.test(text), ok: false, groups: [] }
}

export function selectWindows(groups, modelId, catalog = []) {
  if (!Array.isArray(groups) || groups.length === 0) return {}
  const matched = modelId ? matchGroup(groups, modelId, catalog) : undefined
  if (matched) return groupWindows(matched)
  if (groups.length === 1) return groupWindows(groups[0])
  const windows = {}
  for (const group of groups) {
    const scope = typeof group?.name === "string" ? group.name.trim().slice(0, 40) : ""
    for (const [key, value] of Object.entries(groupWindows(group))) {
      windows[scope ? `${key}:${scope}` : key] = value
    }
  }
  return windows
}

function matchGroup(groups, modelId, catalog) {
  const raw = String(modelId).trim()
  if (!raw) return undefined
  const base = raw.replace(EFFORT_SUFFIX, "")
  const entry = catalog.find((item) => item?.id === raw || item?.id === base)
  const needles = [entry?.name, raw, base].map(normalize).filter(Boolean)
  for (const group of groups) {
    const desc = normalize(group?.description)
    if (!desc) continue
    if (needles.some((needle) => desc.includes(needle))) return group
  }
  const id = normalize(base)
  const family = /\b(?:claude|gpt|oss)\b/.test(id) ? "third-party" : /\b(?:gemini|orchestrator)\b/.test(id) ? "gemini" : undefined
  if (!family) return undefined
  return groups.find((group) => {
    const label = `${normalize(group?.name)} ${(group?.buckets ?? []).map((b) => normalize(b?.id)).join(" ")}`
    return family === "gemini" ? label.includes("gemini") : /\b(?:claude|gpt|3p)\b/.test(label)
  })
}

function groupWindows(group) {
  const buckets = Array.isArray(group?.buckets) ? group.buckets : []
  const items = []
  for (const bucket of buckets) {
    const key = typeof bucket?.window === "string" && bucket.window.trim() ? bucket.window.trim() : undefined
    const fraction = typeof bucket?.remaining_fraction === "number" && Number.isFinite(bucket.remaining_fraction)
      ? Math.min(1, Math.max(0, bucket.remaining_fraction))
      : null
    if (!key || fraction === null) continue
    const remainingPercent = roundPercent(fraction * 100)
    const usedPercent = roundPercent((1 - fraction) * 100)
    const windowSeconds = WINDOW_SECONDS[key.toLowerCase()] ?? null
    const parsedReset = typeof bucket.reset_time === "string" ? Date.parse(bucket.reset_time) : NaN
    const resetAt = Number.isFinite(parsedReset) && parsedReset > 0 ? parsedReset : null
    items.push({
      key,
      order: windowSeconds ?? Number.MAX_SAFE_INTEGER,
      window: { usedPercent, remainingPercent, windowSeconds, resetAt },
    })
  }
  items.sort((a, b) => a.order - b.order)
  return Object.fromEntries(items.map((item) => [item.key, item.window]))
}

const roundPercent = (value) => Math.round(Math.min(100, Math.max(0, value)) * 100) / 100

const normalize = (value) =>
  typeof value === "string"
    ? value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
    : ""
