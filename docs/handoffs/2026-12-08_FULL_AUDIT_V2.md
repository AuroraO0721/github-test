# 《夜班 · 67超市》全量代码审核报告（供 Agent 执行）

**审核基线** 工作区 `main` 分支，HEAD = `8d607a9`，**含 15 个已修改文件 + 4 个未跟踪目录/文件（未提交）**
**审核日期** 2026-12-08
**审核方式** 全量通读 23,185 行源码 + Node 内存探针实测关键路径；**未启动游戏、未修改任何项目文件**
**结论** 旧审计 `2026-12-08_CODE_AUDIT.md` 的 3 个 P0 已全部修复，**但工作区存在未完成的重构（WP-00/01/03 半成品），引入 2 个新的 P0 与若干回归**。当前工作区**不可发布**。

---

## 0. 审核范围与验证方法

### 通读清单（全部 37 个 JS + 4 个 Go + HTML）

| 目录 | 文件（行数） |
| --- | --- |
| 根 | `index.html`(608) |
| `js/` | `game.js`(4103)、`world.js`(1686)、`npc-models.js`(1411)、`modes.js`(1120)、`audio.js`(1118)、`surface.js`(1008)、`weapons.js`(912)、`rocket.js`(852)、`npc-data.js`(802)、`net.js`(774)、`npc-core.js`(714)、`rocket-model.js`(688)、`failshow.js`(676)、`market-world.js`(557)、`voice.js`(563)、`market.js`(480)、`voice-data.js`(481)、`voice-import.js`(392)、`rocket-audio.js`(263)、`textures.js`(232)、`rocket-data.js`(217)、`market-data.js`(186)、`entities.js`(134)、`player-skins.js`(113)、`story.js`(78)、`opening.js`(46) |
| `js/core/`（新增，未跟踪） | `event-bus.js`(45)、`time-system.js`(100) |
| `js/world/`（新增，未跟踪） | `navigation.js`(135)、`lighting.js`(109)、`zone-batch.js`(46) |
| `tools/` | `serve.js`(289)、`verify_v2.mjs`(316)、`build_exe.ps1`、`dev_server.ps1` |
| `tools/exe/` | `main.go`(698)、`server.go`(687)、`webview2_windows.go`(546)、`cmd/pack/main.go`(712) |

### 已执行的检查与实测

| 检查 | 方法 | 结果 |
| --- | --- | --- |
| JS 语法 | 逐个 `node --check`，含 3 个新模块 | **37/37 通过** |
| 脚本加载顺序 | 核对 `index.html:575-606` 与 `git status` 新增文件 | 26 个 script 标签齐全，新模块已按依赖插入 |
| 灯光池契约 | 内存桩加载 `lighting.js`，模拟 `game.js` 全部赋值路径 | 通过（详见 B-01 的澄清） |
| 导航碰撞 | 加载 `navigation.js` + 真实 `market-data`/`rocket-data`，25 区域 / 9 walk 矩形 | 通过，点查询与线段查询均正确 |
| 区域覆盖 | 实测 `office`/`cashier`/`warehouse` 存在性与交互可达性 | 通过，交互范围内有 2000+ 合规站位 |
| 时钟换算 | 加载 `time-system.js`，跑 6000 帧 | 通过，三难度与 README 一致 |
| 联机时钟 | 7 组 `applyNetSnapshot` 边界用例 | 通过（发现 B-04 隐患） |
| 任务时序 | 核对 `PLAN` 全部 job 存在性与派发时序 | 通过，无死锁 |
| 污渍清理 | 静态比对 `complete()`/`fail()` | **发现 B-05** |

### 验证边界（务必知悉）

- **未启动游戏、未跑 HTTP 服务、未做双机联机实测**。所有结论来自源码通读 + 内存探针。
- 探针使用**最小 THREE 桩**，非真实 three.js r128。已额外核对 `three.min.js` 中 `Object3D` 确有 `this.userData={}`，排除桩造成的假阳性。
- Go 部分本次**未做** `go vet` / 竞态检测 / 编译（依赖上一轮审计结论）。
- 帧率、GPU 提交量等性能指标**未实测**。

---

## 1. P0 阻断级问题（必须先修）

### P0-01 [P0] 应急灯池容量不足，4/6 盏应急灯永远不亮

