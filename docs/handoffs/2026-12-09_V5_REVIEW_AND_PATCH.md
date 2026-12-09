# 2026-12-09 · V5.0 分支审查 + 体验补丁（7 条）

> 对应分支 `feat/v5-market-map-experience`（已由 PR #6 合入 main，tag `v5.0`）。
> 本文件记录：对这次云端推送的审查结论、本轮 7 条体验补丁的落点，以及留给下一刀的老账。

---

## 一、对云端新分支的审查

**总体结论：可以合、已经合，方向与 `AGENTS.md` 一致，工程底子比上一刀更稳。** 具体确认过的点：

| 项目 | 结论 |
| --- | --- |
| 地图数据单一来源 | ✅ 语义数据全进 `js/market-data.js`，`js/market-world.js` 删除；全仓再无 `market-world` 代码引用（只剩历史文档） |
| 地图自校验 | ✅ `tools/check_map.mjs` 独立跑通：165 路点 / 217 边 / 21 区域 / 126 碰撞体，从 0 号路点全可达 |
| 分区刷怪 | ✅ `pickSpawn` 全读 `M.spawns` + `taken` 互斥，不再写死坐标 |
| 桌面壳 | ✅ `tools/exe/main.go` 自检改用 `NS.debug.HIDE_SPOTS` 对象签名，不再传 `'locker'` 字符串 |
| 验证脚本 | ✅ 并发对话按对话 ID 去重、Boss 战站位真的推到 2.4m、无头浏览器丢指针锁定后补 `running()` |
| 文档 | ✅ `docs/VERIFY.md` 记的是实测输出（含成品 sha256、烟测 six checks），可信 |

### 审查发现（3 条，均未在本次改动中回退）

1. **第四幕 Boss 场地坐标是老账（P1，已记进 AGENTS 待办）**
   `M.spots.bossStand [2.4, 1.5]`、`M.bossArena { x: 0, z: 1.5 }`、`M.spots.food [0, 1.5]` 仍指向 V5 之前「67餐厅」的位置。
   新地图里那是促销广场，餐厅已经搬到 `x 9.5–20.8 / z 9.3–15.8`。所以「67餐厅领域展开」实际在卖场中央展开，
   小丑也会走到促销堆头（玩家眼里就是「冰柜旁边」）。本次只把**开场派活站位**改到收银区，场地本身没动，等拍板。
2. **收银台四件交互挤在 0.9m 内**：收银机、收银台监控小屏、收音机、柜台上的辣条。旧判分 `ang*2 + dist*0.3`
   让「近了 20cm 的监控小屏」压过收银机——这就是「交互判定偏」的另一个真凶。本次给收银机 `prio 1` 并把小屏的判定范围收紧。
3. **`jarvis_rebel` 的 deadline 压线**：`at 88 / deadline 104`。实测七段收尾 104s / 104s / 106.4s，
   四次里有一次 `iron_tease` 稍晚就整段被跳过（验证脚本会红）。建议放宽到 110s 或去掉 `after: ['iron_tease']`。

---

## 二、本轮 7 条补丁

### 1. 火箭浣熊那条指引关不掉 / 按 P 像没绑定
- `js/onboarding.js`：提示条尾部新增两个常驻出口——「**P** 跳过」（跳掉当前这一条）和「**✕** 全部」（一次收掉整条带班），都能直接点。
  `KeyP` 调 `skipOne()`：有当前条就跳当前条，没有就收整条；`skipStep()` 也挂进了对外 API。
- 火箭那条的判定半径 3.2m → 5.5m、超时 70s → 45s，玩家不去找也会自己让位给下一步。
- `index.html` 底部按键条补上 `P 跳过带班`。

### 2. 对话没有说话人 / 对话是全局的
- `js/game.js`：新增 `SPEAK` 表（13 个角色的名字 + 辨识色），`sub(text, creep, dur, char)` 渲染
  `<span class="sp">名字</span><span class="tx">台词</span>`；系统提示、环境旁白不带名字。
- `js/voice.js`：`say()` 把 `char` 一路带到字幕；**只在说话人 12m 内出字幕**，电话 / 对讲机 / 广播喇叭不受距离限制；
  玩家走远后字幕自动收掉（新 `host.subClear()`）。

### 3. 交互判定小、提示偏
- `js/game.js` `findTarget()`：判定半径 ×1.45、视角 ×1.9；**贴身 1.6m 内不看朝向**；单项可用 `rangeMul` / `angleMul` 覆盖。
- 新增**交互点浮标**：`INT` 里有位置的交互项在 9.5m 内点亮一个 3D Sprite 圆环（近亮远暗、随距离缩放、被墙自然遮挡），
  玩家一定范围内就能看见「哪儿能按 E」，走近才出按钮提示。
- 收银机 `prio 1`；收银台小监视器 `rangeMul 0.72 / angleMul 0.72` 并把标签改成「查看收银台监控小屏」，
  监控室那台改叫「查看监控（全店 8 路）」。

### 4. 第一次开手电卡顿
- 根因：`L.flash.castShadow` 从 `false` 翻 `true` 时，所有材质要重编带阴影的 shader + 新建 512² 阴影贴图。
- `js/game.js`：开场菜单前 `warmUpFlashShadow()` 用「亮度 0.00001 + 强制出一帧阴影」把程序和贴图备好；
  之后 `castShadow` **恒定 true**，每帧只切 `L.flash.shadow.autoUpdate`（关手电时停掉阴影这一趟）。切换过程不碰任何 shader。

### 5. 受伤没特效
- `js/game.js` `hurtFX(amount, fromX, fromZ)`：红色边缘压暗（按伤害量分级）+ 受击方向楔形（`rotate` 到攻击者方向）
  + 血条脉冲（`#hp-hud.hurt`）+ 一记 `A.thud()`。
- `js/modes.js` 的 `damagePlayer()` 统一调用 `host.hurt(...)`（攻击者位置能取到就转方向）；
  `js/net.js` 的 `hurt` 消息补 `amount` 字段，客机也看得见自己挨打。

### 6. 小丑刷在冰柜旁边
- `js/market-data.js` 新增 `M.spots.dispatchStand [-14.6, 11.6]`（收银台 r1 / r2 之间，`zoneAt` 验证落在 `cashier`）。
- `js/npc-data.js` 的 `dispatch` 行动改走这个站位；`bossStand`（Boss 战）保持不动。

---

## 三、验证

详见 `docs/VERIFY.md` 的「2026-12-09 晚 V5.0 体验补丁」：`check_map` 通过；默认 / 干活 / 终局三个浏览器场景退出码 0；
开场导演 4 跑 3 过（未过的那次是上面第 3 条老账）。补丁行为另有一次性 CDP 实测（跳过、名牌、距离字幕、受伤、浮标、手电、站位）。

## 四、留给下一刀

- Boss 场地 / 领域坐标是否挪进 67餐厅（或把文案改成促销广场）。
- `jarvis_rebel` deadline 放宽到 110s。
- 交互浮标现在是每个交互项一份 `SpriteMaterial`（可见时 ~13 个 draw call），后续要省可以换 `InstancedMesh`。
