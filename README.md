# dsh-compact-panel —— 上下文压缩面板与自动压缩

`dsh-compact-panel`（v0.5.0）是 DeepSeek Harness 的一个组合包（bundle），给对话页补上上下文压缩的「什么时候压」这一层：轮末判定占用、在真正空闲的时刻替你执行官方 `/compact`，并在输入框下方那个「上下文已用」圆环里加上阈值滑条、「立即压缩」与累计压缩次数。

压缩本身不是本包实现的。压缩后端仍然是官方的 `dsh-compaction-basic`，手动入口仍然是官方的 `/compact` 命令；本包只决定触发时机，并且走 `ctx.commands.execute(agent, '/compact')`，和你在输入框里敲 `/compact` 是同一条路径（包括 busy、无可压缩历史等错误文案）。

装进去之后你会看到：

- 上下文占用到达阈值时，会话在轮末空闲点自动压缩一次，你不用自己敲 `/compact`。goal 还在继续时，压缩会抢在下一轮开始之前完成。
- 点开圆环，多出「自动压缩阈值」滑条、「立即压缩」按钮和「累计压缩」一行。
- 阈值**按对话预设分开存**：拖滑条写的是当前会话所属预设的值，不影响别的预设。

## 它提供什么

本包在 profile 层插入四行：

| 行 id | 名字 | 作用 |
| --- | --- | --- |
| `auto-compact` | `dsh-compact-panel/auto-compact.js` | 轮末判定占用、在 `agent/status` 变为 `idle` 时执行 `/compact`；阈值按预设分开读 |
| `compact-backend` | `@deepseek-ai/dsh-compaction-basic`（`auto: true`、`thresholdRatio: 0.8`） | 官方压缩后端；`0.8` 是轮内的安全兜底（上下文溢出恢复、模型切换） |
| `compact-command` | `@deepseek-ai/dsh-command-compact` | 官方 `/compact` 命令 |
| `compact-control` | `dsh-compact-panel`（裸包名，`.` 导出即 `compact-control.js`） | 面板的 Host 半边：压缩计次投影 `compactPanel.compactions` + 三条 `/api/coding-next/compact/*` 路由 |

浏览器半边在 `client.js`：向 `conversation.composer.dock` 槽位注册一个圆环组件，展开后是阈值滑条、「立即压缩」、压缩次数与上下文构成（系统提示词 / 工具定义 / 对话消息）。

## 怎么用

1. 安装并启用（见「装上」）。
2. 对话页输入框下方有一个「上下文已用」圆环，显示百分比；点开弹窗：
   - **自动压缩阈值**：`1%`–`99%` 的滑条。拖动后约 600 ms 写入，提示「阈值已保存。」。旁边写明这一格属于哪个预设；如果这个预设还没单独设过，会写「这个预设还没单独设过，当前用默认 N%。」，并给出「回到默认 N%」的链接。
   - **立即压缩**：等同于执行 `/compact`。会话正在跑一轮时按钮变灰并提示「会话正在运行，空闲后才能压缩。」；原始历史大到摘要请求必然溢出时，会说明消息条数与 token 量，并建议分支出更短的新会话。
   - **累计压缩**：本会话成功压缩的次数，包含手动 `/compact` 与自动压缩，不含工具结果裁剪；悬停能看到最近一次成功压缩的时间。
3. 不用打开面板也会自动压缩：轮末占用达到阈值就挂起一次，等 agent 真正空闲时执行。

## 与官方预设的差异

官方 `ptc` / `standard` / `cordis` 三个预设各自在 **preset 内部**挂 `compaction-basic` + `command-compact` + `tool-result-pruner`，阈值只能由各预设自己的 `thresholdRatio` 决定，profile 层改不到 preset 内部的子行。

本包把前两者搬到 **profile 层**，好处是：

- 自动触发是全局的：对本 profile 的所有预设生效，不需要逐个改预设。
- 阈值改在插件之外（边车文件），拖动滑条不重启插件。
- 显式写死 `auto: true` 与 `thresholdRatio: 0.8`，不跟随上游默认值漂移。
- 多一个官方没有的能力：**按预设分别设阈值**，以及面板上的手动入口与计次。
- 额外注册一个持久投影 `compactPanel.compactions`，用来跨重启累计压缩次数。

没有改动的部分：压缩算法、摘要请求、压缩事件都还是官方的；本包不遮蔽任何提示词段，也不 deny 任何工具。

## 配置

### 插件 Config（`auto-compact` 行）

| 字段 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `threshold` | `number`（0–1） | `0.35` | 默认阈值：**没单独设过阈值的对话预设**用它。设置面板里能改 |

本包只声明这一个字段。

### 边车文件 `compact-panel.prefs.json`

