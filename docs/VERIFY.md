# 验证记录（《夜班 · 67超市》大改版）

本文件只记录**实际执行过**的验证命令、覆盖场景与实测输出。

## 一、双端无头 Chrome + 真实 WebSocket 联机全链路自动化测试

- **运行环境**：Windows 11 + `node v24.19.0`（零依赖 `tools/serve.js 8123`）+ Google Chrome (`--headless=new --use-angle=swiftshader --enable-webgl`)，同时打开 Tab A（房主）与 Tab B（客机）经 `/ws` 实时 WebSocket 互联，并通过 CDP `Network.responseReceived`、`Runtime.exceptionThrown`、`Runtime.consoleAPICalled` 监控全程错误。
- **执行脚本**：conversation scratch `verify_overhaul.mjs`（最后一次代码修改后执行通过，退出码 `0`）。

### 实测项目与结果

| 检查项 | 实测结果 | 观察细节 |
| --- | --- | --- |
| 局域网与 Radmin VPN 检测 (`/api/netinfo`) | **通过** | 返回 `{"ok":true,"ips":["26.180.23.146","192.168.0.100","172.19.240.1","198.18.0.1"],"preferred":"26.180.23.146","port":8123}`，Radmin `26.x` 自动第一优先 |
| 双人 WebSocket 开黑建房/加入 | **通过** | Tab A `peerCount() === 1`，Tab B `peerCount() === 1`，3D 蜘蛛侠队友与头顶名牌生成 |
| 喜剧开场 + Story Act 1 + BGM 切轨 | **通过** | 3 句胖小丑开场动画启动并用 `E` 跳过；双端同步进入 Act 1；`audio.getBgm() === 'shift'`；`graphBad() === []`（0 坏边） |
| MJ 热梗轮盘同步 (`B` + `1`) | **通过** | Tab A 触发轮盘 1，Tab B 实时收到气泡与 `"67"` 提示 |
| Act 2 追逐 + 轮椅漂移 | **通过** | `audio.getBgm() === 'chase'`，`modes.lecturerTurbo() === true` |
| Act 3 撬笼 + M870 射击/换弹/冷柜补弹 | **通过** | `cur === 'shotgun'`, `mag: 6 -> 5`, 换弹+牛奶冷柜补满回 `6 / 30` |
| 100 HP 体系 + 皮肤切换 + `slimeFX` 糊屏 + ADS | **通过** | `damagePlayer(30)` + `healPlayer(20)` 准确得到 `hp === 90`；`slimeFX.splashScreen` 触发 `<canvas id="slime-canvas">` 与 `#milkface.on` |
| 联机 20s 倒地求救与拉起 | **通过** | Tab B 触发倒地（`downed: true`, `over: false`），Tab A 收到坐标后执行 `rescueNearest()` 返回 `true`，Tab B `downed` 恢复 `false` |
| 3 阶段胖小丑 Boss + 可轰碎大碗面 + 爆钥匙 | **通过** | 击中 Boss 触发 Phase 2 (`hp: 253.1/420`, `domainOn: true`)；`damageBowl` 击碎巨型拌面破盾，继续轰炸后 Boss 投降爆钥匙切入 Act 5 |
| 第五幕踹门 + 小电驴（含联机拖挂购物车） + 颁奖台 | **通过** | `W.scooter.cart.visible === true`，3D 队友坐入购物车；驶过公路后弹出 `#awards.show`（含粘液大师 / 铁血拉人侠 / 摸鱼侠战绩） |
| 无尽模式 + 火箭黑市 + 武器升级 + 撤离弹窗 | **通过** | 第 1 波结束自动弹出 `#shop`，成功扣辣条购买并切换发射 `super_milk` / `sausage_cannon` / `mop_melee`，切换至 `#extract` 弹窗 |
| URL 直达参数 (`?mode=story&stage=boss`) | **通过** | 页面加载即跳过大厅直接进入 Boss 战并持有 M870 |
| 失败演出 (`failShow`) | **通过** | 正常渲染「你已被配」喷奶红肠结算画面 |
| 运行时异常 / 核心资源 404 | **0 错误** | `Errors A: []`，`Errors B: []`，页面 `#err` 横幅为空（仅可选外置覆盖槽位 `bgm_*.mp3` / `paper_old.jpg` 未放置时由 `fetch` 降级） |

## 二、配音文档自动生成核验

- 执行 `node tools/voice-import.js --doc docs/VOICE_REQUESTS.md`：
  - 输出：`已生成 docs\VOICE_REQUESTS.md（12 个角色，235 条台词，244 个音频）`。

## 三、未在本地运行的构建项（需在有 Go 环境机器/CI 完成）

- 本机未安装 Go 编译器，`tools/exe/server.go` 与 `tools/exe/main.go` 已做代码静态核对（零第三方库纯标准库 RFC6455 WebSocket），未在本地运行 `go build` / `NightShift.exe --smoke-test`（将由仓库 GitHub Actions `release.yml` 在 `windows-latest` Go 1.22 自动编译构建）。
- 外置音频素材（`assets/audio/bgm_*.mp3` 与新增 GPT-SoVITS `.mp3`）与 AI 皮肤贴图（`assets/tex/skins/*.png`）尚未放入仓库，当前均由 WebAudio 合成音、中文字幕与程序化 3D 贴图无缝兜底。
