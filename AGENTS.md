# 《夜班 · 67超市》AI 协作者固定交接规则

> 任何新开会话直接遵守本文件，无需让用户重复交代背景；完成阶段性改动后顺手更新底部的「当前进度」。

## 1. 项目唯一方向
- **只做奇异搞笑动作派对**（5 幕主线 + 无尽黑市 + 1–4 人 LAN/Radmin 联机），**已彻底弃用老版便利店阴间心理恐怖线**。
- 详细剧情与玩法大纲见 `docs/GAME_DESIGN_OUTLINE.md`（人读排版版：`docs/夜班67超市_剧情与玩法大纲.html`）。

## 2. 开发铁律（禁止回退）
1. **统一 100 心态值（HP）**：所有怪物/追兵/王警卫攻击必须走 `NS.modes.damagePlayer()` 扣血与击退，禁止跳过血条直接秒杀处决（HP 归零才触发倒地/失败演出）。
2. **禁止复活老恐怖残留**：禁止重新启用 `dread` 恶意度升级、自动老版猎杀、CCTV 禁区跳脸、招财猫盯人、卫生间鬼敲门/镜子延迟、老版 5 口吃面、旧办公桌结算工资冲突。
3. **统一设定**：唯一货币为「棍母辣条」；钢铁侠的叛逆 AI 助手统一名为 **贾基巴**（后续替换遗留的“贾维斯”）。
4. **工程红线**：修改 JS 后必须跑 `node tools/verify_v2.mjs`；改地图数据后必须跑 `node tools/check_map.mjs`；新增 WebSocket 消息须同步 `tools/serve.js` 和 `tools/exe/server.go`；重打桌面版执行 `tools/build_exe.ps1`。
5. **不许造第二套系统**：时钟只有 `NS.time`、血量只有 `NS.modes.state().hp`、货币只有 `NS.market.wallet()`、事件总线只有 `NS.bus`、剧情状态机只有 `NS.modes`。新功能只读它们，不另起一份。
6. **压迫感不许走捷径**：`js/tension.js` 只出声不出人、只在玩家视线外发声；禁止无预警秒杀、频繁强制跳脸、全屏闪烁、无条件透视追踪。

## 3. 当前进度卡
- **已完成**：
  - ✅ 合入 PR #3（`opt/map-loop-minimap`：删后区通道穿模黑板、贯通后门成环、HUD 小地图、分区刷怪、围笼补灯）
  - ✅ 落地 V0.1 总大纲（`docs/GAME_DESIGN_OUTLINE.md` 与离线 HTML 版）
  - ✅ **第一刀（断根止血）**：切断老恐怖残留、统一 NPC/王警卫伤害走 100 HP、修复 Boss P2 领域文案被旧吃面文案覆盖、屏蔽旧办公室结算工资冲突
  - ✅ **第二刀（分支 `feat/player-experience-m4`，3 个提交）**：
    - 开场导演 `js/director.js`（现实时间 + 剧情状态 + 条件事件排七段登场）、可交互入职教学 `js/onboarding.js`、动态任务时限
    - 压迫层 `js/tension.js`（视线外轮椅/脚步/门轴/闷响/走调广播，带声像与遮挡）、M870 前后音乐/灯光/压迫层三重反差
    - 第一人称武器反馈（镜头后坐、空仓击发、换弹提示、弹药面板不再自毁）
    - 全仓文档「贾维斯 → 贾基巴」（保留 `iron_jarvis_*` 语音 ID 与兼容路径）
  - ✅ **第三刀（已合入 PR #4 / #5）**：
    - 修掉开场导演被 NPC 闲聊整段饿死的门槛（`activeConvs` 改按对话计数、`voiceBusy` 只看 main 声道），连续三遍实测七段全演完
    - NPC 受击抽动（`js/npc-models.js` 姿态叠加 + `js/npc-core.js` 命中记账 + `js/net.js` 客机同步），并加了自动化检查
    - 验证脚本补齐：倒地救援双向真实按 E、围笼内武器台无法直连路点时改成像真人一样凑近、七段全部要求演完且不许跳过
    - `tools/shots.mjs`：从正常入口逐段截图到 `docs/shots/r2_*.jpg`
    - 桌面版已在本机验证：`tools/build_exe.ps1` 退出码 0（`夜班.exe` 17.34 MB），`夜班.exe --smoke-test` 退出码 0、六项自检全过
  - ✅ **第五刀第一部分（已合入 PR #6，发布 `v5.0`）**：地图重做成约 1,344 m²（42 × 32 m）单体超市
    - 语义数据全部收进 `js/market-data.js`，`js/market-world.js` 删除，区域 / 路点 / 边 / 货架站位 / 任务点位都由这份数据派生
    - `js/modes.js` 的 `zoneKey` / `pickSpawn` 硬编码坐标已改读地图数据（原「第四刀」），同一批敌人用 `taken` 互斥不叠在一起
    - 新增 `tools/check_map.mjs` 独立校验：165 路点、217 条边、21 个区域、126 个碰撞体，连通性与站位全过
    - 冷冻 / 生鲜那排岛柜重新排间距并补两条横向导航边，四个货架的站位都对齐到已有路点行
    - 修掉验证脚本三个问题：并发对话按人计数（应为按对话 ID 去重）、Boss 战只把玩家往里拉不往外推导致远距离空枪、无头浏览器丢指针锁定后长等待假超时
    - 修掉 `tools/exe/main.go` 桌面自检仍用 V5 之前 `hideIn(kind, idx)` 签名的回归（本机与 v5.0 发布成品 `--smoke-test` 均退出码 0、六项全过）
    - 五个场景 + 地图校验全部退出码 0；终局连跑两遍均通过
