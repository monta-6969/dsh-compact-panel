window.__ModuleLoader__.load({
  id: 'dsh-compact-panel',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    // 这个包的客户端半边：自带「上下文已用」圆环与弹窗（阈值滑条 + 立即压缩 + 压缩次数）。
    // 下面这面旗子会被 dsh-coding-next-preset 的客户端读到——老版本那份还留着同样的
    // 面板做兜底，看到旗子就不再渲染，所以两边同时装箱也只会有一个圆环。
    globalThis.__dshCompactPanelClient = true

    /** Locale namespace owned by this plugin. */
    const NS = 'settings.compactPanel'
    /** Same-origin routes mounted by this bundle's Host half. */
    const ROUTES = '/api/coding-next'

    const zh = {
      usageLine: '上下文已用',
      ctxUsed: '上下文已用',
      ctxSystem: '系统提示词',
      ctxTools: '工具定义',
      ctxMessages: '对话消息',
      thresholdLabel: '自动压缩阈值',
      thresholdHint: '占用到 {percent}%（约 {tokens} tokens）时，在轮末空闲时自动压缩；goal 继续时会在下一轮开始前先压缩。',
      thresholdHintNoTokens: '占用到 {percent}% 时，在轮末空闲时自动压缩；goal 继续时会在下一轮开始前先压缩。',
      compactNow: '立即压缩',
      biliOwned: '压缩由 bili 接管：入口是 compress 工具，官方 /compact 已停用。',
      biliMissing: 'bili 已接管但代理不可达：compress 还没注册，当前没有可用的压缩入口。',
      compacting: '压缩中…',
      compactDone: '已压缩。',
      busyHint: '会话正在运行，空闲后才能压缩。',
      savedThreshold: '阈值已保存。',
      resetThresholdDone: '已回到默认阈值。',
      presetScoped: '只对「{preset}」这个预设生效',
      presetUsingDefault: '这个预设还没单独设过，当前用默认 {percent}%。',
      presetNoPreset: '当前会话没有预设，阈值单独保存。',
      resetToDefault: '回到默认 {percent}%',
      compactionLabel: '累计压缩',
      compactionValue: '已压缩 {total} 次',
      compactionNone: '还没有压缩过',
      compactionHint: '含手动 /compact 与自动压缩',
      failed: '操作失败：'
    }

    const en = {
      usageLine: 'Context used',
      ctxUsed: 'Context used',
      ctxSystem: 'System prompt',
      ctxTools: 'Tool definitions',
      ctxMessages: 'Conversation',
      thresholdLabel: 'Auto-compact threshold',
      thresholdHint: 'Compacts at the next idle point after a turn once usage reaches {percent}% (about {tokens} tokens); with a running goal it compacts before the next round starts.',
      thresholdHintNoTokens: 'Compacts at the next idle point after a turn once usage reaches {percent}%; with a running goal it compacts before the next round starts.',
      compactNow: 'Compact now',
      biliOwned: 'Compression is owned by bili: the entry point is the compress tool, /compact is off.',
      biliMissing: 'bili owns compression but its proxy is unreachable: compress is not registered, so there is no compaction entry right now.',
      compacting: 'Compacting…',
      compactDone: 'Compacted.',
      busyHint: 'The session is running; compact once it is idle.',
      savedThreshold: 'Threshold saved.',
      resetThresholdDone: 'Back to the default threshold.',
      presetScoped: 'Applies to the "{preset}" preset only.',
      presetUsingDefault: 'This preset has no value of its own yet: it uses the default {percent}%.',
      presetNoPreset: 'This session has no preset, so the threshold is saved on its own.',
      resetToDefault: 'Back to the default {percent}%',
      compactionLabel: 'Compactions',
      compactionValue: 'Compacted {total}×',
      compactionNone: 'No compaction yet',
      compactionHint: 'Includes manual /compact and automatic compaction',
      failed: 'Failed: '
    }

    const DOCK_CSS = `
/* 顶掉官方那个「上下文已用」圆环：官方是闭源组件、槽位里没有可插东西的位置，只好由我们
   自己画一个同款（下面的 dcc-*，多出滑条与压缩次数）并在同一行把它藏起来。
   两条规则双保险：
   1) 已知版本的哈希类名（立即生效、零闪烁）；
   2) 结构规则：dock 直接子级里的 span、带 dialog 按钮、按钮里有两个相邻圆环（官方圆环的特征），
      且不是统计药丸。不写 DOM、不认第三方控件；两条都对不上就并排两个圆环，可修可见，不会空白。
   只在**我们已经渲染出数据**（.dcc-live）时才隐藏，绝不连我们自己一起藏掉。 */
[data-composer-dock]:has(.dcc-live) .A6Bq1a_root{display:none!important}
[data-composer-dock]:has(.dcc-live) > span:not([data-composer-stat]):has(> button[aria-haspopup="dialog"] svg circle + circle){display:none!important}
.dcc-root{flex:none;display:inline-flex}
.dcc-trigger{border-radius:var(--dsw-radius-sm);color:var(--dsw-alias-label-tertiary);font-family:inherit;font-size:var(--dsh-content-font-size-secondary,13px);font-variant-numeric:tabular-nums;line-height:calc(20px + var(--dsh-content-font-delta-secondary,0px));white-space:nowrap;cursor:pointer;background:0 0;border:none;flex:none;align-items:center;gap:6px;padding:1px 8px;display:inline-flex}
.dcc-trigger[aria-expanded=true]{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-secondary)}
@media (hover:hover){.dcc-trigger:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-secondary)}}
.dcc-track{fill:none;stroke:var(--dsw-alias-border-l3);stroke-width:2px}
.dcc-fill{fill:none;stroke:var(--dsw-alias-label-tertiary);stroke-width:2px;stroke-linecap:round}
.dcc-panel{z-index:1100;box-sizing:border-box;border-radius:var(--dsw-radius-lg);background:var(--dsw-specific-menu);width:min(300px,100vw - 24px);backdrop-filter:var(--dsw-menu-backdrop-filter);--dsw-elevation-stroke-color:var(--dsw-alias-border-l1);box-shadow:var(--dsw-elevation-prominent);color:var(--dsw-alias-label-secondary);cursor:default;border:0;padding:12px;font-size:12px;line-height:20px;position:fixed;max-height:calc(100dvh - 24px);overflow-x:hidden;overflow-y:auto;--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2);outline:none}
.dcc-header{align-items:center;gap:6px;display:flex}
.dcc-figures{font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary);margin-left:auto;font-weight:500}
.dcc-percent{color:var(--dsw-alias-label-primary);font-weight:500}
.dcc-headline{color:var(--dsw-alias-label-tertiary)}
.dcc-bar{corner-shape:round;background:var(--dsw-alias-interactive-bg-hover);border-radius:999px;gap:1px;height:4px;margin:10px 0 12px;display:flex;overflow:hidden}
.dcc-segment{background:var(--meter-tint,var(--dsw-alias-label-tertiary));border-radius:1px;flex:none;min-width:2px;height:100%}
.dcc-swatch{background:var(--meter-tint);vertical-align:baseline;border-radius:2px;width:8px;height:8px;margin-right:6px;display:inline-block}
.dcc-tintSystem{--meter-tint:var(--dsw-alias-chart-system)}
.dcc-tintTools{--meter-tint:var(--dsw-alias-chart-tools)}
.dcc-tintMessages{--meter-tint:var(--dsw-alias-chart-messages)}
.dcc-rows{margin:6px 0 0}
.dcc-row{justify-content:space-between;align-items:center;gap:12px;padding:2px 0;display:flex}
.dcc-row dt{color:var(--dsw-alias-label-secondary)}
.dcc-row dd{font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary);margin:0}
.dcc-sep{border-top:1px solid var(--dsw-alias-border-l1);margin:10px -12px 10px}
.dcc-slider{box-sizing:border-box;width:100%;margin:6px 0 2px;accent-color:var(--dsw-alias-brand-primary);cursor:pointer}
.dcc-hint{margin:2px 0 10px;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}
.dcc-preset{margin-top:-6px}
.dcc-link{appearance:none;border:none;background:0 0;padding:0;margin-left:2px;font:inherit;color:var(--dsw-alias-brand-primary);cursor:pointer;text-decoration:underline}
.dcc-link:hover{opacity:.8}
.dcc-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.dcc-btn{appearance:none;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);border-radius:var(--dsw-radius-md);padding:4px 12px;font-family:inherit;font-size:12px;line-height:18px;cursor:pointer}
.dcc-btn:disabled{cursor:default;opacity:.55}
.dcc-btn-primary{border-color:transparent;background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-primary-inverted);font-weight:500}
.dcc-btn-primary:hover:not(:disabled){opacity:.88}
.dcc-note{font-size:12px;line-height:18px;overflow-wrap:anywhere}
.dcc-note-ok{color:var(--dsw-alias-state-success-primary)}
.dcc-note-error{color:var(--dsw-alias-state-error-primary)}
`

    /**
     * POST one route and normalize the answer.
     * @param route - route name under the prefix.
     * @param body - JSON body.
     * @returns the parsed payload; `{ ok: false, message }` on any failure.
     */
    async function call(route, body) {
      try {
        const response = await fetch(`${ROUTES}/${route}`, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body ?? {})
        })
        const payload = await response.json().catch(() => undefined)
        if (payload === undefined || typeof payload !== 'object' || payload === null)
          return { ok: false, message: `HTTP ${response.status}` }
        return payload
      } catch (error) {
        return { ok: false, message: error instanceof Error ? error.message : String(error) }
      }
    }

    /**
     * Compact token counts the way the shipped meter does.
     * @param value - token count
     * @returns short localized count
     */
    function shortTokens(value) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
      if (value < 1e3) return String(Math.round(value))
      if (value < 1e6) return `${Math.round(value / 1e2) / 10}K`
      return `${Math.round(value / 1e4) / 100}M`
    }

    /** Ring geometry, same as the shipped meter: 14px viewBox, 2px stroke. */
    const RING_RADIUS = 5.5
    const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS

    /** `createPortal` when the page exposes react-dom, else render in place. */
    let createPortal = null
    try {
      const reactDom = require('react-dom')
      if (typeof reactDom?.createPortal === 'function') createPortal = reactDom.createPortal
    } catch {
      createPortal = null
    }

    /**
     * The shipped context meter, re-drawn with the auto-compact threshold slider, a
     * manual `/compact` button and the session's compaction count inside the same popover.
     *
     * The shipped meter has no slot to extend, so this component replaces its spot in
     * `conversation.composer.dock` visually (the stylesheet hides the original) and
     * reads the Host projections `contextPressure`/`contextBreakdown` plus the
     * Host route that reports the session's compaction count. Without projections
     * it still shows the usage the Host route reports.
     * @param props - `sessionId`, framework `useProjection`, and the bound translator
     */
    function ContextMeterPlus(props) {
      const { sessionId, t } = props
      const useProjection =
        typeof props.useProjection === 'function' ? props.useProjection : () => undefined
      const pressure = useProjection('contextPressure')
      const breakdown = useProjection('contextBreakdown')

      const [open, setOpen] = React.useState(false)
      const [position, setPosition] = React.useState(null)
      const [remote, setRemote] = React.useState({
        threshold: 0.35,
        defaultThreshold: 0.35,
        presetName: undefined,
        presetThreshold: undefined,
        usedTokens: undefined,
        contextWindow: undefined,
        owner: 'dsh',
        compressAvailable: false,
        compactCount: 0,
        lastCompactAt: undefined,
        busy: false
      })
      const [draft, setDraft] = React.useState(null)
      const [busy, setBusy] = React.useState(false)
      const [note, setNote] = React.useState(null)
      // null = 还没问过；false = Host 那半边不在（这个包被关掉了）→ 整个组件不渲染，
      // 官方计量器自然显示出来，不留下一个点了会报错的孤儿按钮。
      const [available, setAvailable] = React.useState(null)
      const rootRef = React.useRef(null)
      const panelRef = React.useRef(null)
      const triggerRef = React.useRef(null)
      const saveTimer = React.useRef(null)

      const usedTokens = pressure?.projectedTokens ?? pressure?.pressureTokens ?? remote.usedTokens
      const contextWindow = pressure?.contextWindow ?? remote.contextWindow
      const usagePercent =
        usedTokens === undefined || contextWindow === undefined
          ? undefined
          : Math.min(100, Math.round((usedTokens / contextWindow) * 100))
      // 压缩次数走 Host 路由：那边读的是持久投影（compactPanel.compactions），重挂/重启后仍准确。
      // 不在客户端订阅这个自定义投影 key —— useProjection 只认框架注册过的投影表，
      // 非官方 key 可能直接抛错，把整个计量器一起带下水；路由轮询已经够用。
      const compactCount = remote.compactCount
      const lastCompactAt = remote.lastCompactAt
      const countText = compactCount > 0 ? t('compactionValue', { total: compactCount }) : t('compactionNone')

      const refresh = React.useCallback(async () => {
        const payload = await call('compact/state', { sessionId })
        setAvailable(payload.ok === true)
        if (payload.ok !== true) return
        setRemote({
          threshold: typeof payload.threshold === 'number' ? payload.threshold : 0.35,
          // 阈值按对话预设分开存：Host 那边会告诉面板这一格属于哪个预设、默认值是多少。
          defaultThreshold: typeof payload.defaultThreshold === 'number' ? payload.defaultThreshold : 0.35,
          presetName: typeof payload.presetName === 'string' && payload.presetName !== '' ? payload.presetName : undefined,
          presetThreshold: typeof payload.presetThreshold === 'number' ? payload.presetThreshold : undefined,
          usedTokens: typeof payload.usedTokens === 'number' ? payload.usedTokens : undefined,
          contextWindow: typeof payload.contextWindow === 'number' ? payload.contextWindow : undefined,
          // bili 生效时压缩归它：面板不再提供 /compact 入口，只报状态。
          owner: payload.owner === 'bili' ? 'bili' : 'dsh',
          compressAvailable: payload.compressAvailable === true,
          compactCount: typeof payload.compactCount === 'number' ? payload.compactCount : 0,
          lastCompactAt: typeof payload.lastCompactAt === 'number' ? payload.lastCompactAt : undefined,
          busy: payload.busy === true
        })
      }, [sessionId])

      React.useEffect(() => {
        void refresh()
      }, [refresh])

      // 新会话刚建好时 Host 那边还没有占用读数；退一步重试几次，拿不到就一直退回官方计量器。
      React.useEffect(() => {
        let tries = 0
        const timer = setInterval(() => {
          tries += 1
          void refresh()
          if (tries >= 6) clearInterval(timer)
        }, 2000)
        return () => clearInterval(timer)
      }, [refresh])

      const placePanel = React.useCallback(() => {
        const element = rootRef.current
        if (element === null || typeof window === 'undefined') return
        const rect = element.getBoundingClientRect()
        const width = Math.min(300, window.innerWidth - 24)
        const right = Math.max(12, Math.min(window.innerWidth - rect.right, window.innerWidth - width - 12))
        setPosition({ right, bottom: Math.max(12, window.innerHeight - rect.top + 8) })
      }, [])

      React.useEffect(() => {
        if (!open) return undefined
        void refresh()
        // 每次打开都从干净状态开始：上一次的「已压缩。」或错误提示不应残留。
        setNote(null)
        const timer = setInterval(() => void refresh(), 3000)
        placePanel()
        const onKeyDown = (event) => {
          if (event.key === 'Escape') setOpen(false)
        }
        const onPointerDown = (event) => {
          const root = rootRef.current
          const panel = panelRef.current
          if (root !== null && root.contains(event.target)) return
          if (panel !== null && panel.contains(event.target)) return
          setOpen(false)
        }
        document.addEventListener('keydown', onKeyDown)
        document.addEventListener('pointerdown', onPointerDown, true)
        window.addEventListener('resize', placePanel)
        window.addEventListener('scroll', placePanel, true)
        return () => {
          clearInterval(timer)
          document.removeEventListener('keydown', onKeyDown)
          document.removeEventListener('pointerdown', onPointerDown, true)
          window.removeEventListener('resize', placePanel)
          window.removeEventListener('scroll', placePanel, true)
        }
      }, [open, refresh, placePanel])

      // 弹层是 portal 出去的：打开后把焦点移进去，键盘用户才能 Tab 到滑条与按钮；
      // 关闭时如果焦点已经落回页面（面板卸载），就还给触发按钮。
      React.useEffect(() => {
        if (!open || position === null) return undefined
        panelRef.current?.focus?.()
      }, [open, position])

      React.useEffect(() => {
        if (!open) return undefined
        return () => {
          if (document.activeElement === null || document.activeElement === document.body) {
            triggerRef.current?.focus?.()
          }
        }
      }, [open])

      React.useEffect(
        () => () => {
          if (saveTimer.current !== null) clearTimeout(saveTimer.current)
        },
        []
      )

      const thresholdPercent = draft ?? Math.round(remote.threshold * 100)
      const defaultPercent = Math.round(remote.defaultThreshold * 100)
      const thresholdTokens =
        contextWindow === undefined ? undefined : Math.round((thresholdPercent / 100) * contextWindow)
      // bili 接管时官方 /compact 那条命令被它的 gate 关掉了，滑条与按钮都没有意义。
      const biliOwns = remote.owner === 'bili'
      const biliLive = biliOwns && remote.compressAvailable === true

      const breakdownTotal =
        breakdown === undefined ? 0 : breakdown.systemTokens + breakdown.toolsTokens + breakdown.messageTokens
      const segments =
        usagePercent === undefined
          ? []
          : (breakdown === undefined || breakdownTotal === 0
              ? [{ key: 'total', tint: undefined, width: usagePercent }]
              : [
                  { key: 'systemTokens', tint: 'dcc-tintSystem', width: (usagePercent * breakdown.systemTokens) / breakdownTotal },
                  { key: 'toolsTokens', tint: 'dcc-tintTools', width: (usagePercent * breakdown.toolsTokens) / breakdownTotal },
                  {
                    key: 'messageTokens',
                    tint: 'dcc-tintMessages',
                    width: (usagePercent * breakdown.messageTokens) / breakdownTotal
                  }
                ]
            ).filter((segment) => segment.width > 0)

      const onSlide = (event) => {
        const next = Number(event.target.value)
        if (!Number.isFinite(next)) return
        setDraft(next)
        setNote(null)
        if (saveTimer.current !== null) clearTimeout(saveTimer.current)
        saveTimer.current = setTimeout(async () => {
          // 带上 sessionId：Host 按这个会话所属的预设存阈值，别的预设不受影响。
          const payload = await call('compact/threshold', { threshold: next / 100, sessionId })
          if (payload.ok === true) {
            setRemote((current) => ({
              ...current,
              threshold: payload.threshold,
              presetThreshold: typeof payload.presetThreshold === 'number' ? payload.presetThreshold : payload.threshold,
              presetName: typeof payload.presetName === 'string' ? payload.presetName : current.presetName,
              defaultThreshold:
                typeof payload.defaultThreshold === 'number' ? payload.defaultThreshold : current.defaultThreshold
            }))
            setDraft(null)
            setNote({ kind: 'ok', text: t('savedThreshold') })
          } else {
            setNote({ kind: 'error', text: `${t('failed')}${String(payload.message ?? '')}` })
          }
        }, 600)
      }

      /** 删掉这个预设的单独阈值，回到默认值。 */
      const resetThreshold = async () => {
        setNote(null)
        const payload = await call('compact/threshold', { reset: true, sessionId })
        if (payload.ok === true) {
          setDraft(null)
          setRemote((current) => ({
            ...current,
            threshold: payload.threshold,
            presetThreshold: undefined,
            defaultThreshold:
              typeof payload.defaultThreshold === 'number' ? payload.defaultThreshold : current.defaultThreshold
          }))
          setNote({ kind: 'ok', text: t('resetThresholdDone') })
        } else {
          setNote({ kind: 'error', text: `${t('failed')}${String(payload.message ?? '')}` })
        }
      }

      const runNow = async () => {
        // 会话还在跑的时候官方 /compact 必然拒绝（"agent is not idle"），
        // 先把话说清楚，别让用户去撞那句英文报错。
        if (remote.busy) {
          setNote({ kind: 'error', text: t('busyHint') })
          return
        }
        setBusy(true)
        setNote(null)
        try {
          const payload = await call('compact/run', { sessionId })
          if (payload.ok === true) {
            setNote({ kind: 'ok', text: String(payload.text ?? '') || t('compactDone') })
          } else {
            // 竞态：点下去的一瞬间会话又跑起来了。
            const message = String(payload.message ?? '')
            const busyFailure = payload.kind === 'busy' || /not idle|active compaction/i.test(message)
            setNote({
              kind: 'error',
              text: busyFailure ? t('busyHint') : `${t('failed')}${message}`
            })
          }
          await refresh()
        } finally {
          setBusy(false)
        }
      }

      if (available === false) return null
      if (usedTokens === undefined) return null

      const reading = usagePercent === undefined ? '' : `${usagePercent}%`
      const tooltip = usagePercent === undefined ? t('usageLine') : t('ctxUsed') + ' ' + reading
      const title = compactCount > 0 ? `${tooltip} · ${countText}` : tooltip

      const trigger = h(
        'button',
        {
          key: 'trigger',
          ref: triggerRef,
          type: 'button',
          className: 'dcc-trigger dcc-live',
          'aria-label': title,
          'aria-haspopup': 'dialog',
          'aria-expanded': open,
          title,
          onClick: () => setOpen((value) => !value)
        },
        h(
          'svg',
          { viewBox: '0 0 14 14', width: 14, height: 14, 'aria-hidden': true },
          h('circle', { className: 'dcc-track', cx: 7, cy: 7, r: RING_RADIUS }),
          h('circle', {
            className: 'dcc-fill',
            cx: 7,
            cy: 7,
            r: RING_RADIUS,
            strokeDasharray: `${(RING_CIRCUMFERENCE * (usagePercent ?? 0)) / 100} ${RING_CIRCUMFERENCE}`,
            transform: 'rotate(-90 7 7)'
          })
        ),
        h('span', null, reading === '' ? t('usageLine') : reading)
      )

      const children = [h('style', { key: 'style' }, DOCK_CSS), h('div', { ref: rootRef, key: 'root' }, trigger)]

      if (open) {
        const rows = []
        rows.push(
          h(
            'div',
            { className: 'dcc-header', key: 'header' },
            h('span', { className: 'dcc-headline' }, t('ctxUsed')),
            reading === '' ? null : h('span', { className: 'dcc-percent' }, reading),
            h(
              'span',
              { className: 'dcc-figures' },
              contextWindow === undefined
                ? `~${shortTokens(usedTokens)}`
                : `~${shortTokens(usedTokens)} / ${shortTokens(contextWindow)}`
            )
          )
        )
        rows.push(
          h(
            'div',
            { className: 'dcc-bar', key: 'bar' },
            segments.map((segment) =>
              h('div', {
                key: segment.key,
                className: segment.tint === undefined ? 'dcc-segment' : `dcc-segment ${segment.tint}`,
                style: { width: `${segment.width}%` }
              })
            )
          )
        )
        if (breakdown !== undefined) {
          const legend = [
            { key: 'systemTokens', label: 'ctxSystem', tint: 'dcc-tintSystem' },
            { key: 'toolsTokens', label: 'ctxTools', tint: 'dcc-tintTools' },
            { key: 'messageTokens', label: 'ctxMessages', tint: 'dcc-tintMessages' }
          ]
          rows.push(
            h(
              'dl',
              { className: 'dcc-rows', key: 'rows' },
              legend.map((row) =>
                h(
                  'div',
                  { className: 'dcc-row', key: row.key },
                  h(
                    'dt',
                    null,
                    h('span', { className: `dcc-swatch ${row.tint}`, 'aria-hidden': true }),
                    t(row.label)
                  ),
                  h('dd', null, `~${shortTokens(breakdown[row.key])}`)
                )
              )
            )
          )
        }
        rows.push(h('div', { className: 'dcc-sep', key: 'sep' }))
        rows.push(
          h(
            'dl',
            { className: 'dcc-rows', key: 'compactions' },
            h(
              'div',
              { className: 'dcc-row' },
              h('dt', null, t('compactionLabel')),
              h(
                'dd',
                {
                  title:
                    lastCompactAt === undefined
                      ? t('compactionHint')
                      : `${t('compactionHint')} · ${new Date(lastCompactAt).toLocaleString()}`
                },
                countText
              )
            )
          )
        )
        if (biliOwns) {
          // bili 接管：滑条与「立即压缩」都失效，只报一行状态。
          rows.push(
            h(
              'p',
              { className: `dcc-note ${biliLive ? 'dcc-note-ok' : 'dcc-note-error'}`, key: 'bili' },
              biliLive ? t('biliOwned') : t('biliMissing')
            )
          )
        } else {
          rows.push(
            h(
              'div',
              { className: 'dcc-row', key: 'threshold' },
              h('span', null, t('thresholdLabel')),
              h('span', { className: 'dcc-percent' }, `${thresholdPercent}%`)
            )
          )
          rows.push(
            h('input', {
              key: 'slider',
              className: 'dcc-slider',
              type: 'range',
              min: 1,
              max: 99,
              step: 1,
              value: thresholdPercent,
              'aria-label': t('thresholdLabel'),
              onChange: onSlide
            })
          )
          rows.push(
            h(
              'p',
              { className: 'dcc-hint', key: 'hint' },
              thresholdTokens === undefined
                ? t('thresholdHintNoTokens', { percent: thresholdPercent })
                : t('thresholdHint', { percent: thresholdPercent, tokens: shortTokens(thresholdTokens) })
            )
          )
          // 阈值是按对话预设存的：写清这一格属于谁、别的预设用多少，以及怎么退回默认。
          rows.push(
            h(
              'p',
              { className: 'dcc-hint dcc-preset', key: 'preset' },
              remote.presetName === undefined
                ? t('presetNoPreset')
                : t('presetScoped', { preset: remote.presetName }),
              remote.presetThreshold === undefined
                ? ` ${t('presetUsingDefault', { percent: defaultPercent })}`
                : null,
              remote.presetThreshold === undefined
                ? null
                : h(
                    'button',
                    { type: 'button', className: 'dcc-link', onClick: resetThreshold },
                    t('resetToDefault', { percent: defaultPercent })
                  )
            )
          )
        }
        // 会话正在跑：官方 /compact 一定拒绝，直接把原因写在按钮上方并把按钮变灰。
        if (remote.busy) {
          rows.push(
            h('p', { className: 'dcc-hint', key: 'busy' }, t('busyHint'))
          )
        }
        rows.push(
          h(
            'div',
            { className: 'dcc-actions', key: 'actions' },
            h(
              'button',
              {
                type: 'button',
                className: 'dcc-btn dcc-btn-primary',
                disabled: busy || biliOwns || remote.busy,
                onClick: runNow
              },
              busy ? t('compacting') : t('compactNow')
            ),
            note === null ? null : h('span', { className: `dcc-note dcc-note-${note.kind}` }, note.text)
          )
        )

        const panel = h(
          'div',
          {
            ref: panelRef,
            className: 'dcc-panel',
            role: 'dialog',
            tabIndex: -1,
            'aria-label': t('ctxUsed'),
            style: position ?? { visibility: 'hidden', left: 0, top: 0 }
          },
          rows
        )
        children.push(
          createPortal !== null && typeof document !== 'undefined'
            ? createPortal(panel, document.body)
            : h('div', { key: 'panel' }, panel)
        )
      }

      return h('div', { className: 'dcc-root' }, children)
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const t = ctx.locale.bind(NS)
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'compact-panel: copy dictionaries')
        // 上下文占用：官方那个计量器没有槽位可扩展，这里顶替它的位置渲染同款，
        // 弹窗里多出阈值滑条、压缩次数与「立即压缩」。投影与翻译器由槽位框架注入。
        ctx.slots.inject('conversation.composer.dock', () =>
          ctx.slots.register(
            {
              name: 'conversation.composer.dock',
              id: 'compact-panel-context',
              order: 0,
              locale: NS,
              inject: (sessionId) => ({ sessionId })
            },
            (props) => h(ContextMeterPlus, { ...props, sessionId: props?.sessionId, t })
          )
        )
      }
    }
  }
})
