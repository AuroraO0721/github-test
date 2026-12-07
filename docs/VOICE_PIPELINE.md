# 配音与语音管线

> 通用语音引擎（`js/voice.js`）把「台词 → 素材 → 空间音频 → 字幕 / 口型」做成数据驱动：新增角色或台词只改 `js/voice-data.js`，导入素材只跑 `tools/voice-import.js`，游戏逻辑不用动。
> 正式配音由灵光AI 生成。素材没导入之前，游戏静音运行、字幕照常、控制台如实报告待补数量；不会用静音片段、蜂鸣或占位音冒充。

## 1. 相关文件

| 文件 | 作用 |
| --- | --- |
| `js/voice-data.js` | 注册表：角色、台词、变体、滤镜、分区混响、事件反应、素材路径 |
| `js/voice.js` | 引擎：加载、变体随机、冷却、优先级 / 排队、空间音频、遮挡、滤镜、混响、字幕、口型、事件总线、NPC 自主对话 |
| `js/rocket-audio.js` | 火箭浣熊的音频：首遇舞曲（节拍跟踪）与捣乱音效；台词全部委托 `NS.voice` |
| `js/rocket-data.js` | 浣熊 / 无面的人 / 王警卫告老师的台词正文（由 `voice-data.js` 并入注册表） |
| `assets/voice/` | 正式配音素材（灵光AI）与 `manifest.json` |
| `assets/voice_dev/` | 开发期临时素材（不进仓库，仅地址带 `?devvoice=1` 时读取） |
| `tools/voice-import.js` | FFmpeg 导入管线、需求表 / 提示词生成、覆盖率检查 |
| `docs/VOICE_REQUESTS.md` | 每个角色的配音需求表与灵光AI 中文提示词（由工具自动生成，不要手改） |

## 2. 素材怎么被找到

1. 先读清单 `assets/voice/manifest.json`（v2）。清单里有这条台词，就只请求清单里列出的文件；清单里没有，就不发请求（避免 404 刷屏），按「素材缺失」处理。
2. 没有清单文件时，按注册表里声明的 `variants` 数量猜文件名。
3. 路径：`assets/voice/<角色>/<台词ID>.mp3`；同一台词的变体是 `<台词ID>_2.mp3`、`<台词ID>_3.mp3`……
4. 变体随机挑一个，不会连着重复同一个；变体可以有自己的字幕（`vtext`）和配音文本（`vsay`）。
5. 素材缺失：静音运行、字幕照常，控制台如实报告一次：`[语音] 正式配音素材缺失 N 个：…（静音运行，字幕照常；不会用静音 / 蜂鸣 / 占位冒充）`。
6. 没有素材的闲聊台词（`ambient`）既不出声也不出字幕；其余台词缺素材时字幕照常。

### 清单格式（v2）

```json
{
  "version": 2,
  "dir": "assets/voice/",
  "generated": "2026-12-07T10:59:36.282Z",
  "items": {
    "clown/clown_open_1": {
      "files": [
        { "n": 1, "file": "clown_open_1.mp3", "dur": 3.367 },
        { "n": 2, "file": "clown_open_1_2.mp3", "dur": 3.512 }
      ]
    }
  }
}
```

- `dur` 是文件实际时长（秒），字幕按它显示；没有 `dur` 时用解码后的 `AudioBuffer.duration`。
- 清单由 `tools/voice-import.js` 生成，不要手改。

## 3. 从灵光AI 到游戏

1. 看要做什么：`node tools/voice-import.js --list [--char clown] [--batch 1] [--json]`；
   完整需求表与提示词：`node tools/voice-import.js --doc docs/VOICE_REQUESTS.md`。
2. 用灵光AI 生成音频或视频。
3. 导入（二选一）：
   - 整目录：`node tools/voice-import.js --ingest <目录> [--trim-silence] [--force]`，目录结构是 `<目录>/<角色>/<台词ID>[_2].<扩展名>`；
   - 任务文件：`node tools/voice-import.js --template jobs.json` 生成模板，填好后 `node tools/voice-import.js --jobs jobs.json [--out assets/voice] [--force] [--dry]`。
4. 检查覆盖率：`node tools/voice-import.js --check`（不需要 ffmpeg）。只重扫目录、重写清单：`node tools/voice-import.js --manifest`。

任务文件示例：

```json
{
  "source": "D:/灵光AI/第一批",
  "defaults": { "gain": 0, "normalize": true, "peak": -1.5, "trimSilence": true, "channels": 1, "rate": 44100, "bitrate": "96k" },
  "clips": [
    { "char": "clown", "id": "clown_open_1", "variant": 1, "file": "小丑_开场1.mp4", "start": 0.4, "end": 3.2 },
    { "char": "clown", "id": "clown_open_1", "variant": 2, "file": "小丑_开场1_重录.mp3", "start": 0, "dur": 2.9, "gain": -2 }
  ]
}
```