- **位置** `js/world/lighting.js:17`（`emergency = makeSlots(2)`）、`js/world.js:1551-1559`（`L.emg` 5 盏）、`js/world.js:1160`（`exitLight` 1 盏）
- **根因** 灯光池把硬件 `PointLight` 分成 `normal` 9 槽 + `emergency` 2 槽。但 `emergency` 通道注册了 **6 个灯源**（5 盏红色应急灯 + 1 盏安全出口灯）。`assign()` 只取 `candidates.slice(0, pool.length)`，即**永远只有得分最高的 2 盏能分配到真实光源**，其余 4 盏的 `node.intensity` 照常被 `game.js` 每帧写入，但没有任何 `PointLight` 消费它。
- **触发与影响** 猎杀/停电时（`G.hunt` 为真），`updateLights` 把 5 盏应急灯强度拉到 `1.7~2.4`，实际只有 2 盏发光。**仓库区域（`p[0] < -8.2` 的 3 盏）大概率全灭**，"猎杀时只剩缓慢脉动的应急红灯"这一核心恐怖演出失效，玩家在仓库里摸黑且看不到脉动红光。
- **实测依据** 探针打印 `场景真实 PointLight 数: 12`（9+2+1 burst），而 emergency 灯源数为 6。
- **最小修复** 二选一：① 把 `emergency` 槽位提到 6（总 PointLight 变 16，需确认未超 WebGL uniform 上限）；② 降低灯源数，把 5 盏 `L.emg` 合并为 2~3 个大范围光源，并让 `exitLight` 走 `normal` 通道。**推荐 ②**，保持总数 ≤ 12。
- **验收** `scene.traverse` 统计 `THREE.PointLight` ≤ 12；触发猎杀后仓库与卖场均可见脉动红光；`L.emg` 每盏 `node.intensity > 0` 时都能找到对应的真实光源。

### P0-02 [P0] 客机调用 `netSnapshot()` 后会永久拒收房主时钟

- **位置** `js/core/time-system.js:84-87`（`netSnapshot`）、`:88-98`（`applyNetSnapshot`）、`js/net.js:638`（房主发包）、`js/game.js:3484`（客机收包）
- **根因** `netSnapshot()` 执行 `++state.serverSeq`，`applyNetSnapshot()` 要求 `snap.serverSeq > state.serverSeq`。房主与客机**共用同一个 `state.serverSeq` 计数器**。当前 `net.js:638` 只在房主路径调用 `netSnapshot()`，因此默认不触发；但这是**靠调用方自觉维持的隐式契约**，没有任何保护。一旦客机侧任何代码调用 `netSnapshot()`（例如未来加客机上报、调试命令、或 `restore()` 后 `serverSeq` 被重置为 0 而房主序号已推进），客机会**永久拒绝**房主时钟同步。
- **触发与影响** 客机时钟停在旧值，`host.applyNetClock` 回退到 `minute` 字段（`game.js:3484` 的 else 分支）——所以**当前不会立刻崩**，但 `time.state.day/shiftPaused/taskFreeze` 全部失去同步，客机的班次冻结、任务冻结状态与房主不一致。
- **实测依据** 探针：客机 `netSnapshot()` 得 seq=1 后，收房主 seq=1 → `false`（被拒）。
- **最小修复** 把「发送序号」与「接收序号」拆成两个字段（如 `sendSeq` / `recvSeq`），`applyNetSnapshot` 只比较 `recvSeq`；并在 `applyNetSnapshot` 入口记录 `lastHostSeq` 供调试。
- **验收** 客机任意调用 `netSnapshot()` 10 次后，仍能正常接收房主递增序号；客机 `day`/`shiftMin`/`shiftPaused`/`taskFreeze` 与房主一致。

---

## 2. P1 功能与一致性问题

### P1-01 [P1] 8 个区域被重复注册，`isInZone` 与区域查询性能退化

- **位置** `js/game.js:66`、`js/rocket-data.js:189`、`js/market-data.js:25-34`
- **根因** `rocket-data.js:189` 已把 `NS.marketData.zones` 追加进 `MAP.zones`（此时 `MAP.zones` 已含 8 个新翼区域）。`game.js:66` 又执行 `NS.rocketData.MAP.zones.concat(MKT.zones)`，**二次追加**。
- **实测** 传入 nav 的 zones 共 **25 项，其中 8 项重复**（`fresh`/`frozen`/`service`/`cctv`/`backhall`/`lounge`/`office`/`unloading` 各 ×2）。去重后应为 17 项。
- **影响** 功能正确（`isInZone` 命中任一即返回 true），但 `isInZone` 每次线性遍历 25 项而非 17 项。该函数在 `inWarehouse()` 中被调用 15+ 处，且 `evaluateStoryTransitions` 每帧调用，**属于热路径**。
- **最小修复** `game.js:66` 改为直接传 `NS.rocketData.MAP.zones`，去掉 `.concat(MKT.zones)`。
- **验收** 传入 nav 的 zones 长度为 17，无重复 id；`NS.debug` 暴露 `nav.zoneCount()` 返回 17。

