/**
 * 「每个对话预设各自的压缩阈值」——本插件的用户偏好存储。
 *
 * 为什么单独一个文件，而不是塞进插件 Config：
 *   - Config 是扁平的固定字段，设置面板只渲染 `meta.volatile` 下的固定键；把
 *     `{ <预设id>: 数值 }` 这种动态对象塞进去，设置面板那一节会变成一堆读不懂的键；
 *   - 写 Config 走 `configEditor`/`settings.update`，**每次都会重启这一行插件**。
 *     拖动阈值滑条一次重启一次，压缩正在进行时看起来像卡住（2026-11 就因此打断过压缩）；
 *   - 偏好是「用户数据」不是「插件配置」，放边车文件读写都便宜，改完立即生效，不重启，
 *     也方便用户自己打开看一眼或删掉重置。
 *
 * 位置：profile 目录下 `compact-panel.prefs.json`。应用进程里通常没有 `DSH_PROFILE_DIR`
 * 环境变量，所以按「环境变量 → `profileContext.dir` → loader baseDir → `ctx.baseDir` →
 * 系统临时目录」找，并用 profile 根独有的 `cordis.patch.yml` 认定（免得误写进 app.asar
 * 之类的目录）。形状：
 *   { "thresholds": { "standard": 0.24, "cordis": 0.31, "default": 0.27 } }
 * `default` 是没有预设的会话（`presetForSession` 返回 null）用的键。
 *
 * 解析顺序（见 `readThreshold` 的调用方）：本预设的值 → 插件 Config 里的默认值 → 内置 0.35。
 */
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** 边车文件名。 */
const FILE = 'compact-panel.prefs.json'
/** 没有预设的会话用这个键。 */
const FALLBACK_KEY = 'default'
/** profile 根独有的补丁文件：用它认定「这确实是 profile 目录」。 */
const PROFILE_MARKER = 'cordis.patch.yml'

/**
 * 定位 profile 目录。候选按可信度排序，取第一个**存在且带 profile 标记**的；
 * 都没标记就退回第一个存在的；实在找不到才用系统临时目录。
 * @param ctx - profile 级上下文（可选；拿不到 loader 时就只剩环境变量与临时目录）
 * @returns {string}
 */
export function profileDirectory(ctx) {
  // 显式指定的 profile 目录无条件优先（下载版/测试进程会用它把偏好指到别处）。
  const explicit = process.env.DSH_PROFILE_DIR
  if (typeof explicit === 'string' && explicit !== '') return explicit
  const candidates = []
  const push = (value) => {
    if (typeof value === 'string' && value !== '' && !candidates.includes(value)) candidates.push(value)
  }
  const home = process.env.DSH_HOME
  const profile = process.env.DSH_PROFILE
  if (typeof home === 'string' && home !== '' && typeof profile === 'string' && profile !== '') {
    push(join(home, 'profiles', profile))
  }
  // profileContext 报的就是当前 profile 的事实（`dir` = profile 目录，`home` = DSH_HOME）；
  // 应用进程里通常没有 DSH_PROFILE_DIR，这个服务是唯一可靠来源。
  // Cordis 上下文里没 inject 的服务属性一读就抛（"cannot get property … without inject"），
  // 所以每个候选都单独 try：拿不到就当没有，绝不能把插件挂载带下水。
  const probe = (getter) => {
    try {
      return getter()
    } catch {
      return undefined
    }
  }
  push(probe(() => ctx.get('profileContext')?.dir))
  push(probe(() => ctx.loader?.baseDir))
  push(probe(() => ctx.baseDir))
  for (const candidate of candidates) {
    try {
      if (existsSync(join(candidate, PROFILE_MARKER))) return candidate
    } catch {
      // 路径怪就跳过。
    }
  }
  for (const candidate of candidates) {
    try {
      if (existsSync(candidate)) return candidate
    } catch {
      // 同上。
    }
  }
  return tmpdir()
}

/**
 * @param ctx - 可选，见 `profileDirectory`
 * @returns {string} 边车文件的绝对路径。
 */
