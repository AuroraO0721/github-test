# 《夜班 · 67超市》核心游戏体验重构 — 进度综合与执行工作清单（v3）

> **当前源码基线**：`main` 分支 `cfe7493`（已合入 `CODE_AUDIT.md`、`WP-00`、`WP-01`、`WP-03` 底座及 `FIX-01 ~ FIX-09` 收口修复，**严禁回退**已有修复）。
> **重构定位**：第一人称合作生存恐怖 ＋ 中国社区超市夜班模拟 ＋ MJ 宇宙荒诞喜剧。
> **核心节奏原则**：**恐怖负责积累压力，荒诞喜剧负责释放压力，夜班工作负责串联全程。**
> **适用对象**：人类开发者与 AI Agent（ChatGPT / Codex / Antigravity 等）的统一进度总表与逐包工程指令文档，按里程碑顺序分批执行与合入。

---

## 0. 项目实时进度总览（截至 `main @ cfe7493`）

### 整体进展：已完成约 20%（Batch 1A 运行底座全面落地并通过实玩/联机/EXE 验收）

| 工作包 | 批次 | 状态 | 当前落地情况与下一步说明 |
| --- | --- | --- | --- |
| **WP-00** | Batch 1A | ✅ **已完成** | `tools/serve.js` 子目录白名单、`tools/exe/cmd/pack/main.go` 递归打包、`js/core/event-bus.js` 全部落地并验证。 |
| **WP-01** | Batch 1A | ✅ **已完成** | `js/core/time-system.js` 7 域时钟（20/18/15 分钟三档，收发序号解耦）、移除 42s 强追 / 16s 强 Boss / 双倍发辣条、15 秒逾期宽限、办公室汇报 & 收银台对质（含联机客机协同）全部验收。 |
| **WP-02** | **Batch 1B（下一站）** | ⬜ **待开发** | **1,344 m² 统一超市地图与 17 区域**（实体 67 餐厅、配电室、监控室、大型仓库、卸货区、停车场 + `InstancedMesh`）。 |
| **WP-03** | Batch 1A / 1B | 🟡 **底座已完成，待新图收尾** | 已落地 `js/world/navigation.js`（2m 空间碰撞、O(1) 区域 Map、A* 寻路）、`js/world/lighting.js`（12 盏硬件 PointLight + 停电借槽 + 按 `dt` 淡入 + 按相机缓存）、`js/world/zone-batch.js`（分区裁剪）与 `weapons.js` 天花板查询。**待随 WP-02 迁移 140–180 新路点、统一门/隐藏点表，并清零剩余旧坐标硬编码**。 |
| **WP-04** | Batch 2 | ⬜ **待开发** | Day 1 11 步沉浸式入职教学、威胁硬拦截、按行为消失提示、员工手册与多人教学同步。 |
| **WP-05** | Batch 2 | ⬜ **待开发** | 动态恐怖导演（6 态张力 + 11 种环境异常）、复活旧恐怖机制、6 回路分区电力与舒适度设置。 |
| **WP-06** | Batch 3 | ⬜ **待开发** | 七天完整剧情编排、`localStorage` 跨章节持久化存档、章节选择与自由夜班。 |
| **WP-07** | Batch 3 | ⬜ **待开发** | 统一 10 态敌人 AI（整合王警卫、取消讲解师全知透视）、6 组 NPC 自主互动与火箭浣熊大图平衡。 |
| **WP-08** | Batch 3 | ⬜ **待开发** | 12 种夜班工作、距离自适应时限、3 并发任务槽、统一辣条经济与休息室补给机。 |
| **WP-09** | Batch 3 | ⬜ **待开发** | 6 应用员工手机（含 17 区实时平面图）、12 路 3 组分区监控（含雪花故障与 `R` 标点）与精简 HUD。 |
| **WP-10** | Batch 4 | ⬜ **待开发** | 配音时长自动对齐、静默留白动态 BGM 与跨门声学衰减、NPC 动画、第一人称手部动画与写实超市美术。 |
| **WP-11** | Batch 4 | ⬜ **待开发** | 全量房主权威世界状态同步（电力/门/任务/火箭/恐怖事件/投掷物/递物资）与 30s 断线重连。 |
| **WP-12** | Batch 4 | ⬜ **待开发** | 无尽模式重构（100s 波次、40s 黑市 + 全队就绪跳过、5 种轮换目标、加班对赌与榜单）。 |
| **WP-13** | Batch 4 | 🟡 **已建回归框架** | 已建立 `tools/verify_v2.mjs` 自动化单测 + Chromium 键盘实玩 + 双端 WebSocket 回归，且当前出生点 Draw Calls 达标（**171–173 `< 180`**）、硬件灯恒 **12 盏**。待收口 `game.js` 瘦身（`< 1,000` 行）与全量 7 天/联机自然通关验收。 |

### 当前稳定基线指标（`cfe7493` 实测）
- **自动化校验**：`node tools/verify_v2.mjs`（含 `NS_VERIFY_WORK=1`、`NS_VERIFY_IDLE=1` 及双端 WebSocket 测试）全部退出码 `0`。
- **渲染与导航**：出生点 Draw Calls `171–173`（`< 180`）、实时 `THREE.PointLight === 12`（停电/猎杀 6 盏应急灯全亮）、`NS.nav.zoneCount() === 17`、`graphBad() === []`。
- **桌面端打包**：`tools/build_exe.ps1` + `夜班.exe --smoke-test` 通过、`go test ./...` 与 `go vet -unsafeptr=false ./...` 通过（默认 `go vet` 仅余原有 9 条 Windows/WebView2 `unsafe.Pointer` 诊断）。

---

## 0.5 全局工程红线与防踩坑约束（每个 WP 必须遵守）

> [!CAUTION]
> 以下 5 条红线贯穿全程，违反任意一条都会导致运行崩溃、打包失效、性能爆炸或联机断裂：

1. **严禁破坏 `js/<subdir>/*.js` 静态白名单与 EXE 递归打包（WP-00 已落地）**：
   - `tools/serve.js` 已放行 `/^\/js\/(?:[a-z0-9-]+\/)*[a-z0-9-]+\.js$/` 并保留路径穿越拦截；`tools/exe/cmd/pack/main.go` 已用 `filepath.WalkDir` 递归打包 `js/`。
   - 新增任何模块时必须在 `index.html` 中按依赖顺序同步 `<script>` 标签（项目坚持无构建器纯浏览器脚本加载，**不要引入 Webpack/Vite**）。
2. **严禁堆叠超过 12 盏硬件 `THREE.PointLight`（WP-03 底座已落地）**：
   - 必须通过 `W.lighting.source(...)` 接入 `js/world/lighting.js` 动态灯光池（9 常规 + 2 应急保底 + 1 枪口焰，停电自动借槽）+ 自发光灯管面板，绝不可直接向场景 `scene.add(new THREE.PointLight(...))`。
3. **严禁回退为全局单批次合并或全局 `castShadow = true`**：
   - 保持按区域分块 `ZoneBatch` + 仅主结构投射阴影；`WP-02` 扩图必须叠加 **货架/商品 `THREE.InstancedMesh`**，确保主视角 Draw Calls 持续保持 `< 180`。
4. **严禁回退 `8d607a9` 与 `cfe7493` 已修复的安全、联机与收口项**：
   - 保留 `modeOwned` 生命周期标记、动态对象 `dispose()`、昵称/皮肤/黑市 `textContent` 防 XSS、WS 服务端权威校验与 64KB 消息上限、以及 `FIX-01 ~ FIX-09` 全部修复（工作统计不重复、清洁超时清污渍、时钟收发序号分离等）。
   - 任何新增 WebSocket 消息类型，必须**同时写入** `tools/serve.js:32-34` 和 `tools/exe/server.go` 的角色白名单。
5. **禁止用调试命令替代验收**：
   - 保留 `?mode=story&stage=...` 和 `NS.debug.*` 供开发定位，但所有验收测试必须包含**零调试作弊的自然通关路径**，并在 `tools/verify_v2.mjs` 与 `docs/VERIFY.md` 中沉淀真实回归记录。

---

## 1. 工作包依赖图与分批执行顺序

```mermaid
flowchart TD
    WP00["WP-00: 目录路由/打包器/事件总线前置"] --> WP01["WP-01 (P0): 统一时间与剧情状态机"]
    WP00 --> WP02["WP-02 (P0): 1344㎡ 统一超市地图与17区域"]
    WP02 --> WP03["WP-03 (P0): 空间碰撞/A*寻路/灯光池/系统适配"]
    WP01 --> WP04["WP-04 (P0): 沉浸式 Day1 入职教学"]
    WP03 --> WP04
    WP01 --> WP05["WP-05 (P0): 动态恐怖导演与分区电力"]
    WP03 --> WP05
    WP04 --> WP06["WP-06 (P1): 七天剧情与跨章节存档"]
    WP05 --> WP06
    WP03 --> WP07["WP-07 (P1): 统一敌人AI与NPC生态/火箭浣熊"]
    WP05 --> WP07
    WP01 --> WP08["WP-08 (P1): 12种夜班工作与辣条经济闭环"]
    WP03 --> WP08
    WP03 --> WP09["WP-09 (P1): 员工手机App/12路监控/精简HUD"]
    WP08 --> WP09
    WP02 --> WP10["WP-10 (P1): 配音管线/动画/社区超市美术"]
    WP05 --> WP10
    WP06 --> WP11["WP-11 (P1): 完整联机同步/重连/多人合作机制"]
    WP07 --> WP11
    WP08 --> WP11
    WP09 --> WP11
    WP06 --> WP12["WP-12 (P1): 无尽模式节奏与目标重构"]
    WP11 --> WP12
    WP10 --> WP13["WP-13 (P1): game.js 拆解/性能收口/自然通关验收"]
    WP12 --> WP13
```

### 推荐分批合入策略（避免单轮过大或改崩 `js/game.js`）
- ✅ **Batch 1A（已完成 · `cfe7493`）**：`WP-00` + `WP-01` + `WP-03` 核心底座（空间碰撞/A* 寻路/12 灯池/分区网格）+ `FIX-01 ~ FIX-09` 收口
- 👉 **Batch 1B（下一批 · P0 大地图）**：`WP-02`（1,344 m² 17 区统一超市）+ `WP-03` 新图收尾（140–180 路点、统一门/隐藏点表、清零旧坐标硬编码）
- ⬜ **Batch 2（P0 体验闭环）**：`WP-04` → `WP-05`（新人 Day 1 体验 + 恐怖节奏导演 + 分区电力）
- ⬜ **Batch 3（P1 核心玩法）**：`WP-06` → `WP-07` → `WP-08` → `WP-09`（7 天主线 + AI/NPC 生态 + 12 项工作 + 手机/12 路监控）
- ⬜ **Batch 4（P1 联机/无尽/美术/收口）**：`WP-10` → `WP-11` → `WP-12` → `WP-13`

---

## 2. 详细工作包执行清单（WP-00 至 WP-13）

---

### WP-00 [前置基础]：模块目录解禁、EXE 打包适配与公共契约 — ✅ 已完成（`cfe7493`）