### P1-02 [P1] 应急灯与新翼灯被排除在「灭灯」机制外

- **位置** `js/game.js:2039-2046`（`L.ceil.forEach` + `G.dim[i]`）、`js/game.js:2440-2444`（`G.dim` 生成）
- **根因** `G.dim` 从 `[0,1,2,3]` 中随机取 2 个索引，原设计对应 4 盏卖场顶灯。重构后 `L.ceil` 变为 **12 项**（4 卖场 + 8 新翼，`market-world.js:201` push）。前 4 项恰好仍是卖场灯，索引未错位，因此**不崩溃**；但 `G.dim` 只可能灭掉前 4 盏，新翼 8 盏永远不会被"固定灭灯"。
- **影响** Stage 2+ 的"卖场固定灭掉两盏留一片暗区"仍生效，但**新翼永远全亮**，与设计意图（按区域制造暗区）不符。属设计遗留，非崩溃。
- **最小修复** 明确语义：`G.dim` 只作用于卖场灯（保持现状并加注释），或改为按 `userData.mkt` 区分，让新翼也参与随机灭灯。
- **验收** Stage 2 触发后，被灭的灯全部位于卖场；或新翼也按预期比例变暗（取决于选定方案）。

### P1-03 [P1] 清洁任务超时失败后污渍永久残留（旧审计 P2-08 未修完）

- **位置** `js/market.js:188-201`（`fail`）、`js/market.js:176-187`（`complete`）
- **根因** `complete()` 已正确写入 `spills[j.to]=false; fx.setSpill(j.to,false)`（**旧审计 P2-08 的"完成后仍可见"已修**）。但 `fail()` **完全不清理污渍**。
- **触发与影响** 清理生鲜/冷冻区任务超时（`sec + 15` 宽限后），污渍视觉与逻辑值都留在 `true`。任务状态变为 `failed` 可被重新派发，重派时 `assign` 再次 `setSpill(true)`，视觉无变化，玩家仍可完成——**单局内可接受**。但 `spills` 会被 `snapshot()` 序列化，**读档后污渍重现**，且玩家看到"任务已失败但地上还是脏的"。
- **最小修复** `fail()` 中对 `j.kind === 'clean'` 同样执行 `spills[j.to]=false; fx.setSpill(j.to,false)`。
- **验收** 清洁任务超时后污渍立即消失；立即存档再读档，污渍保持消失。

### P1-04 [P1] `paid` 集合无限增长并被序列化进存档

- **位置** `js/market.js:13`（`var paid = new Set()`）、`:65-66`（`earn` 写入）、`:391`（snapshot 序列化）
- **根因** 每次派单生成唯一 `txId`（`work:<id>:<assigned>`），`earn()` 把它加入 `paid` 以防重复发奖。`paid` **从不清理**，且 `snapshot()` 执行 `paid: Array.from(paid)` 全量写入，`restore()` 全量读回。
- **影响** 长局（尤其无尽模式跨多波）下，`paid` 与存档体积线性增长。sessionStorage 有 ~5MB 上限，长局可能写入失败；`restore` 时构造大 Set 也有一次性开销。**当前规模下不会立刻出问题**，但属于明确的内存/存储泄漏路径。
- **最小修复** 只保留"仍可能被重复结算"的 txId（例如仅保留当前 active 任务的 txId + 最近 N 条），或在换局/重置时 `paid.clear()`（注意 `reset` 路径）。
- **验收** 连续完成 200 单后，`snapshot()` 序列化体积增长 < 5%；`sessionStorage.setItem` 不抛异常。

### P1-05 [P1] `findPath` 在图未初始化时静默返回空路径

