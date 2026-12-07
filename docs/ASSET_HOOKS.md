# 《夜班 · 67超市》外置素材对接与热加载清单（ASSET_HOOKS）

> 所有外置素材均支持**热加载覆盖**，无需修改代码或重新构建：将音频放入 `assets/audio/`、贴图放入 `assets/tex/` 对应路径（打包版 `NightShift.exe` 亦可直接放在 EXE 同级 `assets/` 目录下），刷新或重启即可生效；文件缺失时自动优雅降级为 WebAudio 程序化合成音、程序化贴图与中文字幕，零报错运行。

---

## 一、动态 4 轨 BGM 音频路径（`js/audio.js`）

| 轨道名 | 外置文件路径 | 触发时机 | 推荐时长与节拍氛围 | 缺失时降级行为 |
| --- | --- | --- | --- | --- |
| `shift` | `assets/audio/bgm_shift.mp3` | 第一幕荒诞打工 / 无尽黑市休整 | 60~90s 循环，轻松魔性超市电子小调（115 BPM） | WebAudio 程序化电子风琴小调循环 |
| `chase` | `assets/audio/bgm_chase.mp3` | 第二幕红温追逐 / 无尽波次交战 | 60s 循环，140 BPM 紧迫贝斯鼓点 | WebAudio 140BPM 贝斯鼓点合成循环 |
| `boss` | `assets/audio/bgm_boss.mp3` | 第四幕胖小丑三阶段 Boss 战 | 60s 循环，155 BPM 史诗鬼畜电音 | WebAudio 155BPM 强节奏 Boss 电子循环 |
| `escape` | `assets/audio/bgm_escape.mp3` | 第五幕踹门骑电瓶车大逃亡 | 45s 循环，欢快明亮合成器飙车旋律 | WebAudio 明快冲刺合成器旋律 |

---

## 二、GPT-SoVITS 角色配音热加载路径（`js/voice.js` + `js/voice-data.js`）