- **下一刀待办（按用户指令再开）**：
  - 🔜 V5 第二部分：新手引导的目标 HUD / 小地图目标与可走路线 / 区域横幅 / 大地图 / 逐级提示 / 帮助页回看
  - 🔜 V5 第三部分：NPC 统一身份与态度状态机，替换 `js/game.js` 里写死的 `MM_HOSTILE` 名单
  - 🔜 V5 第四部分：带攻击者身份、伤害类型、方向与护甲的完整受击反馈链
  - 🔜 V5 第五部分：每个主要玩家动作的反馈闭环与提示优先级统一
  - 🔜 第三刀剩余：堆头与价签促销海报、字幕与任务提示的视觉层级、音效混音与语音冲突、敌人丢失目标后的搜索打磨
  - 🔜 已知数值问题：Boss 贴脸三枪就倒（M870 一次 8 颗 × 24 伤害 vs 420 血），三阶段形同虚设
  - 🔜 清理 `js/game.js` 里旧恐怖线的死表（`OUT` / `WANDER_SPOTS` / `FIFTH_SPOTS` 及走不到的 `spawnWander` / `updateFifth` / `onStage` / `updateDread`）
  - 🔜 可选：用 `.glb` 模型替换方块建模，或按大纲另开 Godot 4 垂直切片

## 4. 验证入口
```powershell
node tools/serve.js 8000                                   # 先起开发服务
node tools/check_map.mjs                                   # 地图连通性、站位与分区校验（不需要起服务）
$env:NS_VERIFY_ORIGIN='http://127.0.0.1:8000'; node tools/verify_v2.mjs            # 默认：开场 + 压迫层 + 熄灯 + 武器面板
$env:NS_VERIFY_DIRECTOR='1'; node tools/verify_v2.mjs      # 开场两分钟七段登场
$env:NS_VERIFY_WORK='1';     node tools/verify_v2.mjs      # 键盘干活 + 汇报 + Boss + 黑市 + 双人联机
$env:NS_VERIFY_ENDGAME='1';  node tools/verify_v2.mjs      # 躲敌取枪 + 三阶段 Boss + 电驴逃亡 + 重开/检查点 + 倒地救援
$env:NS_VERIFY_IDLE='1';     node tools/verify_v2.mjs      # 待机 120 秒不推进剧情
```
默认场景与四个带开关的场景互斥，一次只能开一个。实际结果见 `docs/VERIFY.md`。