- **位置** `js/world/navigation.js:90-113`、`js/game.js:2749`（`nav.setGraph`）
- **根因** `findPath` 依赖 `setGraph()` 注入的 `evaluateEdge`。若 `findPath` 在 `setGraph` 之前被调用，会走到 `adjacency[node].forEach` → `evaluateEdge(...)`，此时 `evaluateEdge` 为 `undefined`，**直接抛 TypeError**。探针实测：`setGraph(nodes, edges, undefined)` 后调用 `findPath` → `TypeError: evaluateEdge is not a function`。
- **当前风险** `game.js:2749` 在模块顶层同步调用 `setGraph`，早于任何 `findPath` 调用，**当前不会触发**。但 `nav` 是全局单例（`NS.nav`），任何未来在 `buildWorld` 期间触发的 NPC 寻路都会崩。
- **最小修复** `findPath` 入口加 `if (typeof evaluateEdge !== 'function') return [];`，或 `setGraph` 提供默认 `canPass = () => true`。
- **验收** 未调用 `setGraph` 时 `findPath` 返回 `[]` 且不抛异常。

---

## 3. P2 工程与边界问题

### P2-01 [P2] `Object.hasOwn` 需要较新浏览器/WebView2

- **位置** `js/core/time-system.js:21`
- **根因** `Object.hasOwn` 是 ES2022 API。旧版 Chromium 内核的 WebView2 会抛 `TypeError: Object.hasOwn is not a function`，且该调用在 `tick()` 内（每帧），**一旦不支持即整局不可玩**。
- **最小修复** 改为 `Object.prototype.hasOwnProperty.call(config, difficulty)`。
- **验收** 在目标最低 WebView2 版本上启动游戏无报错。

### P2-02 [P2] `G.dim` 索引语义依赖「卖场灯必须排在前 4 位」

- **位置** `js/game.js:2039-2046`、`js/world.js:1522-1525`、`js/market-world.js:201`
- **根因** `L.ceil` 由 `world.js` 先 push 4 盏卖场灯，`buildMarket` 再 push 8 盏新翼灯。`game.js` 用 `G.dim[i]` 与 `W.panels[i]` 按索引对应，**完全依赖 push 顺序**。若将来调整 `buildMarket` 调用时机或插入其他灯，索引会静默错位（不报错，但灭错灯）。
- **最小修复** 给卖场灯打 `userData.sales = true`，`G.dim` 只对带该标记的灯生效；或改用 `userData.key` 命名索引。
- **验收** 调整 `L.ceil` 顺序后，灭灯仍只作用于卖场灯。

### P2-03 [P2] `renderShop` 用 `innerHTML` 拼接商品文案

- **位置** `js/modes.js:794-800`
- **根因** 商品名/描述来自 `js/story.js` 的静态配置，**当前无注入风险**（非玩家输入）。但与已修复的昵称/皮肤 XSS（旧审计 P1-05）风格不一致，未来若商品配置改为可远程下发即成漏洞。
- **最小修复** 与 `showAwards` 一致，改用 `createElement` + `textContent`。
- **验收** 商品名含 `<b>` 等标记时按原文显示。

### P2-04 [P2] `readLobbyInputs` / 昵称长度与字符校验

- **位置** `js/net.js`（大厅输入读取）
- **说明** 本次未发现昵称长度上限校验。昵称已用 `textContent` 渲染（旧审计 P1-05 已修），无 XSS；但超长昵称会撑破 HUD 布局。属体验问题，优先级低。

---

## 4. 旧审计问题修复状态核对

| 旧编号 | 问题 | 当前状态 |
| --- | --- | --- |
| P0-01 | 检查点恢复后模式保持未启动 | ✅ **已修** — `snapshot()` 已含 `mode`/`weapons`/`time`（`game.js:3300-3301,3274`），`applyCheckpoint` 在 `c.mode.active` 时调 `modes.restore` |
| P0-02 | 旧 NPC 时间表移除仍需击败的 Boss | ✅ **已修** — `modeOwned` 生命周期标记（`modes.js:250`、`npc-core.js` 跳过） |
| P0-03 | 房主撤离成功客机收不到结算 | ✅ **已修** — `snapshot()` 含 `finished`，`applySnapshot` 调 `finishEscape()`（`modes.js:1075,1116`） |
| P1-05 | 昵称/皮肤当 HTML 渲染 | ✅ **已修** — `showAwards` 改 `textContent`（`modes.js:683-695`） |
| P1-08 | 结算重开串入上一局状态 | ✅ **已修** — `restartShift` 改为整页重载；`replayShift` 走 `startFreshRun` → `applyCheckpoint(freshRun)` → `modes.start()`，顺序正确 |
| P1-10 | 电驴读取失效按键表 | ✅ **已修** — 改为 `host.getKeys()` 实时读取（`modes.js:575`） |
| P1-12 | 动态 WebGL 资源累积 | ✅ **已修** — `weapons.reset()` 补 `flashT`/`muzzleFlash`/`muzzleLight` 清理（`weapons.js:845-848`） |
| P2-01 | 切枪凭空补弹 | ✅ **已修** — `switchWeapon` 用 `ammo ? Math.min(curMagMax(), ammo.mag) : ...`，保留 0（`weapons.js:501`） |
| P2-02 | 可选皮肤图片致骑手渲染错误 | ✅ **已修** — `player-skins.js` 复用 `loadHero`（见 `8d607a9` 改动） |
| P2-08 | 清理成功后污渍仍可见 | ⚠️ **部分修复** — `complete()` 已清理，**`fail()` 未清理**（见 P1-03） |
| P1-01/02/03/04/06/07/09/11 | 联机权威、重连、救援、房间边界、分片、解析、出生点、黑市暂停 | 未在本次改动范围内，**沿用旧审计结论，未复核** |
| P2-03/04/05/06/07/09 | 监控提交量、发布标签、冒烟、残留导出、配音底噪、定向转发 | 未在本次改动范围内，**沿用旧审计结论，未复核** |

