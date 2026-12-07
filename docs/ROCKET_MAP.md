# 地图区域接入表 · 火箭浣熊

## 1. 当前状态

| 项 | 状态 |
|---|---|
| 使用的地图 | 便利店地图（`js/world.js`，基线提交 `8b04f1d`） |
| 上游超市地图 | 2026-12-07 核对：上游 `zzltdazhouzi/github-test` 只有 `main` 分支、HEAD 仍是 `8b04f1d`，没有超市地图分支，也没有相关 PR |
| 结论 | 在现有便利店地图上跑通完整玩法；超市地图合入后只需补数据（`W.rocketMap`），不改行为代码 |
| 验收 | 11 个自动化场景全部在便利店地图上通过（`qa/test_rocket.js`），详见 `docs/ROCKET_VERIFY.md` |

## 2. 接口：`W.rocketMap`

`js/rocket.js` 的 `init()`：

```js
MAP = (host.W && host.W.rocketMap) || NS.rocketData.MAP;
```

只要 `world.js` 在 `W` 上挂一个 `W.rocketMap`（结构与 `NS.rocketData.MAP` 相同），浣熊就改用新地图的数据。行为代码不读 `world.js` 的任何具体坐标，所有坐标都来自这张表。

### 结构

```js
W.rocketMap = {
  version: 1,
  source: '超市地图（world.js，提交 xxxx）',
  zones:   [ { id, name, rects: [[x0, z0, x1, z1], ...], nodes: ['路点名', ...] }, ... ],
  spots: {
    dance:    { x, z, yaw, zone, speaker: { x, y, z, yaw } },
    safe:     [ { node, name } ],
    exits:    [ { node, name } ],
    returns:  [ { node } ],
    mischief: [ { id, kind, zone, stand: [x, z], yaw, item: [x, y, z], floor: [x, z], hidden } ]
  },
  snacks: [ { id, x, y, z, zone, hint } ]
};
```

### 字段约束

| 字段 | 含义 | 约束 |
|---|---|---|
| `zones[].id` | 语义区域 ID | 唯一；情报措辞用 `name` |
| `zones[].name` | 玩家听到的区域名 | 2–4 个字；同时对应一条 `zone_<id>` 配音 |
| `zones[].rects` | 区域矩形 `[x0, z0, x1, z1]` | 坐标约定同 `world.js`：x 向东为正、z 向南（店门方向）为正，单位米；一个区域可以有多个矩形 |
| `zones[].nodes` | 该区域内的路点名 | 必须是 `game.js` 路点图 `WP` 里存在的节点；闲逛时从这些点里挑 |
| `spots.dance` | 首遇跳舞点 | 需要一块能站人的空地（半径 ≥ 0.6 m）；`speaker` 是音箱位置（世界声源） |
| `spots.safe[]` | 避险点 | 浣熊被怪物逼近时往这些点躲；至少 2 个，分布在不同区域 |
| `spots.exits[]` | 告老师出口 | 怪物跑去「告老师」的地方；至少 2 个，离玩家越远越好（`CFG.rescue.minExitDist` = 9 m） |
| `spots.returns[]` | 返回点 | 怪物找不到原路时的兜底返回点 |
| `spots.mischief[]` | 可捣乱商品点 | `stand` 是浣熊站位（不能落在碰撞体里，按半径 0.22 判定）、`item` 是商品在货架上的位置、`floor` 是落地位置；`kind` ∈ `can` / `glass` / `carton` / `bottle`；`hidden` 表示平时不可见（例如售货机里的罐子） |
| `snacks[]` | 棍母辣条固定放置点 | 少量（当前 5 个）；首遇点附近必须有一个 |

## 3. 当前便利店接入表

### 3.1 语义区域（9 个）

| id | 名称 | 矩形 | 区域内路点 |
|---|---|---|---|
| cashier | 收银台 | [-7.7, 0.6, -1.5, 5.6] | reg, stf, f0, f1 |
| drinks | 饮料区 | [5.6, 1.6, 7.7, 5.6] | a2s, f4 |
| dairy | 冷柜 | [-0.1, -6.0, 8.0, -4.9] | sN1, sN2, a1n, a2n |
| snacks | 货架中间 | [-1.2, -4.7, 5.6, 1.6] | a0n, a0s, a1n, a1s, sN0, sN1 |
| daily | 靠墙货架 | [5.6, -4.7, 7.7, 1.6] | a2n, a2s, sN2 |
| receiving | 收货间 | [-7.7, -11.7, -1.9, -6.2] | v1, v2, v3, v4, vl |
| corridor | 员工通道 | [-11.0, -9.0, -7.7, -6.2] | v5, h0, h1 |
| wc | 卫生间 | [-1.9, -11.7, 1.9, -7.4] | w1, w2, w3 |
| warehouse | 后仓 | [-23.7, -25.7, -8.5, -6.5] | e0–e4, m1–m3, x1–x3, d1–d3 |

### 3.2 活动点

| 类型 | 当前取值 |
|---|---|
| 首遇跳舞点 | 浣熊 (0.0, −2.0)、朝向 0.35；音箱 (0.52, 0, −2.62)；区域 snacks |
| 避险点 | reg 收银台下、vl 收货间角落、w3 卫生间隔间、rackW 仓库货架底 |
| 告老师出口 | m2 后仓深处、e4 后仓东侧、d2 卸货月台、h1 员工通道 |
| 返回点 | sDoor、v1、e0、a0n |