- `start` / `end` / `dur` 单位是秒，也可以写 `"00:01:02.500"`；不写 `end` 就截到文件结尾。
- `normalize`：按峰值自动调到 `peak`（默认 -1.5 dBFS），再叠加 `gain`（dB）。
- `maxDur`：单条最长保留多少秒（默认 120），防止写错范围时生成超长文件。
- 管线用 FFmpeg 完成：从视频提取音轨、裁剪对白、调音量、转成游戏用的单声道 MP3；输出 `<out>/<角色>/<台词ID>.mp3`（变体 `<台词ID>_2.mp3`……），随后重写 `<out>/manifest.json`。
- 导入完成后游戏里立即生效，不需要改任何代码。
- ffmpeg 不在 PATH 里时用 `--ffmpeg <路径>` 指定。

## 4. 播放链路

`NS.voice.say(id, o)` 的流程：

1. 冷却：同一条台词在 `cooldown` 秒内不重复。
2. 选变体（见上）。
3. 通道占用判定：见第 5 节的优先级阶梯。
4. 真正开口时触发 `onStart`（字幕与口型从这一刻算起，排队中的台词不会提前出字幕）。
5. 建音频节点：滤镜链 → 距离增益 → 声像 → 分区混响发送。

### 空间音频

- 距离衰减：按 `1 - d / maxD` 做平滑衰减（默认 `maxD` 16 米），太远（增益 ≤ 0.01）时只有字幕 / 短信。
- 遮挡：从玩家到声源发三条射线（中心 + 两侧各 0.3 米），被墙 / 门 / 货架挡住的比例决定音量（默认穿墙保留 55%）与低通（挡住越多越闷）。
- 身后衰减：声源在玩家身后时再暗一点。
- 分区混响：按声源所在区域生成脉冲响应（货架吸音、瓷砖空旷、后仓最响），不用时自动断开。
- 滤镜：广播喇叭 / 电话 / 对讲机各有高通、中频提升、波形整形、低通与底噪；喇叭额外加一声短回声。

### 字幕与口型

- 字幕时长取自实际配音时长（清单 `dur` 或解码后的缓冲区时长），没有素材时按注册表的估算时长。
- 字幕也讲优先级：高优先级顶掉低优先级，低优先级排队（最多 2 条）。
- 口型：`NS.voice.mouth(角色)` 按台词进度做几个音节起伏，结尾收住。

### 自主对话与事件

- `NS.voice.converse(script, o)`：按脚本依次播放 NPC 之间的对话，带看门狗——某一句被顶掉、没轮到或素材没加载出来时，按预计结束时间兜底推进，一段对话不会卡死。
- 事件总线：`NS.voice.on(ev, fn)` / `NS.voice.emit(ev, data)`；注册表里的 `reactions` 表按事件触发角色反应（带冷却与概率）。
- 通道：`main`（主线）/ `conv`（自主对话）/ `react`（事件反应）/ `ambient`（闲聊）。

## 5. 优先级阶梯

| prio | 用途 | 例子 |
| --- | --- | --- |
| 0 | 闲聊 | 浣熊闲逛时的闲聊 |
| 1 | 常规 | NPC 事件台词、小丑例行电话（排队，不抢占） |
| 2 | 重要 | 浣熊情报与回话、玩家与浣熊的对话、NPC 自主对话、王警卫调查、小丑广播 |
| 3 | 紧急 | 浣熊预警与逃跑、怪物回话、王警卫发现与告老师、67餐厅强制事件 |
| 4 | 救场喊名 | `call_name` |

通道被占用时：`prio` 更高（或 `force` 且不是同一句）才顶掉当前台词；否则 `queue` 为真就排队（每通道最多 2 条），为假就丢弃。

## 6. 开发期临时素材

- 地址带 `?devvoice=1`（或页面里设了 `window.NS_VOICE_DEV`）时，引擎改读 `assets/voice_dev/` 与它的清单。
- 这是 MiniMax TTS 生成的临时素材，只用于开发期验证整条音频链路，**不属于正式配音**，也不进仓库（已在 `.gitignore` 里）。
- 不带 `?devvoice=1` 时永远只读正式素材目录。

## 7. 验证

- 覆盖率：`node tools/voice-import.js --check`。
- 导入管线自测（仓库外）：`node qa/voice_import_test.js` —— 用合成素材跑通「生成 → 导入 → 清单 → 覆盖率」全流程，20 / 20 通过。**真实灵光AI 素材尚未导入过，管线没有用真实素材跑过。**
- 语音引擎实机验证见 `docs/VERIFY.md`。
- 调试入口 `index.html?shot=…` 不会初始化音频（等同没点「开始」）；验证脚本里要手动调 `NS.audio.init(); NS.audio.resume(); NS.voice.preload()`。