- 位置：profile 目录下，和 `cordis.patch.yml` 同级。定位顺序是「`DSH_PROFILE_DIR` 环境变量 → `profileContext.dir` → `loader.baseDir` → `ctx.baseDir` → 系统临时目录」，并用 profile 根独有的 `cordis.patch.yml` 认定；都找不到才退回系统临时目录。
- 形状：

```json
{ "thresholds": { "standard": 0.24, "cordis": 0.31, "default": 0.27 } }
```

- `default` 是没有预设的会话（`presetForSession` 返回 `null`）用的键。
- 写入先写临时文件再 `rename`，避免留下半个 JSON；文件不存在、不是 JSON、形状不对一律当空，不会因此停掉压缩。

### 取值顺序

1. 边车文件里这个预设单独设过的值；
2. 插件 Config 的 `threshold`（也就是设置面板里那一栏）；
3. 内置 `0.35`。

### 为什么阈值不写进插件 Config

这是刻意设计，理由写在 `prefs.js` 顶部注释里：

- Config 是扁平的固定字段，设置面板只渲染 `meta.volatile` 下的固定键；把 `{ <预设id>: 数值 }` 这种动态对象塞进去，那一节会变成一堆读不懂的键。
- 写 Config 走 `configEditor` / `settings.update`，**每次都会重启这一行插件**。拖动阈值滑条一次重启一次，压缩正在进行时看起来像卡住（2026-11 就因此打断过一次压缩）。
- 偏好是「用户数据」不是「插件配置」，放边车文件读写便宜、改完立即生效，也方便你打开看一眼或删掉重置。

所以 `auto-compact.js` 在 teardown 里**不** abort 正在跑的压缩：压缩属于会话，不属于插件实例，插件卸载后它应该继续跑完。

### 诊断日志

`auto-compact.js` 会在 profile 目录写 `auto-compact.log`（取不到 profile 目录时退回系统临时目录），记录挂载、轮末占用比、触发与失败原因；超过 512 KiB 会清空重写；轮末占用低于 20% 不记，避免长会话把文件写爆。删掉 fs 相关代码即可完全停用日志。

## 已知限制

- **依赖官方包**：`@deepseek-ai/dsh-compaction-basic`、`@deepseek-ai/dsh-command-compact`，以及 Token 计量服务（`tokenMeter`）。压缩后端必须在场，否则 `/compact` 不存在。`auto-compact` 挂载 5 秒后会自检一次 `/compact` 是否真的注册上，结果写进日志。
- **平台**：只针对 Web / Desktop 的 `conversation.composer.dock` 槽位。面板用样式表隐藏官方那个圆环，规则里同时写了已知版本的哈希类名与一条结构规则；官方换实现后两条都可能失配，此时会并排出现两个圆环，不会一片空白。
- **会改动什么**：在 profile 层插入上表四行（与宿主平面里被 disabled 的同名行互为补充），注册一个映射到 `compactPanel.compactions` 的压缩计次投影，以及三条 `/api/coding-next/compact/{state,threshold,run}` 路由（仅 POST、仅同源环回；403 / 405 / 400 的失败一律返回 `{ ok: false, message }` ）。改动影响使用该 profile 的全部会话。
- **压缩抢空闲**：`agent/status` 变 `idle` 时才动手，用 `prepend` 排在 goal 驱动之前。抢不到空闲（别的驱动已经占住）时只跳过，等下一个轮末，不并发。
- **同一压力值只试一次**：失败要等占用再涨 5% 才重试；真正压成功才清锚点。外部压缩（手动 `/compact`、bili、官方 0.8 兜底）出现时也会清锚点，让下一轮重新评估。
- **超大历史会跳过**：原始 surface 加工具定义超过窗口 90% 时直接跳过（每会话只报一次），不白烧一次 LLM 调用。
- **与 bili（billion-context）互斥**：它的 gate 存在时（`globalThis.__BILI_DSH_COMPACTION_VERDICT__ === 'active'`）会把官方 `/compact` 整条命令关掉。此时自动压缩停手，面板只报一行状态，不再提供滑条与「立即压缩」。
- **`coding-next` 的旧副本**：`dsh-coding-next-preset` 的 `client.js` 里也带着一份同样面板。本包的 `client.js` 会立一面旗子 `globalThis.__dshCompactPanelClient = true`，那边看到旗子就不再渲染，所以两个包同时装也只会有一个圆环。
- **`thresholds` 键名**：边车文件按预设 id 建键，预设改名或换 id 后，旧键不会自动迁移。

## 装上

```bash
dsh plugin --profile <你的 profile> add github:monta-6969/dsh-compact-panel
```

安装完成后，组合包 `dsh-compact-panel` 会出现在侧边栏的**插件**页；安装新组合包默认启用，需要时在那里开关。开关或改动会影响使用该 profile 的全部会话。

## 许可

MIT