export function prefsPath(ctx) {
  return join(profileDirectory(ctx), FILE)
}

/** 阈值定义域：0–1 的比例，且必须大于 0。 */
const validThreshold = (value) => typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 1

/**
 * @param {unknown} presetId - `agentPresets.presetForSession()` 的结果
 * @returns {string} 用作 `thresholds` 的键
 */
export function presetKeyOf(presetId) {
  return typeof presetId === 'string' && presetId !== '' ? presetId : FALLBACK_KEY
}

/**
 * 这个会话属于哪个预设。取不到服务（早期挂载、preset 服务没装）就当没有预设。
 * @param ctx - profile 级上下文
 * @param session - 目标会话
 * @returns {string | null}
 */
export function presetIdOf(ctx, session) {
  if (session === undefined || session === null) return null
  try {
    const id = ctx?.get?.('agentPresets')?.presetForSession?.(session)
    return typeof id === 'string' && id !== '' ? id : null
  } catch {
    return null
  }
}

/**
 * 读整份偏好。文件不存在、不是 JSON、形状不对，一律当空（绝不能因为偏好读失败而停掉压缩）。
 * @param ctx - 可选，见 `profileDirectory`
 * @returns {{ thresholds: Record<string, number> }}
 */
export function readPrefs(ctx) {
  try {
    const parsed = JSON.parse(readFileSync(prefsPath(ctx), 'utf8'))
    const source = parsed !== null && typeof parsed === 'object' ? parsed.thresholds : undefined
    const thresholds = {}
    if (source !== null && typeof source === 'object') {
      for (const [key, value] of Object.entries(source)) {
        if (key !== '' && validThreshold(value)) thresholds[key] = value
      }
    }
    return { thresholds }
  } catch {
    return { thresholds: {} }
  }
}

/**
 * 这个预设单独设过的阈值；没设过返回 undefined（调用方退回默认值）。
 * @param ctx - 可选，见 `profileDirectory`
 * @param {unknown} presetId
 * @returns {number | undefined}
 */
export function readThreshold(ctx, presetId) {
  return readPrefs(ctx).thresholds[presetKeyOf(presetId)]
}

/**
 * 写入一个预设的阈值。先写临时文件再 rename，避免半个 JSON 留在盘上。
 * @param ctx - 可选，见 `profileDirectory`
 * @param {unknown} presetId
 * @param {number} value - 0–1 的比例
 * @returns {{ thresholds: Record<string, number> }}
 */
export function saveThreshold(ctx, presetId, value) {
  if (!validThreshold(value)) throw new Error('threshold must be a number in (0, 1]')
  const key = presetKeyOf(presetId)
  const thresholds = { ...readPrefs(ctx).thresholds, [key]: value }
  writePrefs(ctx, thresholds)
  return { thresholds }
}

/**
 * 删掉一个预设的阈值（回到默认值）。
 * @param ctx - 可选，见 `profileDirectory`
 * @param {unknown} presetId
 * @returns {{ thresholds: Record<string, number> }}
 */
export function clearThreshold(ctx, presetId) {
  const key = presetKeyOf(presetId)
  const thresholds = { ...readPrefs(ctx).thresholds }
  delete thresholds[key]
  writePrefs(ctx, thresholds)
  return { thresholds }
}

/**
 * @param ctx - 可选，见 `profileDirectory`
 * @param {Record<string, number>} thresholds
 */
function writePrefs(ctx, thresholds) {
  const target = prefsPath(ctx)
  mkdirSync(profileDirectory(ctx), { recursive: true })
  const temporary = `${target}.${process.pid}.tmp`
  writeFileSync(temporary, `${JSON.stringify({ thresholds }, null, 2)}\n`, 'utf8')
  try {
    renameSync(temporary, target)
  } catch (error) {
    try {
      unlinkSync(temporary)
    } catch {
      // 临时文件残留不影响读取（名字不匹配 FILE）。
    }
    throw error
  }
}
