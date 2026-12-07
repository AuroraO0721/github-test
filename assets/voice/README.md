# 正式配音素材目录

- 目录结构：`assets/voice/<角色>/<台词ID>.mp3`；同一台词的变体是 `<台词ID>_2.mp3`、`<台词ID>_3.mp3`……
- 素材由灵光AI 生成后，用 `node tools/voice-import.js` 导入（支持从视频提取音轨、裁剪、调音量、转码，并自动更新 `manifest.json`）。
- 台词、角色、变体数量与提示词见 `docs/VOICE_REQUESTS.md`；清单格式见 `docs/VOICE_PIPELINE.md`。
- 素材缺失时游戏静音运行、字幕照常，控制台如实报告待补数量，不会用静音 / 蜂鸣 / 占位音冒充。
- 开发期临时素材（MiniMax TTS）放在 `assets/voice_dev/`，只有地址带 `?devvoice=1` 时才会读取，**不属于正式配音**。