> 完整 235 条台词见自动生成文档 [docs/VOICE_REQUESTS.md](file:///C:/Users/wangx/.gemini/antigravity/scratch/github-test/docs/VOICE_REQUESTS.md)。以下列出本次大改版**核心新增台词槽位**：

| 角色 | 台词 ID | 外置文件路径 | 字幕正文 | 触发时机 |
| --- | --- | --- | --- | --- |
| 小丑老板 | `clown_chase_1` | `assets/audio/voice/clown/clown_chase_1.mp3` | 不准下班！货架还没舔干净呢，回来干活！ | 第二幕红温追逐开启 |
| 小丑老板 | `clown_chase_2` | `assets/audio/voice/clown/clown_chase_2.mp3` | 敢跑？！我今天就让你见识一下什么叫67连锁老板的压迫感！ | 追逐加速 |
| 小丑老板 | `clown_boss_p1` | `assets/audio/voice/clown/clown_boss_p1.mp3` | 小样，还撬我仓库锁？看我把讲师也吹出来陪你练练！ | 第四幕 Boss Phase 1 |
| 小丑老板 | `clown_boss_p2` | `assets/audio/voice/clown/clown_boss_p2.mp3` | 67餐厅领域展开！今天谁不点碗大面，谁就别想出这个大门！ | 第四幕 Boss Phase 2 |
| 小丑老板 | `clown_boss_p3` | `assets/audio/voice/clown/clown_boss_p3.mp3` | 你小子拿过期牛奶糊我脸？！老子红温了！保安、讲师全给我上！ | 第四幕 Boss Phase 3 |
| 小丑老板 | `clown_slime` | `assets/audio/voice/clown/clown_slime.mp3` | 哎呀滑了滑了！这啥牌子酸奶这么粘啊！ | Boss 粘液满槽摔倒 |
| 小丑老板 | `clown_surrender` | `assets/audio/voice/clown/clown_surrender.mp3` | 行行行，姑奶奶算我怕了！大门钥匙给你，快骑你那小电驴滚蛋吧！ | Boss 0 HP 爆钥匙求饶 |
| 轮椅讲解师 | `lecturer_drift` | `assets/audio/voice/lecturer/lecturer_drift.mp3` | 注意前方盲区！老夫轮椅二档起步，涡轮飘移直接锁喉！ | 响应哨声高速漂移 |
| 轮椅讲解师 | `lecturer_bite` | `assets/audio/voice/lecturer/lecturer_bite.mp3` | 咔嚓！让你不交周报，先咬一口再说！ | 近身疯狂啃咬玩家 |
| 轮椅讲解师 | `lecturer_spin` | `assets/audio/voice/lecturer/lecturer_spin.mp3` | 哪个缺德鬼地上倒奶？！我轮椅打滑原地转圈啦！ | 中粘液弹或踩陷阱旋转打滑 |
| 火箭浣熊 | `rk_cage_hint` | `assets/audio/voice/rocket/rk_cage_hint.mp3` | 仓库那铁笼子锁锈透了，直接拿东西撬开！里面有把老伙计M870！ | 提示去后仓围笼夺枪 |
| 火箭浣熊 | `rk_market_open` | `assets/audio/voice/rocket/rk_market_open.mp3` | 波间休整20秒！火箭军火黑市开张，有零食的全都掏出来！ | 无尽模式黑市小摊开张 |
| 火箭浣熊 | `rk_escape` | `assets/audio/voice/rocket/rk_escape.mp3` | 钥匙到手了！去正门一脚踹开，骑上小电驴直接冲锋！ | 第五幕拿到大门钥匙 |
| MJ（玩家） | `mj_meme_67` | `assets/audio/voice/mj/mj_meme_67.mp3` | 67牛逼！这班我是上不了一点了！ | 梗轮盘 1 |
| MJ（玩家） | `mj_meme_mj` | `assets/audio/voice/mj/mj_meme_mj.mp3` | 我叫MJ，正宗蜘蛛侠披红围裙上早班，怎么了？！ | 梗轮盘 2 |
| MJ（玩家） | `mj_meme_help` | `assets/audio/voice/mj/mj_meme_help.mp3` | 救命啊哥们！胖小丑和轮椅讲师全冲我来了！ | 梗轮盘 3 |
| MJ（玩家） | `mj_meme_friendly` | `assets/audio/voice/mj/mj_meme_friendly.mp3` | 自己人别开枪！再喷我一屏幕都是奶了喂！ | 梗轮盘 4 |
| MJ（玩家） | `mj_milkface` | `assets/audio/voice/mj/mj_milkface.mp3` | 我靠！哪个缺德队友拿过期牛奶糊我一脸？！ | 糊脸特效触发 |
| MJ（玩家） | `mj_rescue_call` | `assets/audio/voice/mj/mj_rescue_call.mp3` | 我倒了！快按E拉我一把，还有20秒就变配料了！ | 联机倒地求救 |
| MJ（玩家） | `mj_rescue_ok` | `assets/audio/voice/mj/mj_rescue_ok.mp3` | 谢啦兄弟！反手就是一发M870！ | 被队友救起 |

---

## 三、AI 生图 / 外置写实贴图热覆盖路径（`js/textures.js` & `js/player-skins.js`）

| 模块 | 外置图片路径 | 建议分辨率 | 用途说明 |
| --- | --- | --- | --- |
| 员工外观 | `assets/tex/skins/mj_classic.png` | 512×512 PNG | 爱慕杰红蓝蜘蛛侠围裙印花覆盖贴图 |
| 员工外观 | `assets/tex/skins/mj_dark.png` | 512×512 PNG | 黑化共生体 MJ 围裙覆盖贴图 |
| 员工外观 | `assets/tex/skins/intern_67.png` | 512×512 PNG | 67超市金牌实习生围裙/反光背心贴图 |
| 员工外观 | `assets/tex/skins/milk_ranger.png` | 512×512 PNG | 奶娃冲锋手奶牛花纹围裙贴图 |
| 员工外观 | `assets/tex/skins/warehouse_king.png` | 512×512 PNG | 后仓搬砖战神战术背心贴图 |
| 超市海报/贴纸 | `assets/tex/paper_old.jpg` | 1024×1024 JPG | 清单背景纸张贴图 |
| 实拍商品货架 | `assets/tex/real_prod/*.jpg` | 512×512 JPG | 超市货架商品高清材质（已自动扫描加载） |
| 独立电台音乐 | `assets/audio/radio.mp3` | MP3 | 店内收音机实景曲目热替换 |