### 3.3 可捣乱商品点（7 个）

| id | kind | 区域 | 站位 | 商品位置 | 落地位置 |
|---|---|---|---|---|---|
| can_a | can | snacks | (−0.62, −1.2) | (−1.03, 0.725, −1.2) | (−0.55, −1.15) |
| glass_b | glass | snacks | (2.42, −0.6) | (1.97, 0.725, −0.6) | (2.45, −0.55) |
| carton_c | carton | snacks | (3.52, −3.0) | (4.03, 0.725, −3.0) | (3.6, −2.95) |
| bottle_w | bottle | daily | (6.95, −2.2) | (7.42, 0.735, −2.2) | (6.9, −2.15) |
| can_vend | can | drinks | (6.9, 3.7) | (7.22, 0.32, 3.7) | (6.85, 3.75)（hidden） |
| can_recv | can | receiving | (−6.5, −9.6) | (−7.02, 1.12, −10.0) | (−6.45, −9.9) |
| glass_wh | glass | warehouse | (−15.4, −11.8) | (−15.4, 0.62, −12.15) | (−15.4, −11.55) |

### 3.4 棍母辣条放置点（5 个）

| id | 位置 | 区域 | 提示 |
|---|---|---|---|
| s_dance | (0.62, 0.02, −2.32) | snacks | 首遇的音箱旁边 |
| s_front | (5.7, 0.02, 4.3) | drinks | 售货机脚下 |
| s_recv | (−4.4, 0.02, −9.6) | receiving | 收货间储物柜前 |
| s_wc | (0.35, 0.02, −9.3) | wc | 卫生间洗手台边 |
| s_wh | (−18.6, 0.02, −18.6) | warehouse | 后仓深处 |

工作奖励：第一次完成 `restock`（补货）与 `count`（盘点）各得 1 包（`CFG.snack.taskRewards`）。

## 4. 超市地图接入步骤

1. 在 `world.js` 里加 `W.rocketMap = {...}`（结构见第 2 节），坐标与路点名都填超市自己的；不要改 `js/rocket-data.js` 里的内置便利店数据。
2. 跑 `node qa/test_rocket.js <URL> nav`：检查路点存在、路点图连通、捣乱站位可站可达、出口与避险点可达、闲逛 60 秒不穿模不出界、不穿门。
3. 跑 `rescue_full`：确认救场窗口仍落在 `windowMin`–`windowMax`（10–15 秒）。窗口按「离开路程 + 停留 + 返回路程」计算，扩图后路程变长会被夹住，不会意外变成一分钟；如果超市明显更大，需要同时调 `CFG.rescue.leaveSpeed` 或 `windowMax`。
4. 跑 `intel`：确认区域名与实际位置对应，情报措辞不会把两个区域混在一起。
5. 跑 `checkpoint` 与 `original_flow`：确认存档、停电与盘点猎杀在超市地图上仍然正常。
6. 新增区域名要补一条 `zone_<id>` 短配音（生成方式同现有 9 条，见 `docs/ASSET_REQUESTS.md` 第 4 节）。

## 5. 尚待接入 / 属于地图侧的事项

| 事项 | 归属 | 说明 |
|---|---|---|
| 超市语义区域（收银区、饮料区、乳品冷柜、零食区、日化区、后仓、员工通道、卫生间） | 地图侧 | 当前便利店的 9 个区域与之一一对应（见 3.1）；超市按同名结构给数据即可 |
| 监控、藏身点、任务点、环境声 | 地图侧 | 浣熊不改动这些；接入后跑一遍 `original_flow` 确认没被影响 |
| 商品贴图与货架陈列 | 地图侧 + 素材 | 见 `docs/ASSET_REQUESTS.md` 第 3 节 |
| 扩图后的时间倍率与任务时长 | 地图侧 | 浣熊的关键计时全部走模拟时间，不依赖真实时间 |

## 6. 合并边界（给 Aurora 的冲突提示）

| 文件 | 本次改动 | 合并提示 |
|---|---|---|
| `js/world.js` | 无 | 超市地图只需新增 `W.rocketMap` 数据块 |
| `js/game.js` | 约 20 处接点、+194 / −11 行：`rocketHost` 接口、救场状态机（`tattleGate` / `tattleStart` / `updateTattle` / `tattleEnd` / `tattleFail`）、`updateHunt` 顶部的暂退分支、声音事件 `noiseEvent`、开门 `openDoorsAt`、存档快照与恢复、`NS.debug` 调试扩展 | 集中在文件后半段与主循环的少量位置；与地图改动冲突面小 |
| `js/audio.js` | +5 行：`A.ctx` / `A.bus` / `A.isMuted` 三个只读接口 | 不改原有音频逻辑 |
| `index.html` | +6 行：`#snack` HUD 与 4 个脚本标签 | 脚本顺序：world → entities → rocket-data → rocket-model → rocket-audio → rocket → game |
| `js/rocket-data.js`、`js/rocket-model.js`、`js/rocket-audio.js`、`js/rocket.js`、`assets/voice/`、`docs/` | 新增 | 独立文件，不与地图冲突 |
