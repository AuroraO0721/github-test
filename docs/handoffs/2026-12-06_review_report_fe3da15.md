# 《夜班 · 24H 便利店》改动审阅报告（`commit fe3da15`）

> **审阅对象**：`f:\Projects\github-test`（commit `fe3da15a`，基于对话 `33002845-5931-4a5c-b9a2-438f222698eb` 的 4 套提示词 [nightshift_redesign_and_prompts.md](file:///C:/Users/linzi/.gemini/antigravity/brain/33002845-5931-4a5c-b9a2-438f222698eb/nightshift_redesign_and_prompts.md)）
> **审阅结论**：**不通过（需定向返工）**。整体框架和大部分玩法创意已搭好且零 JS 启动报错，但存在 **8 个 P0 级核心缺陷**与 **10 个 P1 级功能漏洞**——包括红灯猎杀实体穿错衣服变矮个路人且僵直平移、躲藏门缝遮罩 100% 不透明全瞎、电子钟乱码从未显示、3 页日记仍互相覆盖错位、仓库方管补面完全漏修。

---

## 一、四套 Prompt 逐项验收总表

| 模块 | 验收状态 | 做得好的地方 | 致命漏修 / 翻车项 |
|---|---|---|---|
| **Prompt 1：13 项基础 Bug 修复** | **部分通过** | 假人真实背转+5s转回、心跳单链调度、`SCRIPT` 排序与 `?t=` 跳指针、守则同步、寄存单随门旋转、真结局防绕过、自动门防夹人、`LOOKS` 浅拷贝、旧 `setTimeout` 迁入 `schedule()` 均已落实 | 1. **`Batch.beam()` 补 6 面完全漏修**（P0）<br>2. **拖拽 `dragMoved` 永远为 0**，松手仍强锁鼠标（P0）<br>3. `startHunt` 复用 `G.blackout` 引发新串台（P0）<br>4. Esc 锁定态仍直接叠出暂停、`spawnIt` 仍未清旧实体（P1） |
| **Prompt 2：去 UI 环境恶意度** | **部分通过** | `#notice` 彻底移除、`#keys` 20s 淡出、`G.dread` 0~100 状态机与时间底线、招财猫扭头+回头顿拍、暗区熄灯、安全出口变红、FOV 收窄、实机 Stage 3 红光氛围出色 | 1. **电子钟错闪（`03:33`/`别回头`）根本没渲染**（P0）<br>2. **Stage 3 “暴风雨前死寂”未调 `setAmbLevel`** 且压缩机 LFO 没关导致假静音（P1）<br>3. `omen()` 引用不存在字段 `G.microOn`、漏用 `omenCD`、`#grain` 调反（P1） |
| **Prompt 3：红灯猎杀与躲藏处决** | **未通过** | 43 节点路点图基本连通、红灯应急灯预创建免卡顿、Shift 冲刺体力系统、3D 处决到 `#dead` 流程能跑通 | 1. **猎杀实体传错参数名，变成穿普通外套/长头发/无红眼/无巨口的 1.72m 路人，且没调 `walkHuman` 僵直平移**（P0）<br>2. **`openDoorsNear` 把 `Vector3` 当数组读出 `NaN`，永远推不开门**（P0）<br>3. **躲藏 `#slit` 底层全不透明，躲进去 100% 全瞎，且没转朝向、不能按 `T` 关手电**（P0）<br>4. **`drag` 抓躲藏玩家直接直线穿墙飞过去**（P0）<br>5. 存档点把聊天记录塞进 URL Query 有截断风险（P1） |
| **Prompt 4：《米塔》灵魂 5 大升级** | **部分通过** | 00:00–01:30 关东煮/微波炉顾客+怀旧电台、伪造待办（实机确认生效）、偷窥式假店长、03:30 历史消息篡改、守则逐字渗血（实机确认 8/9 条生效）、无脸顾客俯身呼吸+歪头、仓库假人 `01~04` 吊牌与第五具换姿势 | 1. **3 页日记仍共用 1 个 Mesh，未捡第 1 页时剧情提示与纸的位置完全错位**（P0）<br>2. **守则第七条“别再数”与 03:59 软节点卡死冲突**（P1）<br>3. **第五具 `isLookingAt` 无货架遮挡检测，隔两排货架误触发**（P1）<br>4. 拖地倒影脚印坐标公式写错且用裸 `setInterval`（P1） |

---

## 二、P0 致命缺陷清单（必须修复才能玩）

### P0-1：猎杀实体 `G.hunter` 传错参数名 → 退化成普通路人，且无走路动画

- **位置**：[game.js](file:///f:/Projects/github-test/js/game.js#L2572), [game.js](file:///f:/Projects/github-test/js/game.js#L2626-L2637), [entities.js](file:///f:/Projects/github-test/js/entities.js#L30-L156)
- **源码问题**：
  ```js
  // game.js:2572（全是不存在的字段名！）
  var h = NS.makeHuman({ tall: 2.15, scale: 1.22, skin: 0x9c9a94, cloth: 0x17181a, noFace: true, eyeColor: 0xff1a12 });
  ```
  `NS.makeHuman` 实际读取的是 `height`、`coat`、`pants`、`face: false`、`eyes: true`、`mouth: true`、`teeth: true`、`hunch`、`thin`、`armLen`、`fingers`、`glow`。
  结果：
  1. 身高退化为 `1.72m`（与玩家平视，毫无压迫感）；
  2. 穿着默认蓝灰外套（`0x2b3442`），长出了普通顾客的方头短发、黑色方块眼和普通小嘴；
  3. 没传 `eyes: true`，惨红发光眼完全没生成；
  4. 没传 `mouth: true, teeth: true`，`h.mouth === null`，导致第 2580 行和 3D 处决第 2734 行的“张开血盆大口”全部哑火；
  5. `moveAlong()` 与 `updateHunt()` **从未调用 `NS.walkHuman(H.h, dt, speed)`**，猎杀实体追人时双腿僵直平移滑行。
- **修复方向**：复用 `IT_LOOK`（浅拷贝后覆盖 `eyeColor: 0xff1a12, glow: 0x220c0c, height: 2.2`），并在 `moveAlong()` 与直线追击分支中调用 `NS.walkHuman(H.h, dt, speed)`、停顿时调用 `NS.idleHuman(H.h, dt)`。

---

### P0-2：躲藏门缝遮罩 `#slit` 100% 不透明全瞎 + 进柜没转朝向 + 柜内不能关手电

- **位置**：[index.html](file:///f:/Projects/github-test/index.html#L101-L109), [game.js](file:///f:/Projects/github-test/js/game.js#L2465-L2489), [game.js](file:///f:/Projects/github-test/js/game.js#L2940)
- **实机截图证据（躲进储物柜实拍，3D 画面 0% 可见）**：

![躲进储物柜实机截图：#slit.locker 底层不透明渐变彻底遮死 3D 画面](C:/Users/linzi/.gemini/antigravity/brain/c591e6f0-b86b-4d60-9d1b-34ffa283b2eb/browser_evidence/34040657-ca5e-484d-8c4d-c5fe99277e12/final_step_35.png)

- **三重根因**：
  1. **CSS 图层写反**：`#slit.locker` 和 `#slit.stall` 最底层的 `radial-gradient(...)` 是完全不透明实色（`#1b2128 → #040506`）。CSS 多层 `background` 是叠加而非镂空，上层的 `transparent` 只会透出底层黑灰渐变，完全挡死下方 WebGL Canvas。
  2. **进柜未转向门外**：`hideIn()` 传玩家进入储物柜（东墙朝西）或隔间（北侧朝南）后，没有设置 `P.yaw`（储物柜应设为 `Math.PI / 2` 朝 `-x`，隔间应设为 `Math.PI` 朝 `+z`）和 `P.pitch = 0`，且 `mousemove` 锁死了视角——即使挖通门缝，玩家也可能正脸贴着柜子背板。
  3. **躲藏中禁用了 `T` 键关手电**：`game.js:2940` 在 `KeyT` 判断之前直接 `if (G.hide) { ... return; }`，玩家如果带着手电躲进去就再也关不掉。
- **修复方向**：
  - 用左实色 + 中间真 `transparent` 竖缝 + 右实色（或 `clip-path` / `mask-image`）真正挖出门缝和百叶孔；
  - `hideIn()` 强制设置 `P.yaw` 朝向门外、允许在躲藏时小范围微转视角（如 `±0.28 rad`）且允许按 `T` 开关手电；
  - 躲藏时如果开着手电筒（而非只在钻柜瞬间），且猎杀实体经过附近看到光，应判定暴露并拉门抓人。

---

### P0-3：猎杀实体 `openDoorsNear(H)` 永远推不开门，且 `drag` 抓躲藏玩家直接穿墙

- **位置**：[game.js](file:///f:/Projects/github-test/js/game.js#L2621-L2625), [game.js](file:///f:/Projects/github-test/js/game.js#L2654-L2668)
- **源码实锤**：
  1. `openDoorsNear` 把 `THREE.Vector3` 当数组下标读取：`p[0]`、`p[1]` 均为 `undefined`，`Math.sqrt(NaN) < 1.6` 永远为 `false`。后仓门关着时，实体直接穿门而过、门纹丝不动。应改为 `p.x` 和 `p.z`。
  2. `H.state === 'drag'`（第 2656、2661 行）设置了 `H.cur = WIDX[H.dragTo]; H.path = [];` 后，紧接着写 `if (H.path.length === 0) H.path = [H.cur];`——**完全绕过了 `findPath()`**！数学验证确认从仓库/卖场直线到 `vl`/`w2` 穿过墙体与货架，实体直接穿墙飞来抓人。应改为 `H.path = findPath(nearestNode(pos.x, pos.z), H.cur)`。
  3. 路点图检查脚本实测：全部 43 节点 51 条边连通性正常，但当**后仓门打开**（`W.backDoor.open = true`）时，边 `v1-v5`（`[-5.5,-6.7] → [-7.2,-7.5]`）与门板打开碰撞体 `W.backDoor.openCol`（`[-6.12,-7.12,-5.96,-6.0]`）相交；将 `v1` 微调至 `[-5.4, -7.45]` 或把 `v5` 经 `v2` 绕开即可消除。

---

### P0-4：`Batch.prototype.beam()` 少画两面完全漏修（仓库斜杆/人字梯镂空）

- **位置**：[surface.js](file:///f:/Projects/github-test/js/surface.js#L928-L954)
- **实机截图证据（仓库人字梯斜腿侧面明显透明镂空，只剩细边）**：

![仓库实机截图：人字梯与钢构件因 Batch.beam 缺失左右两面呈现透视镂空](C:/Users/linzi/.gemini/antigravity/brain/c591e6f0-b86b-4d60-9d1b-34ffa283b2eb/browser_evidence/34040657-ca5e-484d-8c4d-c5fe99277e12/final_step_14.png)

- **源码实锤**：`surface.js:928-937` 原封不动仍是 4 个面（`upv`, `upn`, `ax`, `axn`），循环 `for (i = 0; i < 4; i++)`，漏掉了 `sd` 与 `-sd`（`sdn`）两个长侧面。
- **修复方向**：补齐 `[sd, ax, len / 2, upv, hh, hw]` 和 `[sdn, ax, len / 2, upv, hh, hw]`，循环改为 `i < F.length`（共 6 面）。

---

### P0-5：非锁定拖拽 `dragMoved` 永远为 0，松手必定强锁鼠标

- **位置**：[game.js](file:///f:/Projects/github-test/js/game.js#L2921), [game.js](file:///f:/Projects/github-test/js/game.js#L2980-L3004)
- **源码实锤**：`dragMoved` 在 `mousedown` 重置为 `0`，在 `mouseup` 判断 `dragMoved < 6` 时调用 `lock()`，但 **`mousemove` 中从未累加 `dragMoved += Math.abs(mx) + Math.abs(my)`**！结果玩家只要按住拖动视角再松手，一定会触发 `lock()` 强行接管指针。
- **连带问题**：`pointerlockchange` 锁定分支（第 3003 行）没有重置 `lastMX = 0; lastMY = 0;`；`mousedown` 未限制左键（`e.button === 0`）。

---

### P0-6：Stage 2+ 电子钟错闪（`03:33` / `别回头` / `快 藏`）完全没画出来

- **位置**：[game.js](file:///f:/Projects/github-test/js/game.js#L2316-L2322)
- **源码实锤**：
  ```js
  G.clockGlitchT = 1.2;
  G.clockGlitchS = pick(['03:33', '别回头', '快 藏', '快跑', '0-1:0-2']);
  ```
  赋值后全文件再未读取 `G.clockGlitchS`！既没写给 `$('clock').textContent`，也没调用 `W.drawClock(G.clockGlitchS)`，只会在 1.2 秒后把正常时间再重写一遍。

---

### P0-7：3 页小周日记仍共用单一网格，延迟拾取导致剧情提示与实物彻底错位

- **位置**：[world.js](file:///f:/Projects/github-test/js/world.js#L341-L356), [game.js](file:///f:/Projects/github-test/js/game.js#L1658-L1661), [game.js](file:///f:/Projects/github-test/js/game.js#L1670-L1706)
- **故障推演**：
  - `00:30` 刷出第 1 页在储物柜内；如果玩家当时忙于补货/拖地没立刻捡（店长 00:50 才提小周储物柜）；
  - `02:10` 店长短信提示“卫生间洗手台上是不是有张纸？”，代码调 `showNote()` → 因 `G.notesRead === 0`，它把唯一一张纸继续留在**储物柜**，卫生间洗手台空空如也！
  - `03:45` 小周发消息“第三页我藏在仓库最里面那托货上了”，同样会因前面少捡一页而根本不在仓库托盘上。
- **修复方向**：在 `world.js` 创建 3 个独立的纸张 Mesh（`W.notes[0..2]`）与 3 个独立交互点，00:30 / 02:10 / 03:45 分别点亮对应那一页，玩家按任意顺序捡齐 3 页均可读全内容、绝不互相覆盖。

---

### P0-8：红灯猎杀强行复用 `G.blackout = true` 与 `G.gateNag = true`，导致停电剧情蒸发和电闸串台

```mermaid
flowchart TD
    H["startHunt() 触发"] --> B["错误设置 G.blackout = true<br/>错误设置 G.gateNag = true"]
    B --> C1["猎杀中按后仓电闸<br/>→ 误触发 restorePower()<br/>→ 提前清 blackout 并触发 05:35 专属 turnScare!"]
    B --> C2["05:35 剧情 blackout() 撞上猎杀<br/>→ if (G.blackout) return;<br/>→ 整段停电盘点高潮直接蒸发!"]
    B --> C3["猎杀结束后撞到软节点<br/>→ G.gateNag 已为 true<br/>→ 时间卡死但店长不再催促也不出提示!"]
```

- **位置**：[game.js](file:///f:/Projects/github-test/js/game.js#L718), [game.js](file:///f:/Projects/github-test/js/game.js#L1586), [game.js](file:///f:/Projects/github-test/js/game.js#L2588), [game.js](file:///f:/Projects/github-test/js/game.js#L2601)
- **修复方向**：彻底解耦 `G.hunt` 与 `G.blackout`（灯光与收银机按 `G.blackout || !!G.hunt` 判定，猎杀不改 `G.blackout`、不改 `G.gateNag`；猎杀期间按电闸提示“拉不动 / 没用”而非调 `restorePower()`；05:35 到达时若仍在猎杀则等猎杀结束后立刻接管停电）。

---

## 三、P1 高优功能与体验漏洞清单（10 项）

| 编号 | 位置 | 问题说明 | 修复建议 |
|---|---|---|---|
| **P1-1** | [audio.js](file:///f:/Projects/github-test/js/audio.js#L58-L79), [game.js](file:///f:/Projects/github-test/js/game.js#L2274-L2307) | **Stage 3 “死寂”与 Stage 1 压缩机骤停未真正静音**：`A.setAmbLevel(0.0001)` 在 Stage 3 从未调用（只在 `die()` 调过）；且 `audio.js:78` `setCompressor(false)` 没关掉调制 `g3.gain` 的 LFO `lg.gain`，100Hz 压缩机始终在 `±0.012` 持续发声；Stage 3 里 `st >= 1` 还在定时把压缩机重新打开。 | `setCompressor` 同步开关 `lg.gain`（或串联独立 mute GainNode）；进入 Stage 3 调用 `A.setAmbLevel(0.0001)`、离开 Stage 3/猎杀恢复 `1`；Stage 3 停止压缩机定时切换。 |
| **P1-2** | [game.js](file:///f:/Projects/github-test/js/game.js#L2290-L2297), [audio.js](file:///f:/Projects/github-test/js/audio.js#L346), [audio.js](file:///f:/Projects/github-test/js/audio.js#L561) | **Stage 3 `omen(k)` 存在多处失效字段**：`!G.microOn` 永远为 true（字段不存在，会打断顾客热便当且不关微波炉门）；`G.omenCD` 定义未用；`omen(0)` 永远只开 0 号冷柜门且无冷气声；`A.tap(4, pan)` 和 `A.breath(1.6, pan)` 的第 2 参数被 `audio.js` 忽略。 | 用 `G.microState === 0` 判断微波炉空闲；启用 `G.omenCD` 防连刷；`omen(0)` 随机挑一扇关闭的活跃冷柜门并播 `A.hiss`；让 `A.tap` / `A.breath` 支持可选 `pan` 参数。 |
| **P1-3** | [game.js](file:///f:/Projects/github-test/js/game.js#L2726-L2743) | **3D 处决动画 `updateExec` 玩家与实体互相绕圈旋转**：实体目标点按动态 `P.yaw` 计算，同时 `P.yaw` 又追着实体转，双方互追绕圈且可能把实体塞进货架/墙里。 | `execute()` 瞬间固定一次处决方向与实体安全落点（基于当前位置到实体的方向），`updateExec` 只平滑把实体推近到 0.45m、把相机拧向实体头部。 |
| **P1-4** | [game.js](file:///f:/Projects/github-test/js/game.js#L2779-L2806), [game.js](file:///f:/Projects/github-test/js/game.js#L3031-L3034) | **检查点重试机制脆弱**：`retrybtn` 把含完整聊天记录的 `G.cp` 塞进 URL Query，后期 URL 达 6000~10000+ 字符有截断风险，且点重试后还要重新看开始页再点一次按钮；`applyCheckpoint` 漏清 `G.blackout`/`G.invHunt`/`G.rulesSeep`/`G.dim`/`G.over` 等运行态及已补货的 `fillGap()`。 | 改用 `sessionStorage.setItem('nightshift.cp', JSON.stringify(G.cp))` + `?cp=1` 标记（点重试跳过开始页直接恢复），或补全 `applyCheckpoint` 原地重置全部状态与 3D 场景物件（含 `fillGap`）。 |
| **P1-5** | [game.js](file:///f:/Projects/github-test/js/game.js#L1373-L1392), [game.js](file:///f:/Projects/github-test/js/game.js#L2811) | **守则第七条与 03:59 软节点自相矛盾**：守则写“数出第五具，别再数”；玩家点到第 2 具放出第五具、看到第五具后如果不敢再数，会被 `GATES[1]`（强制要求 `count` 完成）永久卡死在 `03:59`。 | 在数出第五具后，只要玩家退回仓库门帘外即可算完成“清点汇报”或把台词明确为“别再去点那具无牌的，把 01~04 四具认完就撤”，避免遵守守则反被软锁。 |
| **P1-6** | [game.js](file:///f:/Projects/github-test/js/game.js#L1434-L1441) | **第五具假人 `isLookingAt` 无障碍遮挡检测**：玩家隔着两排 4.4 米高重型货架朝向它，也会触发 `G.fifthSeen` 惊吓音效与红字字幕，眼前只有纸箱货架非常出戏。 | 对第五具的 `looked` 判定补充 `clearWalk(P.x, P.z, pos.x, pos.z, 0.04, true)` 视线遮挡检测。 |
| **P1-7** | [game.js](file:///f:/Projects/github-test/js/game.js#L2444-L2462) | **拖地 60% 倒影脚印坐标错位 + 裸 `setInterval`**：脚印偏移把前后量直接加在世界坐标 `z` 上而非沿玩家朝向/落在污渍上，且用裸 `setInterval` 动画不受暂停控制。 | 把脚印画在 `W.poi.spill` 污渍中心（并朝向玩家），淡入淡出逻辑改由 `update(dt)` 驱动。 |
| **P1-8** | [game.js](file:///f:/Projects/github-test/js/game.js#L3005-L3008) | **PointerLock 状态下按 Esc 仍会同时弹出暂停遮罩**：第 3006 行 `closePanels(false)` 后没有 `return`，紧接着第 3007 行依然强行弹出 `#pause`。 | 记录面板关闭标记：若本次退出锁是因为开着面板按 Esc（或打开手机/守则时自动释放指针、关面板时再锁回），则只关面板不弹暂停。 |
| **P1-9** | [game.js](file:///f:/Projects/github-test/js/game.js#L1112-L1120), [game.js](file:///f:/Projects/github-test/js/game.js#L1052-L1061) | **`spawnIt()` 未清理旧实体 + `dismissCustomer()` 漏清需求任务**：连续触发 `haunt`/`rear`/`stalk` 会残留孤儿僵尸模型；强行送走顾客时没 `removeTask('oden')` / `removeTask('micro')`。 | `spawnIt` 开头加 `removeIt()`；`dismissCustomer` 同步移除 `c.need` 对应任务。 |
| **P1-10** | [game.js](file:///f:/Projects/github-test/js/game.js#L1994), [game.js](file:///f:/Projects/github-test/js/game.js#L1969), [game.js](file:///f:/Projects/github-test/js/game.js#L2426) | **细节反向/死代码**：`#grain` 噪点在 Stage 3/猎杀从 `0.12` 降成 `0.11`/`0.08`（应略微增强至 `0.18`/`0.22`）；`G.neonT` 每帧被 `updateLights:1969` 覆盖；`seepRules` 用了裸 `setInterval`；`updateHunt:2648` `if (sees && G.hide)` 是死代码。 | 修正 `#grain` 递增曲线、清理死代码、`seepRules` 改挂 `schedule()` 或 `update(dt)`。 |

### P2 顺手清理项
- [audio.js](file:///f:/Projects/github-test/js/audio.js#L9) 与 [audio.js](file:///f:/Projects/github-test/js/audio.js#L251)：重复声明 `var heartTimer = null, heartLevel = 0;`。
- [audio.js](file:///f:/Projects/github-test/js/audio.js#L660-L677)：`setPant` 中 LFO 振幅 `0.07` 大于基础增益 `0.045`，会穿越 0 点形成倍频颤音，应使 `lg <= g`（如 `g = level * 0.055`, `lg = level * 0.045`）。
- [game.js](file:///f:/Projects/github-test/js/game.js#L1974)：切换 `W.exitSign.material.map` 时仅在状态变化时赋值并设 `needsUpdate = true`。

---

## 四、实机验证记录

本次审阅执行了三层验证：
1. **语法检查**：`node --check` 校验全部 5 个 JS 模块（`audio.js` / `surface.js` / `world.js` / `entities.js` / `game.js`），全部零语法错误。
2. **路点图与碰撞数学验证**：复现 `world.js` 全部碰撞体与 `game.js` 43 节点 51 条边，实测图连通无孤立点，但定位出 `backDoor.open === true` 时 `v1-v5` 穿门板、`drag` 状态直线穿墙。
3. **真实浏览器端到端核验**（本地静态服务 `http://127.0.0.1:8765`）：
   - **已验证通过**：入口页/场景加载零 console error 且 `#err` 为空；`#notice` 已从 DOM 彻底删除；`?dread=85` 呈现清晰 Stage 3 红光与压迫雾效；`&fake=1` 正确显示伪造待办（`.tk.fake`）；`t=199` 跨过 `03:20` 后按 `H` 正确逐字渗出第 8、9 条红字守则；非锁定左键拖拽可旋转视角且无巨幅瞬移；`&hunt=1` 触发红灯应急光并在实体追上后走完 3D 处决弹出 `#dead` 界面。
   - **实机抓出铁证**：仓库人字梯斜腿肉眼可见透明缺面（`Batch.beam` 漏修）；`&hide=locker` / `&hide=stall` 下 `#slit` 100% 遮死 3D 视野且 `T` 键无效；`&hunt=1` 实体贴脸时可见普通方头短发与不发光黑豆眼、无巨口。
   - **未能在浏览器中直接跑通的环节**：内置浏览器的脚本沙盒不支持对页面上下文执行 `page.evaluate`，因此 WebAudio 实际发声波形（如 `setCompressor` LFO 漏静音、心跳频率、`setPant` 颤音）和 `NS.debug` 内部私有数值未通过页面 JS 注入读取，改为全量源码逐行审计 + 独立 Node 脚本数学核验。

---

## 五、方向级深度审阅：如何把游戏改得「真正吓人、质感像样、说人话」

除了修完上面 8 个 P0 和 10 个 P1，你提出的 4 个核心痛点直击这款游戏目前“不够恐怖、质感廉价、剧本出戏”的根本原因。以下是对照当前源码的逐项拆解与额外可落地的进阶优化：

---

### 1. 世界观重写：普通便利店 + 普通老板，怪谈只从「未知短信」渗进来

**当前源码的出戏问题**：
- 墙上贴着《夜班守则》七条、落款“—— 店长”（[world.js](file:///f:/Projects/github-test/js/world.js#L977-L1007)、[index.html](file:///f:/Projects/github-test/index.html#L220-L234)），店长一开场就神神叨叨发“背熟，别问为什么”“两点后别抬头”“3点33分别看监控”（[game.js](file:///f:/Projects/github-test/js/game.js#L1664-L1703)）；
- 店里两张海报一进门就用红笔写着“上一个去哪了？”“夜里不要数顾客”（[world.js](file:///f:/Projects/github-test/js/world.js#L937-L940)）。
- **后果**：便利店不像便利店，像一家装修好的密室逃脱；老板不像老板，像规则怪谈的幕后大反派，玩家从第 1 秒就知道“这是假店”，真实感直接碎掉。

**重构方案**：

| 元素 | 当前问题写法 | 改后真实写法 |
|---|---|---|
| **便利店墙面与海报** | 红字涂鸦海报 + 《夜班守则》 | **100% 普通 24H 便利店**：海报改成正常的“关东煮满15减3 / 急招夜班兼职 时薪22”；墙上的纸（按 `H` 查看）改成普通的 **《夜班交接流程》**（接班查收银机、补2号架泡面、关东煮保温、拖地、05:30盘点、检查后门插销）。 |
| **老板（店长）人设** | 知道所有鬼规矩、设陷阱害你 | **普通抠门小老板**：关心电费、冷柜门关紧、楼上借放的4个假人别碰坏要赔钱；抱怨“小周干两天不打招呼就跑了”；**约 01:20 发完最后一条工作消息就去睡觉**。遇到跳闸/监控红屏，他如果还醒着也只会当成老电路故障——**你在店里撞鬼，微信里唯一活人却睡死过去**，这种孤立无援比“店长是反派”恐怖十倍。 |
| **规则怪谈的载体** | 开局贴墙上一次剧透 7 条 | **只通过「未知号码」零散、急促、临场发来**：不列编号说明书！前期甚至像发错号码的骚扰短信，等玩家第一次亲眼印证才头皮发麻：<br>· 01:56：`别抬头` → 1秒后 → `等会进来的那个千万别看脸`<br>· 监控变红时：`后门开了 快去锁`<br>· 收音机自响时：`关掉！！它听得见声音`<br>· 小票机吐白纸时：`别读 撕了`<br>· 仓库多出模特时：`楼上只寄了四个 多的那个别数`<br>· 03:30 后：`3点半别看监控 别碰那个屏幕` |
| **后期手机背叛感** | 强行写“第八条：不要相信店长” | 老板早在 01:20 说“我睡了，有急事打电话”，但 **02:40 以后**，手机里仍会以匿名/乱码发信人（或顶栏闪烁 `对方正在输入…` 7 秒却不发字）点破你 5 秒前刚做的小动作；绝不破坏“老板就是普通人”的设定。 |

---

### 2. 彻底去 Jumpscare：用「心理压迫 + 空间在场感 + 延迟发现」制造真恐怖

**当前源码里必须动刀的廉价 Jumpscare**：
1. [game.js](file:///f:/Projects/github-test/js/game.js#L2147)：照镜子随机 `jumpScare(0.8)`（糊 2D 纸片脸 + 失真尖叫 `A.scream()`）；
2. [game.js](file:///f:/Projects/github-test/js/game.js#L2159)：合上电闸转身 `jumpScare(0.95)`；
3. [game.js](file:///f:/Projects/github-test/js/game.js#L1648)：03:33 看监控直接 `jumpScare(0.85, 'cctv')`；
4. [game.js](file:///f:/Projects/github-test/js/game.js#L2649)：猎杀实体隔着 10 米一看见你立刻 `A.scream()`（提前透支惊吓）；
5. [game.js](file:///f:/Projects/github-test/js/game.js#L1678), [L1713](file:///f:/Projects/github-test/js/game.js#L1713), [L1719](file:///f:/Projects/github-test/js/game.js#L1719)：3 处强行夺走相机控制权的定时播片 `cutscene`。

**无 Jumpscare 高阶恐怖替换方案（真正让人不敢回头）**：

```mermaid
flowchart LR
    A["日常安全锚点<br/>门铃叮咚 / 压缩机嗡鸣 / 收银扫码声"] --> B["听觉与物理错位<br/>门铃响了但门口没人<br/>收银机自己滴、滴扫码<br/>冷柜玻璃缓缓起雾"]
    B --> C["死角在场与躲避视线<br/>货架尽头/门框露出半个身子<br/>你一旦正眼看超过0.4秒<br/>它慢慢缩回暗处（无白屏无尖叫）"]
    C --> D["镜子与监控的延迟发现<br/>镜中倒影比你慢半拍不转身<br/>CAM 01 画面里拍到你身后站着人<br/>关监控回头却空无一物"]
    D --> E["实体逼近与真猎杀<br/>不靠2D贴脸，靠红灯下的长影<br/>沉重脚步与门缝外缓缓走过的身影"]
```

- **彻底弃用 2D `#jump` 纸片鬼脸**：删掉或停用 `jumpScare()` 对 2D `#jump` 的调用。
- **监控恐怖升级（取代 2D 跳脸）**：03:33 看监控时，不要糊 2D 纸片！在 3D 场景里把一个静止黑影临时放到**收银台你站位置的背后 1.8m 处**（仅在渲染 CAM 01 时 `visible = true`），你在监控画面里亲眼看到“自己站的位置后面站着东西”，切回第一人称猛回头却什么都没有，只留一声极轻的呼吸声。
- **镜子恐怖升级（取代随机 2D 扑脸）**：你在洗手间照镜子时，倒影动作延迟 0.5 秒；当你转头准备离开洗手台时，余光看见镜子里的“你”没有转头，依然直直盯着镜头；偶发背后隔间门缝露出两只苍白的脚，回头看却空着。
- **实体“缩回暗处”演出（取代白屏消失）**：把 `haunt` / `wander` / `rain` 从“一看它就闪白屏+尖叫凭空消失”改成**物理滑步缩回货架/门框后**——让玩家清晰意识到“它是活的，它在躲我，它还在店里某处”。
- **猎杀发现音效降噪提压迫**：实体发现你时不再用刺耳失真的 `A.scream()`，改用**极低沉的金属共鸣闷响 + 骤停 0.3 秒后的沉重急促脚步**，把唯一一次极端视听爆发留给真正被抓到时的 **3D 近脸处决**。
- **取消强行播片过场**：01:35 雨衣人、04:35 店外人、05:35 停电不再强抢镜头 `cutscene()`（除了开场和结局），改为**在玩家第一人称自由移动中自然发生**（自动门响起“叮咚”但无人进店、门口玻璃突然印出湿手印、店外路灯下多出一个黑影、配电箱一声脆响全场跳闸），沉浸感翻倍！

---

### 3. 画质飞跃方案（告别 360p 糊屏，保留高级复古恐怖质感）

**为什么现在画质太低**：
- [game.js](file:///f:/Projects/github-test/js/game.js#L19-L24) 写死了 `var px = Math.max(2, Math.round(h / 340));`，在 1080p 和 1440p 屏幕上实际渲染分辨率只有 **`640 × 360`**，再经 [index.html](file:///f:/Projects/github-test/index.html#L13-L14) `image-rendering: pixelated` 暴力放大 3~4 倍，文字、吊牌、商品全糊成大马赛克；
- `#lines` 扫描线平时 `opacity: 0.5` 太厚，全屏像老电视花屏；
- 未开启色调映射（ToneMapping），没开任何实时阴影，材质无凹凸层次。

**四步画质跃迁（依然零外部资源、纯 Three.js 实现）**：
1. **默认提升分辨率 + 3 档画质切换（写入设置面板与 `localStorage`）**：
   - `清晰复古`（**默认推荐**）：渲染倍率 `dpr = Math.min(window.devicePixelRatio || 1, 1.25)`（约 900p~1080p），关闭 `image-rendering: pixelated`，`WebGLRenderer({ antialias: true })`，保留轻微电影胶片颗粒与暗角；
   - `原生高清`：`dpr = Math.min(window.devicePixelRatio || 1, 2)`，关闭扫描线；
   - `PSX 怀旧`：保留给喜欢低清颗粒的玩家（约 480p，略好于原来的 360p，开启 `pixelated`）。
2. **开启手电筒动态投影（恐怖感质变神器！）**：
   - 启用 `renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;`；
   - **只给手电筒 `L.flash`（SpotLight）开 `castShadow = true`**（`512×512` 阴影贴图，性能开销极低！），让静态货架批处理、假人、顾客、猎杀实体开启 `castShadow / receiveShadow`。
   - 效果：停电和红灯猎杀时，手电筒光束扫过货架、假人和怪物，墙面拉出随视角晃动的真实长影，画质和恐怖感直接上两个档次！
3. **ACES 色调映射 + 便利店真实冷暖分区**：
   - 启用 `renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08;`，移除 [index.html](file:///f:/Projects/github-test/index.html#L14) 脏灰的全局 CSS `filter: contrast(1.14) saturate(0.72) brightness(0.94)`（只在进 CCTV 时单独挂滤镜）；
   - 做清晰的空间色温对比：**卖场**干净冷白荧光（`0xeef4ff`）+ 关东煮/收银区一点微暖光 + 饮料冷柜清爽青蓝 + 店外橘黄钠灯；**后仓**昏黄发旧吊灯；**仓库**冷灰阴湿工业灯。平时卖场明亮干净，02:00 后和恶意度上来时才慢慢冷暗发脏！
4. **程序化材质加凹凸与高光 + 克制扫描线**：
   - 在 [surface.js](file:///f:/Projects/github-test/js/surface.js) 给地砖、卫生间瓷砖、砌块墙、水泥地直接复用自身 Canvas 贴图作为轻微 `bumpMap`（`bumpScale: 0.015~0.03`），给地砖/不锈钢收银台/冷柜玻璃保留适度高光反射；
   - 日常 `#lines` 扫描线默认 `opacity: 0.06`（几乎不脏画面），仅在 Stage 3 / 猎杀 / CCTV 时逐步抬高；所有文字类 Canvas 贴图（吊牌、POS 机、时钟、标牌）确保 `anisotropy: 8` 清晰可读。

---

### 4. 全量去 AI 味文案改造规范（含病灶与改写对照）

**为什么现在文字 AI 味冲鼻子（源码实证）**：
1. **短句排比装深沉**：`背熟它。照着做。别问为什么。` / `《夜班守则》。七条。落款：店长。` / `零点整。打卡上班。`
2. **滥用破折号 `——` 与省略号 `……`**：`（……所有声音都停了。）` / `（仓库那边有脚步声——很重，很快。）` / `天亮了——这一次是真的。`
3. **括号解说腔（把玩家当瞎子/聋子）**：每发生一件事就弹括号旁白解释“（门自己关上了。）”“（灯又亮了。仓库方向的东西不见了。）”“（抱起一箱泡面。）”，不仅 AI 味重，还把恐怖留白全剧透光了！
4. **中二网文规则怪谈套话**：`你真听话。` / `请 留 下` / `已 售 出：你` / `是上一个、上上个、上上上个我写的。` / `六点不是天亮。`

**给 GPT 的 6 条文案硬禁令**：
1. **禁用 `——`（破折号）和 `……`（省略号）**（全游戏最多保留 1~2 处停顿，绝不每句话都带）。
2. **禁用“短句句号排比”和“升华式结尾”**（如“这一次是真的”“你守住了守则却不知道……”）。
3. **老板/顾客微信按真实中国打工人习惯写**：少用句号，常用空格或逗号断句，接地气、略抠门、有生活琐事感。
4. **未知短信按“暗处惊慌打字”写**：短促、残缺、连续分两条发、偶尔不加标点，像真人在发抖敲屏幕。
5. **删除 60% 多余的括号动作旁白**：搬起箱子、开关门、听见脚步声、灯重新亮起——画面和声音已经交代了，**不要再弹字幕废话**！真正需要主角内心反应时，去掉括号或极短口语（如 `打不开`、`谁在外面？`、`跳闸了`）。
6. **文字数据集中抽离到 `js/story.js`**：把开场、微信、短信、顾客对话、便签、待办、结局全部独立成纯数据文件，方便你们哥俩随时自己微调口吻。

**改写前后对照示例（直接作为风格标杆）**：

| 场景 | 旧文案（AI 味 / 中二怪谈） | 推荐新文案（真实便利店 / 去 AI 味） |
|---|---|---|
| **开始页简介** | `收银台后面的墙上贴着《夜班守则》。背熟它。照着做。别问为什么。` | `镇海街口的小便利店，零点接班，早上六点交接。活不多，就是收银、补货、拖个地。楼上服装店还在仓库借放了几个模特，干完活熬到天亮就行。` |
| **老板开场微信** | `到了？今晚 0 点到 6 点，店里只有你一个人。` / `夜班守则贴在收银台后面的墙上。背熟，别问为什么。` | `到了没 零钱盒钥匙在收银台左边抽屉里` / `夜班流程贴后墙上了 照着干就行 2号架泡面空了有空去仓库抱一箱补一下` |
| **老板交代假人** | `仓库那四具假人是楼上服装店寄放的，月底他们来搬。别碰，也别盯着它们看。` | `哦对了 仓库里那四个白模特是楼上服装店老板借放的 月底来拉 搬货的时候绕着点别撞倒了 坏了要赔钱` |
| **老板睡前消息** | `……对了。两点以后来的客人，扫码的时候别抬头。` | `我先睡了 这边明天一早还要进货 没急事别发微信我听不见 实在搞不定打我电话` |
| **未知号码（01:56）** | `别数。` / `你看见了吗？` | `别抬头` → (1.5秒后) → `马上进来的那个 别看他脸 扫完赶紧让他走` |
| **未知号码（监控红屏）** | （店长发：`监控红屏了？去后仓看看后门的锁。`） | `监控是不是红了` → `快去后仓锁后门 别管门口` |
| **小周留下的便签** | `守则不是我写的，也不是店长写的。是上一个、上上个、上上上个我写的。六点不是天亮。` | `第一张：前天晚上两点半进来个穿深色外套的，扫完码我抬头说谢谢，他没有脸。我以为自己熬夜熬出幻觉了。`<br>`第二张：收银流水我查了，两点以后那几个客人付款的卡号全是同一个，跟我发工资的账户对得上。老板根本不知道这事，我跟他说他以为我想请假。`<br>`第三张：别从正门走，六点门外面不对劲。钥匙放收银台上，后门插销别插死，天亮直接从后门出去，别回头。` |
| **顾客闲聊** | `这店夜里冷气开好足。` / `他老给我多盛一勺汤。谢啦。` | `刚下夜班冷死了，麻烦拿两串萝卜一串鱼丸，汤多给点` / `对了 前两天那个戴眼镜的小伙不干了啊？` |
| **猎杀字幕** | `（仓库那边有脚步声——很重，很快。）` | （**删掉这句字幕！** 直接播放从仓库门帘方向由远及近的沉重脚步和塑料门帘猛烈撞击声，只留玩家自己汗毛倒竖！） |
| **伪造待办触发** | `你真听话。` | （**删掉中二嘲笑！** 直接无声响起贴在耳后的一声湿冷换气声 + 店内一盏顶灯“啪”地熄灭） |

---

### 5. 我额外想到的 4 个高性价比进阶优化（直接提升好玩程度）

1. **「日常听觉锚点」被破坏**：
   - 自动门“叮咚”迎宾声在 02:00 前只随真实顾客响；02:30 后偶尔会在**门口完全没人**的情况下自动滑开响一声“叮咚”，几秒后自己合上，地面多出两步湿鞋印；
   - 在仓库清点时，远远听见卖场收银机自己响起“滴……滴……滴……”的扫码声，冲回卖场却空无一人，POS 机屏幕停留在 `¥ 0.00`。
2. **手机增加「对方正在输入…」压迫细节**：
   - 老板 01:20 说睡了之后，半夜偶尔手机轻震一下，打开看顶部显示 `店长 正在输入…` 持续 6 秒又突然消失，什么都没发；或者未知号码连发两条保命提醒前先闪 `对方正在输入…`，极具真实微信代入感。
3. **真实可探索的「后半夜便利店异变小细节」**：
   - 冷柜饮料瓶全部转成背面朝外（无标签面）；
   - 货架偶尔自己掉下一盒商品发出脆响（不是跳脸，但逼你去过道拐角看一眼）；
   - 原本普通的招聘海报在 `G.dread >= 65` 时不再直接变中二红字，而是最下面“联系人”那一行悄悄变成了一串你刚在游戏里触发过的真实时间（如 `03:17 还在店里`）。
4. **拆分 `js/story.js`（工程必做，防止 GPT 改 3100 行大文件再改出低级错）**：
   - 现在 `js/game.js` 已有 3121 行，上次 AI 正是因为文件太大才写错 `tall/cloth/noFace`、`G.microOn`、`p[0]/p[1]`。
   - 让 GPT 先把纯文本/台词/短信/便签/结局抽离到 `js/story.js`（零构建，在 `index.html` 中放 `game.js` 之前引入），以后你们想自己调台词、加彩蛋、改口吻都只要改这一个几百行的纯数据文件，完全不怕动坏 3D 逻辑。

---

## 六、可直接发给 GPT 分步执行的 2 套工程提示词

> [!IMPORTANT]
> **强烈建议分两次发给 GPT**：
> - **第一轮发「GPT 提示词 A」**：先把 8 个 P0 + 10 个 P1 Bug 彻底修干净，同时落地画质飞跃（分辨率+3档设置+手电动态阴影+ACES 色调映射+凹凸质感），先保证地基 100% 稳固、画面清晰好看；
> - **第二轮发「GPT 提示词 B」**：在稳定版本上抽离 `js/story.js`，重写世界观（普通便利店+普通老板+未知短信怪谈）、彻底去 2D Jumpscare 换高阶心理恐怖、全量去 AI 味重写文案。

---

### GPT 提示词 A：P0/P1 缺陷清零 + 画质全面升级（先发这一份）

```markdown
你现在是一名精通 Three.js (r128)、WebGL 渲染调优与 WebAudio 的资深游戏前端工程师。
请阅读当前项目 `index.html`、`js/surface.js`、`js/audio.js`、`js/world.js`、`js/entities.js`、`js/game.js`，完成两件事：
1. **彻底清零上次迭代遗留的 8 个 P0 致命 Bug 与 10 个 P1 功能漏洞**；
2. **全面升级画质（告别 360p 糊屏，加入 3 档画质切换、手电筒动态投影、ACES 色调映射与表面凹凸质感）**。

### 硬性约束
- 保持零外部资源、零构建依赖的纯静态结构，不引入任何第三方库。
- 保留所有 URL 调试参数（`?shot=`、`&t=`、`&dread=`、`&hunt=`、`&hide=`、`&fake=`、`&need=`、`&fifth=`、`&pause=` 等）和 `NS.debug` 可用。
- 严禁留 TODO、半成品或未接通的字段；所有修改必须完整落地。

---

### 一、8 个 P0 缺陷必修清单
1. **猎杀实体模型与行走动画 (`js/game.js`)**：
   - `startHunt()` 严禁传不存在的 `tall / scale / cloth / noFace`！改用 `IT_LOOK` 浅拷贝，覆盖 `{ height: 2.2, eyeColor: 0xff1a12, glow: 0x220c0c }`（保留 `face: false, eyes: true, mouth: true, teeth: true, hunch: 0.26, fingers: true`）。
   - 在 `moveAlong()` 和 `updateHunt()` 直线追击中调用 `NS.walkHuman(H.h, dt, speed)`，停顿张望时调用 `NS.idleHuman(H.h, dt)`。
2. **躲藏门缝 `#slit` 透视、进柜朝向与柜内关手电 (`index.html`, `js/game.js`)**：
   - 重写 `#slit.locker` 和 `#slit.stall` CSS：去掉最底层不透明 `radial-gradient`，用左实色块 + 中间真 `transparent` 竖缝 + 右实色块（以及透明百叶条）确保透过门缝能清楚看见外面的 3D 灯光与走过的实体。
   - `hideIn()` 强制设置 `P.yaw` 朝向门外（储物柜 `P.yaw = Math.PI / 2, P.pitch = 0`；隔间 `P.yaw = Math.PI, P.pitch = 0`），允许躲藏时在初始朝向 `±0.28 rad` 内小幅转头偷看；允许躲藏时按 `T` 开关手电；实体巡逻/搜索至藏身点 6m 内若玩家开着手电，判定暴露设 `H.sawHide = true`。
3. **猎杀开门、drag 寻路与路点修边 (`js/game.js`)**：
   - `openDoorsNear(H)` 将 `p[0]`、`p[1]` 修正为 `p.x`、`p.z`。
   - `H.state === 'drag'` 必须通过 `H.path = findPath(nearestNode(pos.x, pos.z), H.cur)` 沿过道走过去，严禁 `H.path = [H.cur]` 穿墙直飞。
   - 调整 `WP.v1`（如 `[-5.35, -7.45]`）使 `W.backDoor.open === true` 时 `v1-v5` 不再撞击 `W.backDoor.openCol`。
4. **`Batch.prototype.beam()` 补全 6 面 (`js/surface.js`)**：
   - 在 `surface.js` 第 928-954 行补全左右两个长侧面 `[sd, ax, len / 2, upv, hh, hw]` 和 `[sdn, ax, len / 2, upv, hh, hw]`，循环遍历全部 6 面，消除仓库屋架斜腹杆、货架斜撑、消防水管、人字梯的侧面透视镂空。
5. **拖拽视角 `dragMoved` 累加 (`js/game.js`)**：
   - 非锁定拖拽 `mousemove` 累加 `dragMoved += Math.abs(mx) + Math.abs(my)`；`mousedown` 仅响应 `e.button === 0`；`pointerlockchange` 进入锁定时重置 `lastMX = 0; lastMY = 0;`。
6. **电子钟错闪真正渲染 (`js/game.js`)**：
   - `updateStageFx()` 生成 `G.clockGlitchS` 后立即调用 `$('clock').textContent = G.clockGlitchS; W.drawClock(G.clockGlitchS);`，`G.clockGlitchT > 0` 期间防止常规分钟刷新覆盖乱码，归零后恢复 `clockStr()`。
7. **3 页小周日记独立放置互不覆盖 (`js/world.js`, `js/game.js`)**：
   - 在 `world.js` 为 `NOTE_SPOTS[0..2]` 创建 3 个独立 Mesh `W.notes[0..2]` 和对应交互点；00:30 / 02:10 / 03:45 各自点亮对应那一页，读过哪页隐藏哪页，互不覆盖。
8. **解耦红灯猎杀 `G.hunt` 与剧情停电 `G.blackout` (`js/game.js`)**：
   - `startHunt()` 与 `endHunt()` 不修改 `G.blackout` 和 `G.gateNag`；熄灯/禁收银机按 `G.blackout || !!G.hunt` 判断；猎杀时按电闸不触发 `restorePower()`；05:35 停电若撞上猎杀，顺延至 `endHunt()` 后立刻触发。

---

### 二、10 个 P1 漏洞同步修复
1. **真死寂与压缩机真静音 (`js/audio.js`, `js/game.js`)**：给压缩机 `g3` 串联独立 mute GainNode（或同时将 LFO 增益 `lg.gain` 切至 `0`），使 `setCompressor(false)` 真正静音；进入 Stage 3 调用 `A.setAmbLevel(0.0001)` 并停止压缩机定时开关，退出 Stage 3/猎杀恢复 `1`；修复 `setPant` 中 LFO 振幅超过基础增益的问题；删掉 `audio.js:251` 重复 `var`。
2. **修复 `omen()` 与声像 (`js/game.js`, `js/audio.js`)**：用 `G.microState === 0` 替换不存在的 `G.microOn` 并确保关门；启用 `G.omenCD` 防重复刷屏；`omen(0)` 随机挑一扇关闭的活跃冷柜门并播 `A.hiss`；让 `A.tap(n, pan)` 和 `A.breath(dur, pan)` 支持可选声像参数。
3. **修复 3D 处决防绕圈 (`js/game.js`)**：`execute()` 触发瞬间一次性计算并锁死实体安全落点与处决方向，`updateExec` 只平滑逼近并拧视角对准实体头部，防止互追绕圈。
4. **修复检查点重试 (`js/game.js`)**：`retrybtn` 改用 `sessionStorage.setItem('nightshift.cp', JSON.stringify(G.cp))` + `?cp=1`（跳过开始界面直接恢复），避免长 URL 截断；补全 `applyCheckpoint` 对 `G.blackout/G.invHunt/G.dim/G.rulesSeep/G.over/fillGap` 等状态的完整还原。
5. **修复第五具无遮挡误触发 & 03:59 软节点防软锁 (`js/game.js`)**：`updateFifth` 的 `looked` 判定补充 `clearWalk(P.x, P.z, pos.x, pos.z, 0.04, true)`；如果玩家在清点时遇到第五具并安全退回仓库门帘外，允许通过 03:59 软节点，避免遵守警告反被软锁。
6. **其余 P1 清理 (`js/game.js`)**：`spillFootprints()` 画在 `W.poi.spill` 中心并由 `update(dt)` 驱动淡出；`seepRules()` 改由 `update(dt)`/`schedule()` 驱动；`#grain` 随阶段递增（Stage 0: `0.10` → Stage 3: `0.16` → Hunt: `0.20`）；`spawnIt()` 开头加 `removeIt()`；`dismissCustomer()` 同步清 `oden`/`micro` 任务；`pointerlockchange` 中因开面板按 Esc 退出锁定时只关面板不直接弹 `#pause`；清理 `G.neonT` 与 `updateHunt` 死代码。

---

### 三、画质全面升级（告别 360p 糊屏）
1. **3 档画质设置 + 清晰默认 (`index.html`, `js/game.js`)**：
   - 在开始面板和暂停面板 `.opts` 里新增「画面画质」下拉/切换按钮（存入 `SET.qual` 和 `localStorage`）：
     - `crisp`（**清晰复古，默认**）：`renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25))`，按窗口全分辨率渲染（不再除以 3~4 降成 360p），开启 `antialias: true`，移除 `canvas#c` 的 `image-rendering: pixelated`；
     - `high`（**原生高清**）：`pixelRatio = Math.min(window.devicePixelRatio || 1, 2)`，关闭 `#lines`；
     - `psx`（**PSX 像素**）：按约 480p 降采样并给 `canvas#c` 挂 `.psx` 启用 `image-rendering: pixelated`。
2. **ACES 色调映射 + 移除脏灰 CSS 滤镜 (`index.html`, `js/game.js`)**：
   - 开启 `renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.08;`；
   - 移除 `index.html` 中 `canvas#c` 默认的 `filter: contrast(1.14) saturate(0.72) brightness(0.94)`（仅 CCTV 打开时挂滤镜）；
   - 将 `#lines` 默认日常透明度降至 `0.06`（Stage 3/猎杀升至 `0.24`，CCTV 时由 `#scan` 接管），让正常营业时的便利店明亮干净、字迹锐利。
3. **手电筒实时动态投影 (`js/world.js`, `js/game.js`, `js/entities.js`)**：
   - 开启 `renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;`；
   - 为手电筒 `L.flash` 开启 `castShadow = true`（`shadow.mapSize.set(512, 512)`, `shadow.camera.near = 0.2`, `shadow.camera.far = 22`, `shadow.bias = -0.0015`）；
   - 给 `W.staticMesh` 开启 `castShadow = true; receiveShadow = true;`，给 `NS.makeHuman` 和 `NS.makeMannequin` 中的 Mesh 开启 `castShadow = true; receiveShadow = true;`。
4. **程序化贴图凹凸质感与清晰度 (`js/surface.js`, `js/world.js`)**：
   - 在 `surface.js` 为 `floor`、`bathFloor`、`tile`、`block`、`conc`、`concFloor` 复用同源程序化 Canvas 贴图作为 `bumpMap`（`bumpScale: 0.015 ~ 0.028`），增强近看砖缝、污渍和水泥的立体感；
   - 给地砖、收银台台面、假人保留细腻高光与环境反射；所有标牌/吊牌/POS/时钟贴图保持高 `anisotropy`（`>= 8`）。
```

---

### GPT 提示词 B：普通便利店与普通老板重构 + 去 Jumpscare 高阶心理恐怖 + 去 AI 味文案重写（等提示词 A 验证通过后再发）

```markdown
请在上一轮修复与画质升级完成后，对游戏进行**叙事世界观重构、无 Jumpscare 高阶心理恐怖升级、以及全量去 AI 味文案重写**。

### 核心设计方向（必须严格遵守）
1. **便利店就是普通 24H 便利店，老板就是普通小老板**：
   - 老板**不懂也不制定任何规则怪谈**，不装神弄鬼，不是幕后反派。他只管排班、零钱、补货、电费和楼上借放的 4 个模特，并在约 `01:20` 发完消息后去睡觉（之后遇到异响、跳闸等事，他睡着没回，或早起后一脸正常地当电路问题）。
   - **彻底取消《夜班守则》设定**：收银台后墙贴的纸（按 `H` 打开）改为普普通通的 **《夜班工作清单》**（如：核对收银机、补2号架泡面、关东煮保温、拖地清理、05:30盘点、检查后门插销）。
   - **彻底去掉海报开场红字涂鸦**：店里两张海报改成 100% 正常的日常便利店海报（“关东煮满15减3 / 热饮第二杯半价”、“急招夜班兼职 时薪22 包宵夜”）。只有在 `G.dread >= 65` 后，才可极克制地把海报角落一行小字悄悄换成你刚经历过的真实游戏时间（不要中二红字口号）。
2. **规则怪谈只通过「未知号码短信」零碎、临场呈现**：
   - 不做开局 1~7 条说明书！所有保命线索都由 **未知号码** 在异常即将到来或正在发生时，像暗处有人发抖敲手机一样分段发来（例如 01:56 发 `别抬头` + `马上进来的那个 别看他脸`；监控红屏时发 `后门开了 快去锁`；收音机自响时发 `关掉！！它听得见声音`；吐小票时发 `别读 撕了`；进仓库时发 `楼上只寄了四个 多的别数`；03:30 前发 `3点半别看监控`）。
   - 手机（按 `Q`）成为玩家核对陌生警告与回看线索的核心工具，并在发消息前加入 2~5 秒的顶部 **`对方正在输入…`** 状态；老板睡着后，偶尔在深夜无征兆闪烁 6 秒 `店长 正在输入…` 随后消失不发消息，制造细思极恐的窥视感（但不把真老板写成反派）。
3. **彻底去掉廉价 2D Jumpscare，改用「空间在场 + 听觉错位 + 延迟发现」制造真恐怖**：
   - **全面停用 `#jump` 2D 纸片鬼脸与随机刺耳 `A.scream()`**：
     - 删除镜子随机扑脸的 `jumpScare` → 改为照镜子时倒影慢半拍，当你转身离开洗手台时余光可见镜中“你”没有转身仍在盯着你，或身后隔间门缝出现苍白双脚、回头却空无一人；
     - 删除 03:33 监控的 2D `jumpScare` → 改为看监控时，在 3D 场景里临时把一个静立黑影放到**玩家当前站立位置的背后 1.8m**（仅在渲染 CAM 01 时显示），玩家在监控里亲眼看见“自己背后站着人”，退出监控猛回头却空无一物，只剩耳后极轻呼吸声；
     - 删除合上电闸转身糊脸的 2D `jumpScare` → 改为合闸亮灯的瞬间，3D 实体正站在收货间门框边或仓库 PVC 门帘后面直勾勾盯着你，0.5 秒后缓缓退进阴影里；
     - 取消猎杀实体刚看见玩家时的 `A.scream()` → 改为沉重低频闷响 + 急促迫近的 3D 重脚步声，把唯一一次高强度爆发留给被抓时的 **3D 近脸处决**；
     - 取消 01:35 雨衣人、04:35 店外人、05:35 停电这 3 处强行夺走相机的 `cutscene()` 播片，全部改为玩家第一人称自由活动时自然触发。
   - **加入 3 种高阶心理恐怖事件**：
     - **听觉锚点错位**：02:30 后偶尔触发“自动门无人自动滑开 + 欢快叮咚门铃声 + 地面凭空多出湿鞋印”，或在仓库深处听见前面卖场收银机自己“滴、滴”扫码；
     - **死角偷窥并躲避视线**：`haunt` / `wander` / `rain` 在货架尽头或门框边露出半截身子看你，当你正眼看过去超过 0.4 秒，它不再闪白屏消失，而是**向旁边滑步缩回货架/墙体后躲起来**（无白屏、无尖叫，只留一阵死寂）；
     - **小细节异变**：深夜高恶意度下，随机让货架掉下一件商品发出脆响吸引玩家过去查看，或关东煮锅盖在无人触碰时“啪嗒”自己合上。
4. **抽离 `js/story.js` 并全量重写文案，彻底清除 AI 味**：
   - 新建 `js/story.js`（在 `index.html` 中放在 `js/game.js` 之前引入），将开场文本、老板微信、未知短信、顾客对话、小周三张便签、日常提示、4 个结局文案全部抽入 `NS.story`。
   - **严格遵守去 AI 味写作规范**：
     - 禁用破折号 `——`、禁用滥用省略号 `……`、禁用“背熟它。照着做。别问为什么。”类短句句号排比、禁用“你真听话 / 请留下 / 已售出：你 / 这一次是真的 / 上一个上上个我”等中二网文怪谈套话；
     - 老板微信与顾客对话必须像真实镇海街口小便利店的普通打工人与夜班食客（多用逗号和空格，少打句号，自然接地气）；
     - 删掉 60% 以上多余的括号解说字幕（如开关门、搬箱子、听见脚步声、灯亮了——画面和声音已表达，不要写文字剧透！保留的主角反应改为极短自然口语，如 `打不开`、`跳闸了`、`谁在外面？`）；
     - 重写 4 个结局与结算页：去掉“违反守则 X 次”这种规则怪谈计分腔，结算页改为更像真实打工复盘的夜班记录（如“结账 / 补货 / 留下的三张纸条 / 今晚不对劲的时刻”）。
```