---

## 5. 工作区未提交状态（发布前必须处理）

`git status` 显示 **15 个已修改文件 + 4 个未跟踪路径**：

```
 M index.html  M js/game.js  M js/modes.js  M js/net.js  M js/market.js
 M js/market-world.js  M js/npc-core.js  M js/story.js  M js/weapons.js  M js/world.js
 M README.md  M docs/VERIFY.md  M tools/serve.js  M tools/exe/main.go  M tools/exe/cmd/pack/main.go
?? js/core/   ?? js/world/   ?? tools/verify_v2.mjs   ?? docs/handoffs/
```

**关键风险**：`js/core/`、`js/world/` 下的 5 个新模块**从未被 git 跟踪**。若此刻打 tag 发布或 CI 构建，克隆仓库里**不会有这些文件**，`index.html:576-584` 的 script 标签会 404 → **游戏白屏**。

同时 `tools/serve.js` 与 `tools/exe/cmd/pack/main.go` 的白名单已按 WP-00 放开子目录（需确认与 EXE 打包一致），但**打包产物 `tools/exe/assets.zip` 与 `夜班.exe` 仍是旧内容**（`夜班.exe` 修改时间 12-08 13:20，早于本轮 JS 改动）。

**建议**：提交前先 `git add js/core js/world tools/verify_v2.mjs`，并重新执行 `tools\打包EXE.bat`。

---

## 6. 修复优先级

| 顺序 | 任务 | 完成判据 |
| ---: | --- | --- |
| 1 | **修 P0-01 应急灯池** | 猎杀时仓库可见脉动红光；PointLight ≤ 12 |
| 2 | **修 P0-02 时钟序号分离** | 客机任意调 `netSnapshot()` 后仍能同步房主时钟 |
| 3 | **提交新模块到 git** | `git ls-files js/core js/world` 有输出；干净克隆能启动 |
| 4 | 修 P1-01 区域去重 | nav zones 长度 17 |
| 5 | 修 P1-03 / P1-04 / P1-05 | 污渍失败即清；`paid` 有上限；`findPath` 有兜底 |
| 6 | 修 P2-01 `Object.hasOwn` | 旧 WebView2 可启动 |

---

## 7. 给 Agent 的执行注意事项

1. **不要动 `8d607a9` 已修复的联机与资源安全项**：保留 `modeOwned` 标记、`dispose()` 回收、昵称 `textContent`、WS 角色白名单与 64KB 上限。
2. **`js/game.js` 是 4103 行的单文件**，多 Agent 并发改动极易冲突。建议按文件分工，同一文件串行修改。
3. **本轮改动是 WP-00/01/03 的半成品**（对应 `docs/handoffs/2026-12-08_REFACTOR_WORKLIST_V2.md`）。WP-01 的「移除 42 秒强追 / 16 秒强 Boss」已完成，但 `evaluateStoryTransitions` 仍是 `day !== 1` 硬编码、只支持 Day 1，与 WP-06 的 7 天设计尚未打通。
4. **任何新增 WebSocket 消息类型**，必须同时写入 `tools/serve.js` 与 `tools/exe/server.go` 的角色白名单。
5. **验证边界**：本报告未启动游戏。修复后必须实际运行 `tools\启动网页调试.bat` 做冒烟，并跑 `tools/verify_v2.mjs`；Go 改动需 `go vet ./...`。