- **目标**：为后续所有模块化重构铺平运行与打包路径，零破坏地支持 `js/<layer>/*.js`。
- **涉及文件**：
  - 修改：[tools/serve.js](file:///f:/Projects/github-test/tools/serve.js#L166-L173)
  - 修改：[tools/exe/cmd/pack/main.go](file:///f:/Projects/github-test/tools/exe/cmd/pack/main.go#L105-L118)
  - 新增：[js/core/event-bus.js](file:///f:/Projects/github-test/js/core/event-bus.js)
  - 修改：[index.html](file:///f:/Projects/github-test/index.html#L575-L601)
- **具体改动清单**：
  - [x] **`tools/serve.js:168`**：将 `/^\/js\/[a-z0-9-]+\.js$/` 升级为允许子目录的白名单正则 `/^\/js\/(?:[a-z0-9-]+\/)*[a-z0-9-]+\.js$/`，并复用路径穿越拦截。
  - [x] **`tools/exe/cmd/pack/main.go:105-117`**：将 `os.ReadDir(filepath.Join(rootDir, "js"))` 替换为 `filepath.WalkDir(filepath.Join(rootDir, "js"), ...)`，递归打包所有 `.js` 文件并用 `filepath.ToSlash` 写入 `js/<subpath>.js` 到 `assets.zip`。
  - [x] **新增 `js/core/event-bus.js`**：在 `window.NS.bus` 上提供统一事件总线 `{ on(ev, fn), off(ev, fn), once(ev, fn), observe(fn), emit(ev, payload), clear() }`，已桥接 `js/game.js` 中的 `emit()`。
- **验收结果（已通过）**：
  - 5 个子目录 JS 均返回 `200`，`/js/../package.json` 与 `/js/%2e%2e/package.json` 返回 `404`；`gofmt` 无报错、`assets.zip` 与 `夜班.exe --smoke-test` 通过。

---

### WP-01 [P0]：统一时间系统、任务时序与条件驱动剧情推进 — ✅ 已完成（`cfe7493`）

- **目标**：彻底消除“1.5 秒=1 分钟、42 秒强追、做完一单立刻暴走、16 秒强进 Boss”的急促节奏，建立 7 域隔离时钟与条件驱动推进器。
- **已落地文件**：
  - 新增：[js/core/time-system.js](file:///f:/Projects/github-test/js/core/time-system.js)（导出 `NS.time`，含独立收发序号 `sendSeq`/`recvSeq` 与兼容校验）
  - 修改：[js/game.js](file:///f:/Projects/github-test/js/game.js)、[js/modes.js](file:///f:/Projects/github-test/js/modes.js)、[js/market.js](file:///f:/Projects/github-test/js/market.js)、[js/net.js](file:///f:/Projects/github-test/js/net.js)
- **接口契约（`NS.time`）**：
  ```javascript
  NS.time = {
    // 7 个明确分离的时间域
    config: {
      easy:   { secPerGameMin: 10 / 3 }, // 00:00-06:00 ≈ 20 分钟
      normal: { secPerGameMin: 3.00 },   // 00:00-06:00 = 18 分钟（20x）
      hard:   { secPerGameMin: 2.50 }    // 00:00-06:00 = 15 分钟
    },
    state: {
      day: 1,                  // 当前天数 1..7
      shiftMin: 0,             // 游戏内时钟 0..360 (00:00..06:00)
      shiftPaused: false,      // 教学/演出期间可独立冻结班次时钟
      realSec: 0,              // 对局内有效运行秒（暂停时冻结，替代 G.t）
      uiSec: 0,                // 单调实时秒（替代 vClock，语音/菜单用）
      timeScale: 1.0,          // 慢动作等（替代 SPEED）
      taskFreeze: false,       // 教学/Boss 结算时冻结普通打工计时
      serverSeq: 0             // 联机同步序号（内部已拆分 sendSeq/recvSeq）
    },
    tick(rawDt, flags),        // 返回 { realDt, shiftDeltaMin, taskDt, npcDt, storyDt, combatDt }
    scheduleGame(delaySec, fn, tag), // 随游戏暂停的定时器
    scheduleShift(targetMin, fn, tag), // 绑定游戏内分钟的触发器
    cancelByTag(tag),
    formatClock(min),
    save(), restore(data),
    netSnapshot(), applyNetSnapshot(snap)
  };
  ```
- **具体改动清单**：
  - [x] 实现 `js/core/time-system.js`，在 `js/game.js` 中让 `G.min` / `G.t` / 语音时钟代理自 `NS.time.state`，新旧检查点均兼容。
  - [x] 删除 `actT > 42` 自动追逐、`actT > 16` 自动开 Boss 及完成一单直接 `setAct(2)` + 额外发 2 辣条。
  - [x] 在 `js/modes.js` 建立 `evaluateStoryTransitions(ctx)` 条件评估器，改为办公室汇报进 Act 2、拿枪回收银区对质进 Act 4（并支持联机客机发起 + 房主权威校验）。
  - [x] 改造 `js/market.js` `PLAN` 为基于 `shiftMin` + `day` + `tutorialDone` 调度。
  - [x] 改造任务超时为三段容错（65% 提醒 → 15s 宽限期 → 扣 1 辣条与 `+12` 老板怒气，并清理超时污渍），绝不直接判死。
  - [x] 修复双倍奖励与 `failStats()` 重复统计，统一由 `NS.market.earn(amount, reason, txId)` 幂等发放。
- **验收结果（已通过）**：
  - 三档时钟速率精确达标；待机 120s 保持第一幕；键盘自然完成两单并汇报进第二幕、收银区对质进第四幕、双端联机校验均由 `tools/verify_v2.mjs` 实测通过。

---

### WP-02 [P0]：1,344 m² 统一中国社区超市地图与 17 区域重构

- **目标**：废除“192 m² 便利店 + 两个墙洞外挂新翼”的拼接结构，重建一座 **48m × 28m = 1,344 m²** 的统一室内中型中国社区超市 + 室外停车场/逃亡公路，覆盖欧若拉清单全部 **17 个区域**。
- **现状问题定位（`8d607a9`）**：
  - [js/world.js](file:///f:/Projects/github-test/js/world.js#L259-L264) 卖场仅 `[-8..8] × [-6..6]`（192 m²）；[js/market-data.js](file:///f:/Projects/github-test/js/market-data.js#L58-L80) 通过 `arch_east` / `door_wh` 拼接 8 个小房间；67 餐厅甚至没有物理房间（[js/market.js](file:///f:/Projects/github-test/js/market.js#L224-L320) 只是在收银台前刷碗）。
- **新增 / 修改文件**：
  - 新增：`js/world/supermarket-layout.js`（导出 `NS.worldLayout` — 全游戏唯一地图数据源：17 区域矩形、墙体、门、货架、POI、隐藏点、摄像头、配电区、路点图、解锁规则）
  - 新增：`js/world/supermarket-builder.js`（导出 `NS.buildSupermarket(scene, renderer)`，采用分区域 `ZoneBatch` + `THREE.InstancedMesh`）
  - 修改：[js/world.js](file:///f:/Projects/github-test/js/world.js)（改为调用 `NS.buildSupermarket`，保留兼容出口 `W.*` 契约）
  - 精简/迁移：[js/market-data.js](file:///f:/Projects/github-test/js/market-data.js) 与 [js/market-world.js](file:///f:/Projects/github-test/js/market-world.js)（数据统一从 `NS.worldLayout` 派生，删除旧 `M.cuts` 与硬编码补墙片 `market-world.js:90-104`）

#### 完整 17 区域坐标蓝图（室内 `X ∈ [-24, +24]` × `Z ∈ [-22, +6]` = 1,344 m²）

| # | 区域 ID (`zoneId`) | 中文名称 | 矩形 `[x0, z0, x1, z1]` | 面积 | 层高 | 配电回路 | 至少 2 个连通口（杜绝死胡同） |
|---|---|---|---|---:|---:|---|---|
| 1 | `entrance` | 超市正门 | `[-6, 1, 6, 6]` | 60 m² | 3.6m | `front_sales` | 南：双开自动门→停车场；西→收银区；北→食品/零食主通道；东→67餐厅入口 |
| 2 | `checkout` | 收银区（4通道+服务台） | `[-18, 1, -6, 6]` | 60 m² | 3.6m | `front_sales` | 东→正门；北→食品区；西→日用品区（4 条收银通道可绕行） |
| 3 | `daily` | 日用品区 | `[-24, -11, -18, 6]` | 102 m² | 3.6m | `front_sales` | 南东→收银区；东→食品区（3条横道）；北→员工通道西端门 |
| 4 | `food` | 食品粮油区 | `[-18, -11, -4, 1]` | 168 m² | 3.6m | `front_sales` | 南→收银区；西→日用品区；东→零食饮料区；北→员工通道西中门 |
| 5 | `snacks_drinks` | 零食饮料区 | `[-4, -11, 8, 1]` | 144 m² | 3.6m | `front_sales` | 南→正门主通道；西→食品区；东→生鲜/冷冻区；北→员工通道东中门 |
| 6 | `restaurant_67` | 67餐厅（实体拌面馆） | `[6, -1, 24, 6]` | 126 m² | 3.6m | `restaurant_67` | 西→正门/零食区；北西→生鲜区拱门；北东→员工后厨门（带巨型拌面锅与卡座） |
| 7 | `fresh` | 生鲜区 | `[8, -6, 24, -1]` | 80 m² | 3.6m | `fresh_frozen` | 西→零食饮料区；南→67餐厅；北→冷冻区宽通道（果蔬岛+电子秤+防滑湿砖） |
| 8 | `frozen` | 冷冻区（含冷库） | `[8, -11, 24, -6]` | 80 m² | 3.6m | `fresh_frozen` | 南→生鲜区；西→零食饮料区；北→员工通道东段门（岛柜+玻璃门冷柜+步入式冷库） |
| 9 | `staff_corridor` | 员工通道（横向主脊） | `[-24, -13.5, 24, -11]` | 120 m² | 3.2m | `back_offices` | 南接卖场 4 扇门（日用/食品/零食/冷冻）；北接全部 7 个后区房间 |
| 10 | `warehouse` | 大型仓库（含武器围笼） | `[-24, -22, -8, -13.5]` | 136 m² | 5.0m | `warehouse` | 南西 PVC 门帘→员工通道；南东防火门→员工通道；东侧小门→休息室；东北角武器围笼 `[-12,-21.8,-8.2,-18.5]` |
| 11 | `lounge` | 员工休息室 | `[-8, -22, -2, -13.5]` | 51 m² | 3.2m | `back_offices` | 南→员工通道；西侧门→仓库（储物柜/打卡机/工服/存档点） |
| 12 | `office` | 老板办公室 | `[-2, -22, 4, -13.5]` | 51 m² | 3.2m | `back_offices` | 南→员工通道（玻璃窗可见走廊）；东侧连通门→监控室缓冲门（可选锁） |
| 13 | `cctv_room` | 监控室 | `[4, -22, 8.5, -13.5]` | 38 m² | 3.2m | `cctv_grid` | 南电子门→员工通道（可反锁，故障可修）；西门→办公室 |
| 14 | `power_room` | 配电室 | `[8.5, -22, 11.5, -13.5]` | 25.5 m² | 3.2m | `back_offices` | 南防火门→员工通道；东检修门→卸货区缓冲（6 路物理闸刀+状态灯） |
| 15 | `restroom` | 卫生间 | `[11.5, -22, 14.5, -13.5]` | 25.5 m² | 3.0m | `back_offices` | 南门→员工通道（2 个可躲藏隔间 + 洗手台 + 延迟镜面） |
| 16 | `unloading` | 卸货区 | `[14.5, -22, 24, -13.5]` | 80.7 m² | 4.5m | `warehouse` | 南双开门→员工通道；北电动卷帘门→夜间货车月台；西检修门→配电室 |
| 17 | `parking` | 室外停车场与逃亡公路 | `[-48, 6, 48, 68]` | 室外 | 天空 | `outdoor` | 人行道 `Z∈[6,9.5]`；电瓶车 `(-3.5,0.06,8.0)`；车位+停放车辆 `Z∈[9.5,24]`；公路+逃亡拱门 `Z=48`（骑行距离 `40m`） |

- **具体改动清单**：
  - [ ] **通道宽度规范**：主干道（正门中轴、前后横向主道）宽 `3.2–4.0m`；货架次级通道宽 `1.9–2.2m`；员工通道宽 `2.5m`；门洞净宽 ≥ `1.2m`（双开门 `2.2m`），彻底保证玩家（半径 `0.32m`）和轮椅讲解师（半径 `0.55m`）无卡顿。
  - [ ] **自然盲区与货架布置**：
    - `food` 布置 4 组双面重型货架（高 `2.0m`，带端头堆头），`snacks_drinks` 布置 4 组双面货架 + 饮料展示柜 + 购物车停放区，`daily` 布置错位日化货架（L 型潜行折返），`warehouse` 布置 4 排高货架（高 `4.4m`）+ 托盘堆垛。
    - 严禁留大片空地：每 20–30 m² 必须有真实功能道具（促销堆头、购物车、称重台、纸箱、冷柜、收银带、餐桌椅）。
  - [ ] **实例化渲染与分块批处理**：
    - 货架商品、标准货架立柱/层板、购物车、天花板灯盘、收银台隔板使用 `THREE.InstancedMesh`（在 `supermarket-builder.js` 实现统一 `InstancePool`）。
    - 墙体、地面、吊顶按 `zoneId` 创建独立 `NS.Batch`，导出 `W.zoneMeshes[zoneId]` 以便按区剔除。
    - 仅大墙、立柱、重型货架、冷柜开启 `castShadow = true`；地面、吊顶、小商品、标牌一律 `castShadow = false`。
  - [ ] **店内导向标识**：为每个区域生成高清晰度中文吊牌（`A1 食品粮油`、`A2 零食饮料`、`A3 日用百货`、`B1 生鲜果蔬`、`B2 冷冻冷藏`、`C1 67餐厅`、`员工通道` 等）、货架编号牌（`A1-01`~`A3-06`）及地面导引箭头。
  - [ ] **剧情分阶段解锁门**：在 `NS.worldLayout.zoneUnlockDay` 定义默认开放天数（如 Day 1 开放卖场/收银/生鲜/冷冻/休息室/办公室/员工通道；Day 2 解锁 67 餐厅与卸货区；Day 3 解锁配电室与监控室深区；Day 5 解锁大型仓库盘点区；Day 6/7 解锁武器围笼；无尽模式全开）。锁闭门显示清晰中文告示（如“明日早班盘点后开放”），绝不出现透明空气墙。
- **验收标准**：
  - 全 17 个区域均可通过步行正常进入、绕行且有 ≥2 条出入口（卫生间单门但含 2 个隔间藏身点）。
  - 主视角 Draw Calls < 180；加载 `supermarket-builder.js` 无报错、无 z-fighting 破面、无墙体漏光缝隙。

---

### WP-03 [P0]：空间碰撞、A* 寻路、灯光池与全系统坐标解耦适配 — 🟡 底座已完成（待 WP-02 新图收尾）

- **当前完成度（`cfe7493`）**：
  - ✅ 已建成 `js/world/navigation.js`（2m 空间碰撞网格、`Map` O(1) `isInZone`、带 `opts.radius`/`opts.avoidLockedDoors` 的 A* 寻路、`colliderAt` 子弹碰撞）、`js/world/lighting.js`（12 盏硬件 `PointLight` 池 + 停电借槽 + `dt` 淡入 + 按相机缓存）、`js/world/zone-batch.js`（分区域网格裁剪）与 `W.getCeilingAt(x, z)`。
  - ⬜ 待随 `WP-02` 完成：全图 `140–180` 新路点迁移、统一 `W.doors` / `W.hideSpots`（≥12 处）注册表、清零 `market.js`/`game.js`/`modes.js`/`rocket-data.js`/`npc-data.js` 剩余旧坐标硬编码、电瓶车 40m 逃亡与实体 `restaurant_67` Boss 领域适配。
- **剩余硬编码黑名单（随 WP-02 全部清零）**：
  - [js/market.js](file:///f:/Projects/github-test/js/market.js#L309)：`inSalesFloor(P)` 硬编码 `[-7.7..7.7, -6.1..6.1]`。
  - [js/game.js](file:///f:/Projects/github-test/js/game.js#L894-L904)：硬编码储物柜与收银台下隐藏框 `P.x ∈ [-5.2,-3.5]`。
  - [js/game.js](file:///f:/Projects/github-test/js/game.js#L2167)：前门自动感应 `|x| < 1.4 && z ∈ (4.5, 8.0)`；`npc-core.js:676` 同上。
  - [js/modes.js](file:///f:/Projects/github-test/js/modes.js)：Boss/敌人生成坐标、32m 逃亡终点硬编码。
  - [js/rocket-data.js](file:///f:/Projects/github-test/js/rocket-data.js#L84-L136)：`MAP.zones / dance / safe / tattle / mischief / snacks` 全部硬编码旧坐标。
  - [js/npc-data.js](file:///f:/Projects/github-test/js/npc-data.js#L185-L751)：所有 NPC 出生点与旧路点名列表。
- **具体改动清单**：
  - [x] **2D 均匀空间网格碰撞（`js/world/navigation.js`）**：单元格 `2.0m × 2.0m`，已接入 `collides`、`clearWalk`、`colliderAt`（子弹命中）与动态门/士兵碰撞体。
  - [x] **动态灯光池（`js/world/lighting.js`）**：硬件 `PointLight` 恒为 12 盏（9 常规 + 2 应急保底 + 1 枪口焰，停电自动借槽），支持按相机缓存与按 `dt` 平滑淡入。
  - [x] **子弹天花板与碰撞查询（`js/weapons.js`）**：已接入 `W.getCeilingAt(x, z)` 与 `projectileCollider`。
  - [ ] **扩展语义区域 API（随 WP-02）**：在 `NS.nav` 补齐 `getZoneAt(x, z)`、`getPoi(poiId)`、`getHideSpotsNear(x, z, r)`、`getZoneCenter(zoneId)`、`getRandomZoneNode(zoneId)`。
  - [ ] **新图 A* 路点图（随 WP-02）**：全图建立约 `140–180` 个带 `zoneId` 标签的导航路点，覆盖全部 17 个新区域与门洞两侧；强化 `NS.debug.graphBad()` 用 `r=0.55` 验证连通性并校验 17 区从 `entrance` 互达。
  - [ ] **统一门注册表（`W.doors`，随 WP-02）**：所有门统一结构 `{ id, kind: 'slide'|'swing'|'shutter'|'curtain'|'cage', open, locked, autoCloseAt, zoneA, zoneB, pos, col, soundAtten, anim(dt) }`；支持玩家按 `E` 关身后门拖延追兵（敌人开门 `1.2s` 硬直）。
  - [ ] **统一隐藏点注册表（`W.hideSpots`，随 WP-02）**：全图布置至少 **12 处** 数据驱动隐藏点，支持 `F` 进出。
  - [ ] **逃亡路线与 Boss 领域适配（随 WP-02）**：更新电瓶车起点 `(-3.5, 0.06, 8.0)` 与逃亡距离 `40m`（拱门 `Z=48`）；Boss P2 67 餐厅领域范围改为 `isInZone(P.x, P.z, 'restaurant_67')`（并给予玩家 12s 跑入餐厅的明确路标指引）。
- **验收标准**：
  - `NS.debug.graphBad()` 返回空数组 `[]`；从 `entrance` 到其余 16 个区域任意路点 A* 均可找到合法路径。
  - 全局 `rg` 搜索旧硬编码坐标（如 `-8.2`、`-14.2`、`7.7`）在业务逻辑中清零。
  - `scene.traverse` 统计实时 `THREE.PointLight` 数量恒 ≤ `12`。

---

### WP-04 [P0]：沉浸式 Day 1 新员工入职教学系统

- **目标**：彻底解决“开场 3 句话 + 20 秒按键消失 + 42 秒被追杀”的新人劝退问题，把 Day 1 打造成自然有趣、MJ 宇宙味十足的沉浸式入职流程。
- **现状问题定位（`8d607a9`）**：
  - [js/opening.js](file:///f:/Projects/github-test/js/opening.js#L21-L29)：仅有 3 段小丑台词。
  - [js/game.js](file:///f:/Projects/github-test/js/game.js#L330-L334)、[L3618](file:///f:/Projects/github-test/js/game.js#L3618)：开局 20 秒强制将 `#keys` 透明度降到 `0.14`。
- **新增 / 修改文件**：
  - 新增：`js/gameplay/tutorial.js`（导出 `NS.tutorial`）
  - 修改：[js/opening.js](file:///f:/Projects/github-test/js/opening.js)（衔接步入超市而非直接结束）
  - 修改：[js/game.js](file:///f:/Projects/github-test/js/game.js#L330-L334)、[L3618](file:///f:/Projects/github-test/js/game.js#L3618)
  - 修改：[js/voice-data.js](file:///f:/Projects/github-test/js/voice-data.js)（补充小丑入职教学台词组 `clown_tut_1..11`）
  - 修改：[index.html](file:///f:/Projects/github-test/index.html)（新增上下文教学提示条 `#tut-banner`、跳过教学选项、员工手册入口）
- **11 步入职教学状态机（严格对应欧若拉 2.2 节）**：

| 步骤 `stepId` | 所在区域 | 玩家需完成的动作 | 触发推进条件 | 小丑 / 系统引导表现 |
|---|---|---|---|---|
| `1_arrive` | `entrance` | 抵达正门，与小丑老板对话（`E`） | 对话完成 | 小丑在正门口迎接，MJ 风格开场吐槽 |
| `2_follow_boss` | `entrance` → `lounge` | 跟随小丑老板穿过卖场进入员工休息室 | 玩家进入 `lounge` | 小丑沿途带路并调侃“别偷吃货架辣条” |
| `3_uniform_clockin` | `lounge` | 在储物柜领工服（`E`）并在打卡机打卡（`E`） | 两个交互均完成 | 切换第一人称工服袖子，发放员工手机 |
| `4_basic_controls` | `lounge` / `staff_corridor` | 依次完成：移动、奔跑 `Shift`、下蹲 `C/Ctrl`、手电 `T` | 4 项动作各达成 1 次 | 每完成一项对应提示打勾淡出，**不再一次性全屏堆按键** |
| `5_phone_map` | 任意 | 按 `Q` 打开员工手机，查看任务页、超市平面图与员工手册 | 浏览过任务与地图页 | 微教学浮窗介绍手机功能，告知随时可按 `H` 查员工手册 |
| `6_store_tour` | `checkout`/`food`/`fresh`/`frozen`/`warehouse`/`cctv_room` | 打卡熟悉 5 个核心岗位标识点（可自由顺序） | 访问 5/5 区域或按跳过参观 | 每到达一区弹出一句简短岗位介绍 + 手机地图点亮该区 |
| `7_first_work` | `warehouse`→`food` + `checkout` | 完成 1 次搬货理货 + 1 次收银结账（带教学高亮） | 两项任务均完成 | 接近货物/货架/收银台显示明确操作及结果预览 |
| `8_first_wage` | `checkout` / `office` | 领取第一笔棍母辣条工资（+3 包） | 工资入账确认 | 提示辣条用途：情报、交易、保命 |
| `9_meet_rocket` | `snacks_drinks` | 找到火箭浣熊，对话并喂 1 包辣条，学习查情报与求助（`G`） | 完成喂食+询问情报 | 火箭浣熊跳一段舞并吐出首条情报演示 |
| `10_anomaly_drill` | `food` / `lounge` | 经历首次安全轻度异常（灯光闪烁+走廊脚步声），练习躲藏（`F`）+ 屏息（按住`空格`）直到脚步离去 | 成功躲藏并屏息 3s 后安全出来 | 演示恐怖氛围但不判死（失败仅提示重试躲藏） |
| `11_day1_settle` | `lounge` / `office` | 完成余下收尾或直接回打卡机结算下班并保存进度 | 结算确认 → 解锁 Day 2 | 展示 Day 1 工资单，自动写入跨章节存档 |

- **关键交互与保护机制**：
  - [ ] **威胁硬拦截**：`NS.tutorial.isThreatBlocked()` 在步骤 1–9 恒返回 `true`（禁止恐怖导演刷追逐、禁止 Boss、冻结或缓速 `shiftMin`）。步骤 10 仅允许脚本化演练，不会造成真死亡。
  - [ ] **按行为消失的操作提示**：移除 `game.js:3618` 的 20 秒强隐逻辑。改为 `HintTracker`：仅显示与当前情境相关的 1–3 个操作（如手里拿着箱子时只提示 `E 放置`；靠近柜子才提示 `F 躲藏`），熟练后自动淡出，记录在 `localStorage['nightshift.hints.v2']`。
  - [ ] **迷路方向提示**：若玩家 `25 秒` 未接近当前目标，在屏幕顶部温和提示“按 `V` 或打开手机地图显示路线指引”（玩家可随时关闭）。
  - [ ] **首次功能微教学**：首次打开监控、首次拿武器、首次打开黑市、首次进入配电室时，弹出 1 次 4–6 秒非阻断微教学卡。
  - [ ] **老玩家跳过 & 可复查员工手册**：大厅开始按钮下方增加“跳过入职教学（老员工直接上岗）”勾选；暂停菜单与手机内随时可打开完整《67超市员工手册》。
  - [ ] **多人共同完成教学**：联机时由房主广播 `tutorial_step`；关键步骤（领工服、跟进休息室、完成首轮工作）显示队伍进度（如 `2/3 队友已打卡`），允许 1 人完成教学动作带动全队推进，但必须给予未到位队友 `6 秒` 字幕/定位同步，不因单人狂奔导致队友完全错过讲解。
- **验收标准**：
  - 零外部文档的测试者仅看游戏内引导即可在 8–12 分钟内顺畅完成步骤 1–11 并进入 Day 2。
  - 步骤 1–9 中无论耗时多久，绝不触发追逐、Boss 或超时失败。

---

### WP-05 [P0]：动态恐怖导演系统、旧恐怖机制复活与分区电力

- **目标**：重新激活 `js/game.js` 中被闲置的优质旧恐怖机制，并纳入统一的**动态恐怖导演（Horror Director）**与**6 回路分区电力系统**，实现“正常工作 → 发现异常 → 压力积累 → 敌人现身 → 搜索/追逐 → 脱离 → 休整”的呼吸感节奏。
- **现状问题定位（`8d607a9`）**：
  - [js/game.js](file:///f:/Projects/github-test/js/game.js#L1854)：`SCRIPT = []` 清空。
  - [js/game.js](file:///f:/Projects/github-test/js/game.js#L2407-L2426) `updateDread()`、[L2488-L2526](file:///f:/Projects/github-test/js/game.js#L2488-L2526) `updateStageFx()`、[L2471-L2487](file:///f:/Projects/github-test/js/game.js#L2471-L2487) `omen()`、[L1626-L1660](file:///f:/Projects/github-test/js/game.js#L1626-L1660) `ambientEvent/soundAnomaly` 均完整存在于源码但**未接入 `update(dt)`**。
  - 切勿盲目恢复已废弃的 `MANN`/`updateFifth`/`updateMannequins`。
- **新增 / 修改文件**：
  - 新增：`js/world/power-system.js`（导出 `NS.power`：6 回路电力、跳闸、应急照明、配电室闸刀维修）
  - 新增：`js/gameplay/horror-director.js`（导出 `NS.horror`：张力状态机 + 11 种环境恐怖事件调度 + 旧机制桥接）
  - 修改：[js/game.js](file:///f:/Projects/github-test/js/game.js#L2041-L2129)、[L2407-L2526](file:///f:/Projects/github-test/js/game.js#L2407-L2526)、[L3620-L3644](file:///f:/Projects/github-test/js/game.js#L3620-L3644)
  - 修改：[js/audio.js](file:///f:/Projects/github-test/js/audio.js)（空间化声效衰减、环境音骤停、平滑 BGM 切换）
  - 修改：[index.html](file:///f:/Projects/github-test/index.html)（设置面板增加闪烁强度/音量分轨/惊吓强度/沉浸导航选项）
- **核心设计规范**：
  1. **动态恐怖导演状态机（`NS.horror`）**：
     - 6 个节奏阶段：`CALM`（正常作业）→ `UNEASY`（轻微前兆）→ `BUILDUP`（压力累积）→ `PRESENCE`（敌人接近/潜伏）→ `CHASE_HUNT`（搜索追逐）→ `RELIEF`（强制 `45–90s` 冷却休整，禁止连环贴脸）。
     - **张力评分输入（每 `1.0s` 计算）**：`day` 权重、玩家所在区域风险（仓库/冷冻/员工通道 > 卖场前区）、距上次异常间隔、当前 NPC 敌意均值、所在区是否停电、玩家制造噪音值、任务完成率、玩家 HP/体力余量、联机队友分散距离（落单 +15% 压迫权重）、近期刚结束追逐惩罚（强制压低张力）。
     - **每日上限帽**：Day 1 上限 `UNEASY`（不含演练）；Day 2 上限 `BUILDUP`；Day 3 起完整解锁 `PRESENCE` / `CHASE_HUNT`。
  2. **选择性整合旧恐怖机制**（重构并接入 `NS.horror`，冲突项加互斥锁）：
     - 接入 `G.dread` 隐藏恶意度与 `A.setDread()` 次声压（在 Boss/电瓶车逃亡/教学时强制归零）。
     - 接入 `compStop`（冷柜压缩机骤停 + 2.5s 死寂 + 远方闷响）、`clockGlitch`（电子钟瞬闪 `03:33`/`别回头`）、`breath`（耳后呼吸声，带方向 pan）、`drag`（远处拖行声）、仓库门帘异常晃动、`omen` 环境前兆。
     - 保留并兼容 `hideIn` / `updateBreath`（躲藏与屏息）——确保与新 12 处隐藏点及联机状态无冲突。
  3. **11 种随机环境恐怖事件池**（均带 `minDay`、`cooldown`、`zones`、`weight` 与联机同步事件名）：
     - [ ] `ghost_scanner`：无顾客的收银台突然传出“滴——”扫码声（`checkout`）。
     - [ ] `phantom_wheelchair`：相邻通道传来轮椅滚动与刹车声，但视野内无讲解师。
     - [ ] `pa_anomaly`：超市广播突然播放失真/异常通知（带 `ding-dong` 前奏 + `speaker` 滤镜）。
     - [ ] `zone_breaker_trip`：某一独立区域灯光闪烁 2 秒后跳闸熄灭，切换暗红/昏黄应急照明，生成修电提示。
     - [ ] `cctv_ghost_npc`：监控某路画面出现本不该在那里的 NPC 静立，切走再切回消失。
     - [ ] `warehouse_shift`：玩家离开再返回 `warehouse` 时，某托盘/纸箱组位置悄然挪动。
     - [ ] `poodle_offscreen`：视野盲区外传来贵宾犬轻声“我等着你回来”（空间声源定位在转角后）。
     - [ ] `boss_check_call`：手机突然响起小丑来电，询问玩家现在在哪个区（附带真实/诡异二选一回复）。
     - [ ] `customer_uncanny`：正常购物顾客在夜深后突然原地静止盯向玩家或倒退行走。
     - [ ] `inventory_mismatch`：仓库盘点完成后清单数字自行跳变 1 项（Day 5 重点）。
     - [ ] `spoof_work_order`：手机收到真假混杂的可疑任务单（复用 `.tk.fake` 细微抖动特征，识别并忽略可加隐藏奖励，误做仅触发轻度惊吓而非即死）。
  4. **6 回路分区电力（`NS.power`）**：
     - 回路：`front_sales`、`fresh_frozen`、`restaurant_67`、`warehouse`、`back_offices`、`cctv_grid`。
     - 单区停电仅熄灭该区天花板灯与冷柜/监控设备，**自动亮起微弱应急指示灯**；**严禁**用全屏纯黑或高浓度红色滤镜制造廉价恐怖。
  5. **可调节舒适度设置**（写入 `SET` 并持久化到 `nightshift.settings.v1`）：
     - 闪烁强度（`low / med / high`）、主音量/语音/音效/环境/音乐 5 轨滑块、惊吓强度（`off / mild / full`）、路线导航开关（`auto / minimal / off`）。
- **验收标准**：
  - 连续游玩 15 分钟测试中，不会出现 20 秒内连续触发 2 次以上追逐/跳吓。
  - `power_room` 拨动任意回路闸刀，仅对应区域灯光与该区摄像头断电/恢复，且保留可见应急光。
  - 关闭闪烁与调低惊吓强度后，屏闪和强音效严格降级。

---

### WP-06 [P1]：七天完整剧情模式与跨章节持久化存档

- **目标**：将原 5 幕速通（`modes.js`）升级为完整的 **7 天连续夜班剧情（总计约 105–140 分钟）**，每晚主题鲜明、节奏递进，每天结束自动持久化存档并支持章节选择与通关后自由游玩。
- **新增 / 修改文件**：
  - 新增：`js/gameplay/campaign.js`（导出 `NS.campaign` — 7 天剧本日程、每日目标、剧情事件、选择分支、结算逻辑）
  - 新增：`js/core/save-system.js`（导出 `NS.save` — `localStorage` 跨天持久化 + 章节解锁 + 兼容旧 `sessionStorage` 检查点）
  - 修改：[js/modes.js](file:///f:/Projects/github-test/js/modes.js)（剧情模式委托给 `NS.campaign`，保留完整 3 阶段小丑 Boss、67 餐厅领域、电瓶车逃亡与颁奖台，并保留 `?mode=story&stage=chase|gun|boss|escape` 兼容映射）
  - 修改：[js/story.js](file:///f:/Projects/github-test/js/story.js)（补充 7 天标题、每日简报、剧情文档、结局文本）
  - 修改：[index.html](file:///f:/Projects/github-test/index.html)（大厅新增“继续第 X 天 / 章节选择 / 自由夜班” UI 与每日工资结算面板 `#day-summary`）

#### 七天剧情编排矩阵

| 天数 | 副标题 | 核心主题与玩法 | 关键剧情事件与角色登场 | 恐怖上限 | 解锁区域 / 机制 |
|---|---|---|---|---|---|
| **Day 1** | 入职 | 新手教学、熟悉超市、日常理货收银 | 小丑入职带逛、结识火箭浣熊、首笔辣条工资、安全异常演练 | 低（`UNEASY`） | 卖场主区、收银、生鲜、冷冻、休息室、办公室、员工通道 |
| **Day 2** | 异常顾客 | 认识 MJ 宇宙全员（正常+荒诞互动） | 鸭子讨薪初登场、灭霸购物+首次打响指、钢铁侠推销维修、奇异博士传送彩蛋、王警卫与讲解师首次现身（警戒为主）、火箭开始售卖情报 | 低→中（`BUILDUP`） | 解锁 `restaurant_67`、`unloading` |
| **Day 3** | 停电 | 真正压迫感生存恐怖、手电/修电/声场 | 多区陆续跳闸、监控故障、赴 `power_room` 合闸维修、暗区敌人巡逻（多人生存可一人望风一人合闸） | 中高（`CHASE_HUNT`） | 解锁 `power_room` 全部回路、`cctv_room` 完整控制台 |
| **Day 4** | 讨薪风波 | 荒诞喜剧高峰 + 经济与 NPC 关系选择 | 鸭子带头在卖场/办公室向小丑讨薪、营业秩序大乱、小丑情绪开始崩坏；玩家选择**帮鸭子 / 帮小丑 / 找钢铁侠或博士调停 / 旁观**，写入 `choices.day4Side` 影响 Day 5–7 态度与工资 | 中（喜剧+暗流） | 开放 NPC 支线交易与关系分支 |
| **Day 5** | 午夜盘点 | 规则怪谈 + 空间探索 + 伏击潜行 | 奉命赴 `warehouse` 午夜盘点；货量与监控出现诡异错位；贵宾犬暗处伏击、讲解师巡逻员工通道；在仓库与办公室发现 67 超市秘密档案 | 高（潜行+心理恐怖） | 解锁 `warehouse` 深处货架与档案点 |
| **Day 6** | 最后的夜班 | 全面失控 + 筹备逃生（仍无强力武器） | 小丑彻底翻脸施压、多设施瘫痪、顾客恐慌逃离；火箭浣熊透露仓库武器围笼与后门/正门逃生计划；玩家搜寻围笼密钥/破拆线索、囤积辣条与补给 | 极高（无助潜行） | 解锁 `office` 密档与围笼解锁前置 |
| **Day 7** | 逃离 67 超市 | 终极反击与决战逃亡 | 小丑暴走 + 王警卫/讲解师联合追击 → 冲入 `warehouse` 破开围笼夺取 M870 霰弹枪 → **三阶段胖小丑 Boss 战**（P2 在实体 `restaurant_67` 打破巨型拌面盾）→ 夺取正门钥匙 → 踹开正门 → 骑小电驴穿越停车场 40m 逃离 → 完整结局演出与多人颁奖台 | 高潮战斗+释放 | 全区开放 + 武器围笼 + 结局解锁“自由夜班” |

- **跨章节存档结构（`localStorage['nightshift.campaign.v2']`）**：
  ```javascript
  {
    version: 2,
    savedAt: 1733660000000,
    currentDay: 1,
    unlockedDays: [1],
    completedCampaign: false,
    diff: 'normal',
    walletSnacks: 4,
    inventory: [],                 // 消耗品/钥匙卡/电池等
    weaponsUnlocked: [],
    weaponUpgrades: { magBonus: 0, reloadSpeedMul: 1 },
    npcRelations: { rocket: 35, clown: 50, duck: 40, thanos: 50, ironman: 50, strange: 50 },
    unlockedZones: ['entrance','checkout','food','snacks_drinks','daily','fresh','frozen','lounge','office','staff_corridor'],
    completedTasks: [],
    triggeredEvents: [],
    choices: { day4Side: null, helpedDuck: false, paidThanos: false },
    loreFound: [],
    anomalyLog: [],
    partySnapshot: null,           // 多人房主存档元数据
    stats: { totalJobs: 0, totalEarned: 0, escapes: 0, deaths: 0 }
  }
  ```
- **具体改动清单**：
  - [ ] 实现每日 `06:00`（或完成当日收尾打卡）自动触发 `#day-summary` 工资结算与存档，玩家可点击“继续第 N+1 天”或“返回大厅”。
  - [ ] 员工休息室打卡机支持**班中安全存档点**（无追逐状态可随时存盘），取代生硬的整点强存。
  - [ ] 保持旧版 `sessionStorage` 战败重试机制兼容：在某一天阵亡时，优先回到当日最近检查点（如刚打卡/刚修好电/刚拿枪），不丢前几天进度。
  - [ ] 实现大厅“章节选择”下拉/网格（仅可进入 `unlockedDays` 中的章节）及通关后“自由夜班模式”。
- **验收标准**：
  - 通关 Day 1 后刷新浏览器或重启 EXE，大厅显示“继续第 2 天”，读取后辣条、NPC 关系、已解锁区域与抉择全部完整保留。
  - Day 1 至 Day 7 全部可顺序打通至最终电瓶车颁奖台，且 Day 4 的不同选择在 Day 5/6 对话与工资中有可验证差异。

---

### WP-07 [P1]：NPC 生态、统一 10 态敌人 AI 与火箭浣熊深度打磨

- **目标**：消除“所有敌人只是换皮加速追人”和“讲解师全知锁头”问题；把孤立的 `G.hunt`（王警卫）与 `npc-core.js` 纳入统一感知与 10 态 AI 体系；强化火箭浣熊的中立不确定性与 NPC 间自主互动。
- **现状问题定位（`8d607a9`）**：
  - [js/npc-core.js](file:///f:/Projects/github-test/js/npc-core.js) 管理的 8 个 NPC 与 [js/game.js](file:///f:/Projects/github-test/js/game.js#L2807-L3245) 单独写的 `G.hunt`（王警卫）完全割裂，感知与联机同步各写一套。
  - [js/npc-data.js](file:///f:/Projects/github-test/js/npc-data.js#L185) 讲解师 `turboDrift` 直接读取实时玩家坐标，破坏潜行和绕行反制。
  - [js/rocket.js](file:///f:/Projects/github-test/js/rocket.js) 坐标与救场距离基于旧小图（`range: 12`）。
- **新增 / 修改文件**：
  - 新增：`js/npc/perception.js`（统一视觉锥、听觉衰减、门遮挡、记忆衰减与声源追踪）
  - 新增：`js/npc/enemy-fsm.js`（统一 10 态敌人有限状态机）
  - 新增：`js/npc/relationships.js`（NPC 间好感/敌意矩阵与跨角色事件派发）
  - 修改：[js/npc-core.js](file:///f:/Projects/github-test/js/npc-core.js)、[js/npc-data.js](file:///f:/Projects/github-test/js/npc-data.js)、[js/rocket.js](file:///f:/Projects/github-test/js/rocket.js)、[js/rocket-data.js](file:///f:/Projects/github-test/js/rocket-data.js)、[js/game.js](file:///f:/Projects/github-test/js/game.js#L2807-L3245)
- **具体改动清单**：
  - [ ] **统一 10 态敌人状态机（`enemy-fsm.js`）**：
    - `NORMAL` → `PATROL` → `HEAR_NOISE` → `SUSPICIOUS`（停步转身凝视 `0.8–1.5s`）→ `INVESTIGATE`（前往最后听见点）→ `ALERT_SPOTTED`（发现嘶吼/语音预警 `0.4s`）→ `CHASE` → `LOST_TARGET`（冲至 `lastSeenPos`）→ `SEARCH_AREA`（检查周边 2–3 个节点/柜子 `8–12s`）→ `GIVE_UP_RETURN`。
    - **严禁透视**：除 Boss 战明确视野内阶段外，任何敌人（含讲解师与王警卫）丢失 LOS 后只能追向 `lastKnownPos`，可被玩家关门、下蹲绕货架、丢声响道具或躲藏有效甩脱。
    - **整合王警卫（`guard`）**：将王警卫正式注册为 `npc-core` 成员（保留其手电巡逻、封锁通道、查躲藏屏息、受火箭喊家长名劝退等专属能力），删除 `game.js` 重复的孤立坐标逻辑，顺便自动获得联机同步！
  - [ ] **10 位 MJ 宇宙角色差异化职责（严格落地欧若拉 7.2 表）**：
    - `clown`（小丑老板）：Day 1–5 派活、查岗、情绪值（0..100）演化；Day 6 敌意巡查；Day 7 三阶段 Boss。
    - `lecturer`（轮椅讲解师）：高速沿主通道/员工通道追击，**必带明显轮椅声+刹车预警**，转弯有惯性延迟（玩家可利用货架急转弯甩开）。
    - `guard`（王警卫）：规律巡逻 + 临时封锁关键走廊/门洞 + 区域盘查（手电光束可见，强迫玩家走替代通道）。
    - `poodle`（贵宾犬）：静默潜伏于冷冻区/仓库盲区货架后，伏击前低声重复“我等着你回来”，短距离爆发扑击但长距离追击弱。
    - `duck`（讨薪鸭）：卖场/办公室寻衅闹事，打乱收银队列与工作秩序，可安抚/塞辣条/躲避。
    - `thanos`（灭霸）：偶发购物，暴躁时打响指令附近商品凭空消失（触发异常与补货单），可喂辣条安抚或看钢铁侠调停。
    - `ironman`（钢铁侠）：付费/高好感自动维修跳闸配电箱与损坏监控，紧急时提供有限次数闪光弹援护（非无限保镖）。
    - `strange`（奇异博士）：低频空间异常（互换物体/NPC），危急或付费时开启传送门助玩家脱困，亦可把追兵传走。
    - `antman`（蚁人）：微缩穿梭于货架底/冷柜缝，制造难以察觉的微小异响、移动小物件与搞笑彩蛋。
    - `rocket`（火箭浣熊）：见下项专项改造。
  - [ ] **火箭浣熊专项平衡（`js/rocket.js` & `js/rocket-data.js`）**：
    - 所有坐标/区域改从 `NS.worldLayout` 读取；移动速度适配 1,344 m² 大图（常规 `1.65 m/s`，逃跑 `3.4 m/s`）。
    - **情报误差模型**：好感 `< 75` 时，情报存在 `6–14s` 延迟及 `25%` 相邻区域误差（如“刚还在生鲜区，可能往冷冻区去了”）；好感 `≥ 75` 延迟缩至 `2–4s` 且高精准。
    - **喊家长名救场平衡**：有效声波半径调至 `18m`（穿墙 `×0.65`），冷却 `110s`；单次消耗好感 `-18`，好感 `< 65` 额外需消耗 `1` 包辣条；同一猎杀/追逐周期限 1 次，杜绝无脑无限救命。
    - **自主整活**：定时自由游走、在音响旁跳舞、偶发打碎货架商品产生噪音，**真会引来王警卫追着火箭跑**（帮玩家间接解围或惹麻烦）。
  - [ ] **NPC 间自主互动事件（至少 6 组可观察生态）**：
    1. 鸭子堵在办公室/收银台向小丑讨薪 → 小丑怒气上升并大声呵斥。
    2. 火箭打碎瓶罐 → 王警卫转向追赶火箭。
    3. 钢铁侠巡过故障配电箱/监控 → 主动停留 6 秒修好。
    4. 灭霸响指 → 附近货架缺货 + 生成临时补货/异常记录 + 周围顾客受惊。
    5. 奇异博士偶发开门 → 恰好撞门的追兵被送往远端安全区。
    6. 普通背景顾客（新增 2–4 个低开销通用社区顾客实体）在 Day 1–4 正常挑货排队；遇停电/追逐时惊慌停止购物并跑向正门。
- **验收标准**：
  - 实测被讲解师追击时，绕过 2 排货架并关上员工门蹲下，讲解师会在 10 秒内进入 `LOST_TARGET` → `SEARCH_AREA` → `GIVE_UP_RETURN`，不会隔墙锁头直冲玩家藏身点。
  - 挂机观察 5 分钟（无敌模式下），能观测到至少 2 组 NPC 自主互动事件。

---

### WP-08 [P1]：12 种夜班工作体系与完整辣条经济循环

- **目标**：把打工变成有趣、有反馈、空间分布合理的夜班主轴玩法，并让“打工赚辣条 → 买情报/工具/关系 → 提升生存与效率 → 赚更多”形成闭环。
- **现状问题定位（`8d607a9`）**：
  - [js/market.js](file:///f:/Projects/github-test/js/market.js#L413)：`if (anyActive()) break;` 强制严格串行单任务。
  - [js/market.js](file:///f:/Projects/github-test/js/market.js#L56)：钱包上限被硬编码卡死在 `20`（而 `rocket.js` 上限为 `99`）。
  - 清洁任务完成后污渍偶发残留风险需彻底封装在任务完成回调与存档恢复中。
- **新增 / 修改文件**：
  - 新增：`js/gameplay/tasks.js`（导出 `NS.tasks` — 12 类任务工厂、距离自适应时限算法、并发槽位管理）
  - 新增：`js/gameplay/economy.js`（导出 `NS.economy` — 唯一辣条钱包、流水账单、幂等交易、消耗品商店）
  - 修改：[js/market.js](file:///f:/Projects/github-test/js/market.js)（桥接至 `NS.tasks` + `NS.economy`，保留 `67餐厅` Boss 领域逻辑）
- **12 种标准夜班工作清单**：

| # | 任务 ID | 名称 | 涉及区域 | 操作与反馈 | 基础报酬（辣条） |
|---|---|---|---|---|---:|
| 1 | `cashier_scan` | 收银与扫码 | `checkout` | 顾客排队上台，按节奏按 `E` 扫描 3–5 件商品（伴随扫码声与小票吐出） | 2 |
| 2 | `restock_shelf` | 商品补货 | `warehouse` → `food`/`snacks_drinks`/`daily` | 抱起纸箱（移速略降+手部持箱动画）放到缺货货架并填满 | 2 |
| 3 | `warehouse_inventory` | 仓库盘点 | `warehouse` | 逐排扫描 3–4 处托盘条码核对库存（Day 5 融入异常数字） | 3 |
| 4 | `fresh_weigh` | 生鲜称重 | `fresh` | 取果蔬篮放上电子秤按 `E` 打价签并摆回冰台 | 2 |
| 5 | `clean_spill` | 清理地面 | `fresh`/`frozen`/`restaurant_67` | 拿拖把/长按 `E` 擦净污渍（完成后立刻隐藏污渍网格并同步存档） | 1–2 |
| 6 | `handle_damaged` | 处理破损商品 | 动态（火箭/灭霸破坏点） | 清理碎玻璃/扁罐并丢进员工通道垃圾桶，降低老板扣款 | 2 |
| 7 | `dock_unload` | 卸货搬运 | `unloading` → `warehouse` | 从夜间货车月台搬运 2 批货箱入库 | 3 |
| 8 | `freezer_temp` | 冷柜温检 | `frozen` | 检查冷柜温度表并按 `E` 除霜/复位压缩机 | 2 |
| 9 | `power_repair` | 电力维修 | `power_room` | 前往配电室定位红灯跳闸回路并合闸复位（Day 3 核心） | 3 |
| 10 | `cctv_investigate` | 监控异常排查 | `cctv_room` → 异常区 | 先在监控确认异常点，再实地前往排查拍照/确认 | 3 |
| 11 | `restaurant_prep` | 67餐厅备餐/清理 | `restaurant_67` | 整理拌面台与餐具，避免老板巡查扣薪 | 2 |
| 12 | `closing_check` | 闭店巡检 | `entrance` / `unloading` / `lounge` | `05:30` 后检查卷帘门、正门锁及关灯打卡收尾 | 3 |

- **具体改动清单**：
  - [ ] **动态时限公式**：`limitSec = Math.round((pathDist / 2.2) * 1.8 + interactSec + dangerBonus + (isFirstTime ? 20 : 0))`，自动适配 1,344 m² 新地图，杜绝跑断腿也赶不上的任务。
  - [ ] **并发任务槽**：同时允许 `1 条主线/班次核心任务 + 最多 2 条普通/可选工作`，玩家可自由规划动线（顺路一起做）。
  - [ ] **统一辣条经济（`NS.economy`）**：
    - 移除 `market.js:56` 的 20 包硬上限，提升至 `999`，与 `Rocket.state().snacks` 保持单源同步。
    - 在 `lounge` 休息室增设**员工补给贩卖机**（可用辣条购买：手电强光电池 `1`、红牛体力饮 `2`、绷带回血 `2`、声响诱饵罐 `2`），补齐日常生存消耗闭环，同时保留火箭情报/救场、钢铁侠、博士、灭霸、黑市消费。
- **验收标准**：
  - 12 种任务均可正常派发、交互、完成并正确发放报酬与清理场景视觉残留（污渍/碎箱）。
  - 同一任务在 1 人和多人联机下都能被正常推进且不重复发奖。

---

### WP-09 [P1]：多功能员工手机、12 路分区监控与精简 HUD

- **目标**：把手机升级为真正沉浸的“夜班工作手机”，把监控扩展为 12 路可合作的战术侦察网，并做减法让平时 HUD 干净克制。
- **现状问题定位（`8d607a9`）**：
  - [index.html](file:///f:/Projects/github-test/index.html#L444-L448) `#phone` 仅有单栏消息流。
  - [js/world.js](file:///f:/Projects/github-test/js/world.js#L1614-L1655) 仅支持 4 路固定相机；`market-world.js:301` 新增的监控模型未接入任何画面。
- **新增 / 修改文件**：
  - 新增：`js/presentation/phone.js`（导出 `NS.phoneUI`）
  - 新增：`js/presentation/cctv.js`（导出 `NS.cctv` — 12 路分 3 组、盲区/故障、联机标点）
  - 新增：`js/presentation/hud.js`（导出 `NS.hud` — 精简状态栏、任务分类、沉浸模式开关）
  - 修改：[index.html](file:///f:/Projects/github-test/index.html)（重构 `#phone` 为多 Tab 手机框架，升级 `#cctvlabels` 支持分组与标点提示）
  - 修改：[js/game.js](file:///f:/Projects/github-test/js/game.js#L254-L314)、[L1764-L1847](file:///f:/Projects/github-test/js/game.js#L1764-L1847)、[L3646-L3680](file:///f:/Projects/github-test/js/game.js#L3646-L3680)
- **具体改动清单**：
  - [ ] **员工手机 6 大内置应用（按 `Q` 打开，数字键 `1–6` 或鼠标点击切换）**：
    1. **总览**：当前 Day X、`HH:MM` 时钟、今日班次进度、辣条余额、供电状态灯。
    2. **任务**：按「主线 / 班次工作 / 可选」分组显示目标区域、所需物品、剩余时间/宽限、报酬，支持点击切换跟踪导航。
    3. **超市平面图**：Canvas 2D 绘制全部 17 区域真实比例地图、中文区名、停电红闪遮罩、玩家自身实时位置箭头、当前跟踪任务点、队友位置（联机）。
    4. **消息与联络**：老板短信、火箭情报记录、NPC 快捷联络（如远程付辣条问火箭近况）。
    5. **员工手册**：可翻页的规则怪谈清单、操作速查、10 位 NPC 应对守则（随游戏进程逐步解锁条目）。
    6. **异常档案**：自动记录已遭遇的环境异常与 Day 5/6 收集到的 67 超市秘密文件。
  - [ ] **12 路分区监控系统（`NS.cctv`）**：
    - 分为 3 个通道组（每组 4 路）：
      - **Group 1 卖场前区**：`CAM 01 正门与停车` / `CAM 02 收银区` / `CAM 03 食品粮油` / `CAM 04 零食饮料`
      - **Group 2 生鲜与餐饮**：`CAM 05 日用品区` / `CAM 06 生鲜区` / `CAM 07 冷冻与冷库` / `CAM 08 67餐厅`
      - **Group 3 后区与仓储**：`CAM 09 员工通道` / `CAM 10 大型仓库` / `CAM 11 卸货区` / `CAM 12 配电室走廊`
    - 刻意保留 2–3 处合理的监控盲区（如卫生间内部、货架死角），增加探索紧张感。
    - 某区域断电或摄像头故障时，该路渲染雪花噪点 + `SIGNAL LOST [需维修]`。
    - **性能优化**：四分屏总览采用**分帧轮询更新（每帧仅渲染 1 路进对应 scissor 或总览限 8 FPS）+ 区域网格可见性过滤**；单路放大保持满帧。
    - **多人协同标点**：在单路监控中对准敌人按 `R` 可触发 `cam_ping`，为所有队友在 3D 画面及手机地图上标出该敌人位置 `6 秒`（冷却 `10 秒`）。
  - [ ] **精简 HUD 与沉浸模式**：
    - 默认主屏幕仅保留：左上精简时钟/天数、右上最多 3 条压缩目标、底部中央交互提示、左下 HP（满血半透明）+ 体力条（仅 `<100%` 显现）。
    - 设置中提供「沉浸模式」开关：开启后隐藏 3D 方向标与常驻文字，玩家依靠店内吊牌、手机平面图和音效判断。
- **验收标准**：
  - 手机 6 个标签在鼠标锁定/解锁下均可流畅切换，平面图坐标与 3D 实景 1:1 吻合。
  - 12 路监控可在 3 组间无卡顿切换，断电区对应画面立即变雪花，按 `R` 标点在双开联机客户端可见。

---

### WP-10 [P1]：配音管线完善、角色与第一人称动画、社区超市美术升级

- **目标**：补齐配音生产/导入/时长对齐工具链，消灭“NPC 滑步/无开门动画/全程洗脑 BGM”，提升真实中国社区超市生活感。
- **现状问题定位（`8d607a9`）**：
  - [assets/voice/manifest.json](file:///f:/Projects/github-test/assets/voice/manifest.json) `items: {}` 为空，全部 235 句台词当前静音，且字幕时间依赖硬编码估计而非真实音频长度。
  - [js/npc-models.js](file:///f:/Projects/github-test/js/npc-models.js) 无开门伸手动画、无原地转向平滑、无搬运/扫码/购物动作。
  - [js/audio.js](file:///f:/Projects/github-test/js/audio.js#L986-L1112) BGM 进入游戏即持续播放，缺乏静默留白与追逐结束自然回落。
- **新增 / 修改文件**：
  - 新增：`js/presentation/fp-hands.js`（第一人称手持物动画：纸箱、拖把、扫码枪、手电、手机、配电扳手）
  - 新增：`docs/VOICE_PRIORITY.md`（按 7 个优先级梯队整理必须优先录制的配音清单）
  - 修改：[tools/voice-import.js](file:///f:/Projects/github-test/tools/voice-import.js)（导入时自动探测 MP3/OGG 真实时长写入 `manifest.json`）
  - 修改：[js/voice.js](file:///f:/Projects/github-test/js/voice.js#L315-L321)、[L381-L414](file:///f:/Projects/github-test/js/voice.js#L381-L414)（字幕持续时间严格取 `AudioBuffer.duration`；按空间距离/遮挡动态调优）
  - 修改：[js/audio.js](file:///f:/Projects/github-test/js/audio.js)（新增静默态、平滑交叉淡变、轮椅滚动循环音、购物车/货架撞击/广播叮咚提示音、跨门声学衰减）
  - 修改：[js/npc-models.js](file:///f:/Projects/github-test/js/npc-models.js) & [js/npc-core.js](file:///f:/Projects/github-test/js/npc-core.js)（转向平滑、停步惯性、开门/搬货/扫码/购物姿势）
  - 修改：[js/world/supermarket-builder.js](file:///f:/Projects/github-test/js/world/supermarket-builder.js) & [js/surface.js](file:///f:/Projects/github-test/js/surface.js)（写实促销海报、价格牌、生活杂物、日光灯管质感）
- **具体改动清单**：
  - [ ] **配音管线与优先级分级**：
    - 在 `docs/VOICE_PRIORITY.md` 划分 7 级配音清单（T1 小丑入职与派活 → T2 敌人接近/发现/追逐 → T3 火箭交易/情报/救场 → T4 7 天关键剧情对话 → T5 NPC 互动 → T6 Boss 与结局 → T7 超市广播），并与 `js/voice-data.js` ID 逐一对应。
    - 升级 `tools/voice-import.js` 解析真实音频时长并写入 `manifest.json` 的 `dur` 字段；`voice.js` 播放加载好的 `AudioBuffer` 时优先使用 `buf.duration` 控制字幕停留（误差 `< 0.2s`），无音频文件时按中文字符数 `Math.max(2.0, chars * 0.22)` 显示字幕。
  - [ ] **动态音频与 BGM 留白**：
    - 重构 `A.bgm(track)`：支持 `silent`（默认正常夜班探索期无 BGM，只留真实空调/冷柜/日光灯环境音！）、`uneasy`（极微弱低音铺底）、`chase`、`boss`、`escape`，所有曲目切换采用 `2.0s` 交叉淡入淡出。
    - 房间与关门声学传播：将 `updateSpatialAudio` 从旧 4 房间改为读取 `NS.worldLayout` 邻接门状态——敌人/环境音穿墙或穿关闭的门时增益乘 `0.45` 且低通滤波压至 `1200 Hz`；为讲解师增加与速度绑定的轮椅持续滚动声。
  - [ ] **NPC 与第一人称手部动画**：
    - `npc-core.js` 增加 `turnRate` 角速度插值，禁止瞬间 180° 掉头；接近门触发 `pose = 'open_door'` 伸手推门 `0.5s`；增加 `carry`、`scan`、`shop` 动画状态。
    - `fp-hands.js` 为玩家当前状态渲染对应第一人称手部模型（拿纸箱双手托举、清理挥拖把、结账滴扫码枪、按 `Q` 举起手机、持武器复用 `weapons.js`）。
  - [ ] **中国社区超市写实美术细节**：
    - 在货架端头添加红黄底色促销海报（“大米特价”“67拌面买一送一”“夜班严禁脱岗”）、真实价格标签条、收银台口香糖架+塑料袋挂架、生鲜区电子秤+冰槽+蓝色周转筐、冷冻区结霜玻璃门、办公室饮水机/文件柜/值班表、员工休息室微波炉/铁皮柜/打卡机，减少单调纯色方块感。
- **验收标准**：
  - 正常探索期无洗脑循环 BGM；追逐开始平滑拉起紧张音乐，甩开敌人 5 秒后自然淡出回归环境音。
  - 任意 NPC 拐弯、停步、过门均无瞬移、滑步或原地陀螺。
  - 放入测试 MP3 运行 `node tools/voice-import.js` 后，字幕时长与音频播放长度精确对齐。

---

### WP-11 [P1]：多人合作玩法与全量权威世界状态同步

- **目标**：把多人联机从“各自玩各自的同图同步”升级为真正的**房主权威协同生存恐怖**，同步所有核心世界状态，支持断线重连，并保证 1 人与 2–4 人均无软锁。
- **现状同步缺口（`8d607a9` 实查）**：
  - [js/net.js](file:///f:/Projects/github-test/js/net.js) 当前**完全未同步**：火箭浣熊（位置/好感/辣条/情报/捣蛋）、王警卫、普通开关门、工作任务进度与污渍、分区电力状态、武器陷阱/Boss 牛奶弹/冲击波、奇异博士传送门、玩家下蹲/手电视觉。
  - 断线无重连缓冲，WS 断开直接踢回大厅。
- **涉及文件**：
  - 修改：[js/net.js](file:///f:/Projects/github-test/js/net.js)
  - 修改：[tools/serve.js](file:///f:/Projects/github-test/tools/serve.js#L32-L34)
  - 修改：[tools/exe/server.go](file:///f:/Projects/github-test/tools/exe/server.go)（保持与 `serve.js` 协议 100% 一致）
  - 修改：[js/game.js](file:///f:/Projects/github-test/js/game.js)、[js/modes.js](file:///f:/Projects/github-test/js/modes.js)、[js/npc-core.js](file:///f:/Projects/github-test/js/npc-core.js)、[js/rocket.js](file:///f:/Projects/github-test/js/rocket.js)
- **新增 / 扩展 WebSocket 消息契约（双服务端必须同步放行）**：
  - `hostOnly` 新增：`world_init`（完整初始/重连快照）、`world_delta`（低频事件增量：门/电力/任务/异常/教学/存档结算）、`fx_event`（Boss 投掷物、冲击波、传送门、奶渍陷阱生成）。
  - `guestOnly` 新增：`work_action`（搬货/扫码/清洁/修电/盘点请求，由房主权威校验完成）、`door_toggle`（开关门请求）、`rocket_action`（喂辣条/问情报/求助/安静请求）、`give_teammate`（与队友交换辣条或道具）、`ready_vote`（波间/跨天准备就绪）。
  - `shared` 新增：`cam_ping`（监控标点 `{ camId, x, z, targetId, ttl }`）。
- **具体改动清单**：
  - [ ] **全量房主权威状态同步**：
    - `20 Hz` 高频状态包仅传高频位姿：`players[]`（含 `crouch`、`flashOn`、`holdingItem`、`downed`、`hp`）、`npcs[]`（含已整合的 `guard`）、`rocket`（`x, z, yaw, mode`）、`modes`（Boss/电瓶车进度）。
    - `world_delta` 事件包按需推送：`campaign`（`day, shiftMin, tutorialStep, choices`）、`tasks`（活跃列表与完成态）、`doors`（位掩码）、`power`（6 回路位掩码）、`rocketMeta`（`rel, snacks, intel`）、`horror`（当前状态与环境异常事件），严控单包 `< 16 KB`（远低于 64 KB 上限）。
  - [ ] **真正的多人合作交互**：
    - **监控-外勤协同**：监控室队友按 `R` 标点，外勤队友获得 6 秒 3D 高亮标记。
    - **分头作业与掩护**：搬货/修电/盘点支持多人共同推进同一任务进度；一人修电时另一人可拿手电或声响引开追兵。
    - **物资互助**：靠近队友 `2.2m` 按 `Y`（或交互键）可递出 1 包辣条或补给绷带，双方收到 Toast 提示。
    - **动态人数缩放**：1P / 2P / 3P / 4P 自动调整每晚并发工作量（×1.0 / 1.3 / 1.6 / 1.9）与 Boss 血量（×1.0 / 1.35 / 1.65 / 1.95），**任何单人模式绝不出现需要 2 人同时踩踏或双人操作的软锁**。
  - [ ] **断线重连与状态恢复**：
    - 客户端生成 `sessionToken`（存 `sessionStorage`），WS 重连带 `?token=...`；服务端保留已掉线客机席位 `30 秒`；重连成功后房主推送 `world_init`，客机无缝恢复位置、HP、装备与当前 Day 进度。
    - 多人 7 天存档由房主写入，重开房间选“继续第 X 天”时新老队友自动同步至该天起点。
  - [ ] **补齐远程玩家表现**：客机/队友模型正确渲染下蹲高度、手持物品（箱子/拖把/武器）以及可见手电筒光锥。
- **验收标准**：
  - 双开 Chrome（房主+客机）实测：房主触发停电、开关门、火箭移动、完成工作、监控标点、递辣条、Boss 投掷物、跨天存档后，客机画面与数值 100% 一致。
  - 模拟客机断网 5 秒后重连，能够自动恢复进同一局而非卡死大厅。
  - 运行 `go vet ./...` 与 `go test ./...`（`tools/exe`）全部通过。

---

### WP-12 [P1]：无尽模式节奏、目标多样性与风险回报重构

- **目标**：让无尽模式与 7 天剧情模式形成鲜明定位差异——强调高重玩性、多人配合、目标多变与风险抉择。
- **现状问题定位（`8d607a9`）**：
  - [js/modes.js](file:///f:/Projects/github-test/js/modes.js#L719)、[L738](file:///f:/Projects/github-test/js/modes.js#L738)：每波固定死磕 `75s`，黑市休整仅 `20s`，不能全队就绪提前开波，波次玩法高度单一。
- **新增 / 修改文件**：
  - 新增：`js/gameplay/endless.js`（导出 `NS.endless`）
  - 修改：[js/modes.js](file:///f:/Projects/github-test/js/modes.js#L676-L818)、[js/story.js](file:///f:/Projects/github-test/js/story.js)
  - 修改：[index.html](file:///f:/Projects/github-test/index.html)（升级 `#shop` / `#extract` 支持全队就绪状态、对赌词条选择与历史纪录榜单）
- **具体改动清单**：
  - [ ] **优化波次与休整节奏**：
    - 战斗波时长调整为 `100s`（或完成本波目标提前结算加分）。
    - 黑市休整延长至 `40s`，新增「准备就绪」按钮——**全队点击就绪后 3 秒立刻开下一波**（单人点击即刻开波）。
  - [ ] **5 种轮换波次目标**（每波抽取「目标 × 词条」组合，告别纯堆血量）：
    1. `SURVIVE_SHIFT`：坚守卖场并顺手完成加分打工单。
    2. `POWER_RESTORE`：全图跳闸 3 回路，必须在追击下修好配电箱恢复供电。
    3. `SUPPLY_HARVEST`：从仓库/卸货区抢运 `N` 箱应急物资送达收银台。
    4. `VIP_ESCORT`：掩护火箭浣熊或钢铁侠抵达目标区完成装置启动。
    5. `BOSS_SHOWDOWN`（每 3 波固定）：三阶段胖小丑 Boss + 随机竞技场词条。
  - [ ] **风险与收益“加班对赌”**：波间黑市提供 1 个可选高风险合约（如“本波关闭手电：成功额外 +6 辣条与免费升级”、“本波多一只贵宾犬：成功奖励双倍分数”）。
  - [ ] **保留主动撤离与历史纪录**：每波休整均可选择继续或立刻踢门骑小电驴撤离结算；在 `localStorage['nightshift.endless.v2']` 分别记录单人最高与多人队伍最佳纪录（波次、分数、人数、是否成功撤离、日期）并在大厅展示。
- **验收标准**：
  - 无尽模式可顺畅打通至少 4 波（含第 3 波 Boss、不同波次目标、黑市购买、全队就绪跳过、主动撤离与纪录持久化）。

---

### WP-13 [P1]：代码架构拆解、性能收口与全量自然通关验收

- **目标**：把当前 4,144 行的 `js/game.js` 逐步瘦身为清晰的薄入口/编排器（目标 `< 1,000` 行），达成性能预算，并建立**不依赖调试作弊的自动化 + 实玩双层验收体系**。
- **目标目录架构**（与 WP-00~WP-12 一一对应，全部通过 `index.html` 显式顺序加载）：
  ```text
  js/
    core/          event-bus.js, time-system.js, save-system.js
    world/         supermarket-layout.js, supermarket-builder.js, navigation.js, lighting.js, power-system.js
    gameplay/      tutorial.js, campaign.js, tasks.js, economy.js, horror-director.js, endless.js
    npc/           perception.js, enemy-fsm.js, relationships.js
    presentation/  hud.js, phone.js, cctv.js, fp-hands.js
    multiplayer/   (net.js 重构或拆分 world-state.js / player-sync.js / reconnect.js)
    game.js        (精简为主循环初始化、输入绑定、模块装配与 debug 桥接)
  ```
- **具体清理清单**：
  - [ ] 彻底删除 `js/game.js` 中不再使用的旧便利店死代码（`MANN` 空桩、`updateFifth`、`updateMannequins`、`SCRIPT` 空循环、`GATES` 空循环、旧硬编码 `inWorld`/`inWarehouse`）。
  - [ ] 全局核查事件监听注册与清理（`window.addEventListener` / `document.addEventListener` / `NS.bus.on`），重开对局与切房零重复绑定。
  - [ ] 性能压测与内存泄露检查：
    - 主界面 `renderer.info.render.calls < 180`。
    - 场景实时 `THREE.PointLight <= 12`。
    - 连续开火 60 发 + 切换 3 波无尽 + 开关监控 10 次后，`renderer.info.memory.geometries` 与 `.textures` 增幅 `< 5%`（趋稳）。
  - [ ] 同步更新 `tools/exe/assets.zip` 与构建验证脚本（`tools/build_exe.ps1` / `.github/workflows/release.yml`）。
  - [ ] 新增回归脚本 `tools/verify_v2.mjs`（提交进仓库，不再丢在临时 scratch），覆盖以下**两层验收**：
    - **Layer 1（静态与不变量）**：全部 JS `node --check` 零错误；`graphBad() === []`；全部 17 区域/门/隐藏点/12 路监控/6 回路电箱可交互；`go vet ./...` 通过。
    - **Layer 2（零调试命令自然实玩 E2E，双标签页 Chrome）**：
      1. 全新存档完成 Day 1 入职教学步骤 1→11（不调用任何 `NS.debug` 跳步），校验未提前触发追逐且自动写入 Day 2 存档。
      2. 刷新页面读档验证 Day 2 恢复正常；验证 Day 3 停电与配电室修电；验证 Day 5 仓库盘点异常；验证 Day 7 正常拿枪→三阶段小丑（含实体 67 餐厅破拌面盾）→踹门→40m 小电驴逃亡→颁奖台。
      3. 双开联机验证房主与客机在任务、电力、门、火箭、监控标点、倒地救援、重连、撤离颁奖台上 100% 同步。
      4. 无尽模式验证 4 波循环、目标切换、黑市就绪与撤离榜单。
  - [ ] 更新 [README.md](file:///f:/Projects/github-test/README.md)、[docs/VERIFY.md](file:///f:/Projects/github-test/docs/VERIFY.md) 与更新日志，记录实玩发现的问题、修复情况和剩余限制。

---

## 3. 附录：直接发给 ChatGPT / Codex 的分批派发 Prompt 模板

> [!TIP]
> **强烈建议不要把 WP-00 ~ WP-13 一次性全塞给 ChatGPT 在单轮改完**（上下文过长极易偷懒省略或改坏依赖）。按下面 4 批逐批验收合入，成功率最高！

### Batch 1A（✅ 已完成并合入 `cfe7493`）
> `WP-00` + `WP-01` + `WP-03` 核心底座 + `FIX-01 ~ FIX-09` 收口修复已全部完成并通过验收，切勿重复实现或回退。

### 👉 下一批指令：Batch 1B（P0 统一大地图：WP-02 + WP-03 新图收尾）
```text
请严格基于当前仓库 main 分支（基线 cfe7493）以及 docs/handoffs/2026-12-08_REFACTOR_WORKLIST_V3.md，执行 Batch 1B（WP-02 全部 + WP-03 剩余新图解耦项）：
1. 废除旧 192㎡ 便利店+双门洞拼接，新增 js/world/supermarket-layout.js 与 js/world/supermarket-builder.js，按蓝图实现 48m×28m=1,344㎡ 统一社区超市（全部 17 区域含实体 67 餐厅、配电室、监控室、大型仓库、卸货区、停车场）。
2. 复用现有的 js/world/zone-batch.js 与 js/world/lighting.js，叠加货架/商品/灯盘/购物车 THREE.InstancedMesh，严守硬件 PointLight <= 12 与主视角 Draw Calls < 180。
3. 完成 WP-03 剩余项：迁移 140–180 新路点（确保 r=0.55 轮椅讲解师全 17 区无坏边互达）、建立统一门注册表 W.doors 与 ≥12 处隐藏点 W.hideSpots、清零 game.js / market.js / modes.js / rocket-data.js / npc-data.js 旧坐标硬编码、适配 40m 电瓶车逃亡与实体 restaurant_67 Boss 领域。
4. 保持现有 WP-00 / WP-01 / 联机 / EXE 打包完全兼容，更新 tools/verify_v2.mjs 与 docs/VERIFY.md，完成全部实测与 tools/build_exe.ps1 + 夜班.exe --smoke-test 后汇报（不要擅自 git commit，也不要提前做 WP-04~WP-13）。
```

### 第二批指令（P0 新手与恐怖核心：WP-04 + WP-05）
```text
在 Batch 1 已验证通过的基础上，执行 Batch 2（WP-04、WP-05）：
1. 实现 js/gameplay/tutorial.js（11 步 Day 1 入职教学状态机，含威胁硬拦截、按行为消失提示、25s 迷路指引、老手跳过、员工手册、多人同步）并移除 game.js 20 秒按键淡出逻辑。
2. 实现 js/world/power-system.js（6 回路独立跳闸与配电室维修+应急照明）和 js/gameplay/horror-director.js（6 态张力节奏导演 + 选择性接入旧 updateDread/updateStageFx/omen + 11 种随机环境恐怖事件池）。
3. 在设置面板补齐闪烁强度、5 轨音量、惊吓强度、沉浸导航选项。
完成后提供 Day 1 步骤 1→11 零调试作弊通关验证与 15 分钟恐怖导演节拍/停电隔离实测报告。
```

### 第三批指令（P1 七天主线、AI、工作与 UI：WP-06 + WP-07 + WP-08 + WP-09）
```text
在 Batch 2 已验证通过的基础上，执行 Batch 3（WP-06、WP-07、WP-08、WP-09）：
1. 实现 js/gameplay/campaign.js（Day 1-7 完整剧情编排，把三阶段 Boss 与电瓶车逃亡平稳落到 Day 7，Day 4 选择影响后续）与 js/core/save-system.js（跨章节持久化存档、章节选择、自由夜班）。
2. 实现 js/npc/perception.js + enemy-fsm.js（统一 10 态 AI，整合王警卫进 npc-core，移除讲解师全知透视）+ relationships.js（6 组 NPC 自主互动），并按 1344㎡ 新图平衡火箭浣熊情报误差与救场冷却。
3. 实现 js/gameplay/tasks.js（12 种工作、距离自适应时限、最多 3 并发槽）与 js/gameplay/economy.js（统一辣条经济与休息室补给机）。
4. 实现 js/presentation/phone.js（6 应用夜班手机含 17 区实时平面图）、cctv.js（12 路 3 组监控+故障雪花+标点+分帧优化）与 hud.js（精简 HUD+沉浸模式）。
完成后验证 Day 1→Day 7 存档/读档连续性、敌人丢失视野后脱战搜索行为、12 项工作与 12 路监控全部正常。
```

### 第四批指令（P1 美术音频、联机、无尽与收口：WP-10 + WP-11 + WP-12 + WP-13）
```text
在 Batch 3 已验证通过的基础上，执行 Batch 4（WP-10、WP-11、WP-12、WP-13）：
1. 完善配音时长自动对齐（tools/voice-import.js + voice.js）、输出 docs/VOICE_PRIORITY.md、实现静默留白动态 BGM 与跨门声学衰减；补齐 NPC 平滑转向/开门/作业动画、第一人称手部持物动画（fp-hands.js）及中国社区超市写实促销/标识美术。
2. 补齐 js/net.js + tools/serve.js + tools/exe/server.go 全量房主权威同步（任务、电力、门、火箭、王警卫、恐怖事件、Boss 投掷物、监控标点、队友互递物资、30s 断线重连），保证 1P 与 2-4P 均无软锁。
3. 重构 js/gameplay/endless.js（100s 波次、40s 黑市+全队就绪跳过、5 种轮换目标、加班对赌、榜单记录）。
4. 瘦身 js/game.js 清理旧死代码，压测确认 Draw Calls<180、PointLight<=12、长时射击无 WebGL 内存泄漏；提交 tools/verify_v2.mjs 并运行全量静态+零调试作弊自然通关+双开联机验证，同步更新 README.md 与 docs/VERIFY.md。
```
