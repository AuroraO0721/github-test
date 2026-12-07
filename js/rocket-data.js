/* 夜班 · 火箭浣熊：配置、地图区域、台词与资源表
   —— 所有可调参数、坐标和文案都集中在这里，行为代码（rocket.js）不写死数字。
   地图接入：world.js 若提供 W.rocketMap（结构同 MAP），rocket.js 会优先使用它，
   这样超市地图合入后只需要补数据，不用改行为代码。详见 docs/ROCKET_MAP.md */
(function () {
  'use strict';
  var NS = (window.NS = window.NS || {});

  /* ---------------- 可调参数（首轮起点，按实际时间倍率与地图距离再调） ---------------- */
  var CFG = {
    rel: {
      start: 35, max: 100,
      perSnack: 20,            // 每包棍母辣条
      hourlyDecay: 4,          // 每个游戏内整点 -4；暂停 / 菜单不消耗（走模拟时间）
      tiers: [
        { min: 0,  id: 'cold',  label: '不太熟' },
        { min: 50, id: 'ok',    label: '肯搭把手' },
        { min: 75, id: 'close', label: '挺熟了' }
      ]
    },
    intel: {
      reportDelay: [2, 4],     // 观察到之后 2~4 个模拟秒才开口
      minGap: 15,              // 同类报告至少间隔 15 模拟秒
      staleAfter: 20,          // 超过 20 秒没再观察到：措辞变成"刚才"
      expireAfter: 45,         // 超过 45 秒：撤下，只在被问时说明是旧信息
      sightRange: 9,           // 它自己看见怪物的距离（需要视线）
      hearRange: 14,           // 它听见怪物脚步的距离（不需要视线，但受墙衰减）
      wallFactor: 0.55,        // 隔着墙 / 货架时听觉距离打折
      askCooldown: 6,          // 玩家主动问情报的最小间隔
      wantRel: 30              // 低于这个关系值，它懒得主动报告
    },
    rescue: {
      needRel: 50,             // 救场关系门槛
      cost: 18,                // 成功介入后扣交情（失败不扣）
      cooldown: 90,            // 冷却（模拟秒）
      reactSec: 1.0,           // 怪物听到名字后的反应停顿
      window: 12,              // 目标可用窗口：离开 + 停留 + 返回 的总时长
      windowMin: 10, windowMax: 15,
      shoutRange: 12,          // 叫名有效距离（受遮挡与声音可达性影响）
      wallFactor: 0.6,
      leaveSpeed: 3.2,         // 怪物跑向出口的速度（米/秒）
      perHunt: 1,              // 一次猎杀最多成功一次
      autoRel: 75,             // 高关系时允许克制地自主救场
      autoChance: 0.5,         // 自主救场的触发概率（每轮猎杀只掷一次）
      minExitDist: 9           // 出口离玩家至少这么远，否则换一个
    },
    mischief: {
      calmGap: [45, 90],       // 平静时每 45~90 秒才考虑一次
      telegraph: 1.3,          // 动作前兆时长：扒货架 / 伸手 / 蓄力跳
      quietDuration: 60,       // 劝它安静的持续时间（不能永久关闭个性）
      quietNeedRel: 60,
      protectAfterEscape: 20,  // 刚脱险后的一段时间内不捣乱
      huntChance: 0.4,         // 猎杀期间考虑捣乱的概率再打折（平静时才是主要来源）
      huntSafeDist: 9,         // 猎杀期间离怪物这么近就不惹事
      noise: { glass: 11, can: 8, carton: 5, bottle: 7 },
      noiseDecay: 0.6,         // 隔墙时声音强度打折
      investigate: 9           // 怪物循声调查的持续时间
    },
    snack: {
      maxCarry: 99,
      taskRewards: { restock: 2, count: 1, unload: 3, boss: 5 }   // 完成工作奖励棍母辣条（无尽黑市通用）
    },
    move: {
      walk: 1.15, run: 2.6, radius: 0.22,
      stuckSec: 1.2,           // 卡住多久后重规划
      softPush: 0.55           // 与玩家的软碰撞距离
    },
    voice: {
      rocket:  { voice: 'clever_boy',   speed: 1.05, pitch: 2 },
      monster: { voice: 'bingjiao_didi', speed: 0.92, pitch: -5 }
    },
    alert: {
      dangerDist: 8.5          // 怪物在这个距离内且看得见：立刻警觉、撤离
    },
    perf: {
      thinkHz: 5,              // 感知与决策频率
      offscreenHz: 1.5         // 离屏时的更新频率
    }
  };

  /* ---------------- 地图：语义区域与活动点（当前为便利店地图） ----------------
     坐标约定与 world.js 一致：x 向东为正，z 向南（店门方向）为正，单位米。
     nodes 是 game.js 里路点图（WP）的节点名；Aurora 的地图只要给出同名结构即可。 */
  var MAP = {
    version: 1,
    source: '便利店地图（world.js，基线 8b04f1d）',
    zones: [
      { id: 'cashier',  name: '收银台',   rects: [[-7.7, 0.6, -1.5, 5.6]],            nodes: ['reg', 'stf', 'f0', 'f1'] },
      { id: 'drinks',   name: '饮料区',   rects: [[5.6, 1.6, 7.7, 5.6]],              nodes: ['a2s', 'f4'] },
      { id: 'dairy',    name: '冷柜',     rects: [[-0.1, -6.0, 8.0, -4.9]],           nodes: ['sN1', 'sN2', 'a1n', 'a2n'] },
      { id: 'snacks',   name: '货架中间', rects: [[-1.2, -4.7, 5.6, 1.6]],            nodes: ['a0n', 'a0s', 'a1n', 'a1s', 'sN0', 'sN1'] },
      { id: 'daily',    name: '靠墙货架', rects: [[5.6, -4.7, 7.7, 1.6]],             nodes: ['a2n', 'a2s', 'sN2'] },
      { id: 'receiving', name: '收货间',  rects: [[-7.7, -11.7, -1.9, -6.2]],         nodes: ['v1', 'v2', 'v3', 'v4', 'vl'] },
      { id: 'corridor', name: '员工通道', rects: [[-11.0, -9.0, -7.7, -6.2]],         nodes: ['v5', 'h0', 'h1'] },
      { id: 'wc',       name: '卫生间',   rects: [[-1.9, -11.7, 1.9, -7.4]],          nodes: ['w1', 'w2', 'w3'] },
      { id: 'warehouse', name: '后仓',    rects: [[-23.7, -25.7, -8.5, -6.5]],        nodes: ['e0', 'e1', 'e2', 'e3', 'e4', 'm1', 'm2', 'm3', 'x1', 'x2', 'x3', 'd1', 'd2', 'd3'] }
    ],
    spots: {
      /* 首遇：零食货架中间的缺口，音箱在地上 */
      dance: { x: 0.0, z: -2.0, yaw: 0.35, zone: 'snacks', speaker: { x: 0.52, y: 0.0, z: -2.62, yaw: -0.5 } },
      /* 避险点：怪物靠近时它往这些地方躲 */
      safe: [
        { node: 'reg',   name: '收银台下' },
        { node: 'vl',    name: '收货间角落' },
        { node: 'w3',    name: '卫生间隔间' },
        { node: 'rackW', name: '仓库货架底' }
      ],
      /* 告老师出口：怪物跑出去"告老师"的地方 */
      exits: [
        { node: 'm2', name: '后仓深处' },
        { node: 'e4', name: '后仓东侧' },
        { node: 'd2', name: '卸货月台' },
        { node: 'h1', name: '员工通道' }
      ],
      /* 找不到原路时的返回点 */
      returns: [{ node: 'sDoor' }, { node: 'v1' }, { node: 'e0' }, { node: 'a0n' }],
      /* 可捣乱的商品点：kind 决定碎裂表现与声音强度 */
      mischief: [
        { id: 'can_a',    kind: 'can',    zone: 'snacks',    stand: [-0.62, -1.2],  yaw: -1.5708, item: [-1.03, 0.725, -1.2],  floor: [-0.55, -1.15] },
        { id: 'glass_b',  kind: 'glass',  zone: 'snacks',    stand: [2.42, -0.6],   yaw: 1.5708,  item: [1.97, 0.725, -0.6],   floor: [2.45, -0.55] },
        { id: 'carton_c', kind: 'carton', zone: 'snacks',    stand: [3.52, -3.0],   yaw: 1.5708,  item: [4.03, 0.725, -3.0],   floor: [3.6, -2.95] },
        { id: 'bottle_w', kind: 'bottle', zone: 'daily',     stand: [6.95, -2.2],   yaw: 1.5708,  item: [7.42, 0.735, -2.2],   floor: [6.9, -2.15] },
        { id: 'can_vend', kind: 'can',    zone: 'drinks',    stand: [6.9, 3.7],     yaw: 1.5708,  item: [7.22, 0.32, 3.7],     floor: [6.85, 3.75], hidden: true },
        { id: 'can_recv', kind: 'can',    zone: 'receiving', stand: [-6.5, -9.6],   yaw: -1.5708, item: [-7.02, 1.12, -10.0],  floor: [-6.45, -9.9] },
        { id: 'glass_wh', kind: 'glass',  zone: 'warehouse', stand: [-15.4, -11.8], yaw: 3.1416,  item: [-15.4, 0.62, -12.15],  floor: [-15.4, -11.55] }
      ]
    },
    /* 棍母辣条的固定放置点（少量）+ 工作奖励见 CFG.snack.taskRewards */
    snacks: [
      { id: 's_dance', x: 0.62,  y: 0.02, z: -2.32, zone: 'snacks',    hint: '首遇的音箱旁边' },
      { id: 's_front', x: 5.7,   y: 0.02, z: 4.3,   zone: 'drinks',    hint: '售货机脚下' },
      { id: 's_recv',  x: -4.4,  y: 0.02, z: -9.6,  zone: 'receiving', hint: '收货间储物柜前' },
      { id: 's_wc',    x: 0.35,  y: 0.02, z: -9.3,  zone: 'wc',        hint: '卫生间洗手台边' },
      { id: 's_wh',    x: -18.6, y: 0.02, z: -18.6, zone: 'warehouse', hint: '后仓深处' }
    ]
  };

  /* ---------------- 怪物设定（本次原创扩写） ----------------
     原游戏的"无面的人"不是 MJ 宇宙角色，所以这里给它配一个虚构的浮木（家长）名字，
     风格参照 MJ 宇宙"老一辈风格的名字"这一梗；不是任何现实人物或原梗人物姓名。 */
  var MONSTER = {
    floatName: '无建国',
    voice: 'bingjiao_didi'
  };

  /* ---------------- 台词与配音表 ----------------
     id 即事件 ID；file 是离线音频路径；dur 是没有音频文件时的字幕时长兜底（秒）。
     prio：0 闲聊 / 2 情报与回话 / 3 紧急预警、逃跑与怪物回话 / 4 救场喊名（高优先级会顶掉低优先级；同级排队）。
     完整阶梯见 docs/VOICE_PIPELINE.md。 */
  var LINES = {
    meet_1:        { who: 'rocket', text: '哎，来了来了！别挡着，我这段还没跳完呢。', emo: 'happy', prio: 0, dur: 3.4 },
    meet_2:        { who: 'rocket', text: '行吧，看你陪我跳了会儿——给根棍母辣条，我帮你盯着点。', emo: 'happy', prio: 0, dur: 4.6 },
    snack_1:       { who: 'rocket', text: '来根棍母辣条！就知道你懂我。', emo: 'happy', prio: 0, dur: 2.6 },   // 字幕与实际配音一致（音频读作「来根棍母辣条」）
    snack_2:       { who: 'rocket', text: '嚯，够味。说吧，想打听什么？', emo: 'happy', prio: 0, dur: 3.0 },
    snack_3:       { who: 'rocket', text: '再来一根！……咳，我是说，谢了啊。', emo: 'happy', prio: 0, dur: 3.0 },
    rel_up_1:      { who: 'rocket', text: '行啊，咱俩现在算朋友了，有事你吱声。', emo: 'happy', prio: 0, dur: 3.4 },
    rel_up_2:      { who: 'rocket', text: '你对我好，我记着呢。', emo: 'neutral', prio: 0, dur: 2.4 },
    rel_low:       { who: 'rocket', text: '最近也不见你表示表示，我凭啥帮你？', emo: 'angry', prio: 0, dur: 3.2 },
    intel_zone_1:  { who: 'rocket', text: '{zone}那边有动静，你小心点。', say: '那边有动静，你小心点。', pre: 'zone', emo: 'neutral', prio: 2, dur: 3.0 },
    intel_zone_2:  { who: 'rocket', text: '{zone}附近好像有东西，先别过去。', say: '附近好像有东西，先别过去。', pre: 'zone', emo: 'fearful', prio: 2, dur: 3.4 },
    intel_heard:   { who: 'rocket', text: '我刚听见{zone}那边有脚步声。', say: '我刚听见那边有脚步声。', pre: 'zone', emo: 'neutral', prio: 2, dur: 3.0 },
    intel_approach: { who: 'rocket', text: '它好像往你那边去了。', emo: 'fearful', prio: 3, dur: 2.4 },
    intel_urgent:  { who: 'rocket', text: '它朝你过来了，快躲！', emo: 'fearful', prio: 3, dur: 2.2 },
    intel_old:     { who: 'rocket', text: '刚才在{zone}，现在我没看见了。', say: '刚才在那边，现在我没看见了。', pre: 'zone', emo: 'neutral', prio: 2, dur: 3.0 },
    intel_none:    { who: 'rocket', text: '这阵子安静，我没发现啥。', emo: 'neutral', prio: 2, dur: 2.6 },
    intel_sign:    { who: 'rocket', text: '灯不对劲，{zone}那边要出事。', say: '灯不对劲，那边要出事。', pre: 'zone', emo: 'fearful', prio: 3, dur: 3.0 },
    refuse_rel:    { who: 'rocket', text: '咱俩还没那么熟，这忙我帮不了。', emo: 'neutral', prio: 2, dur: 2.8 },
    refuse_cd:     { who: 'rocket', text: '刚喊过一嗓子，嗓子还冒烟呢，等会儿。', emo: 'angry', prio: 2, dur: 3.2 },
    refuse_far:    { who: 'rocket', text: '它离得太远，我喊它听不见。', emo: 'neutral', prio: 2, dur: 2.8 },
    refuse_busy:   { who: 'rocket', text: '我这会儿真帮不上。', emo: 'neutral', prio: 2, dur: 2.2 },
    refuse_grab:   { who: 'rocket', text: '来不及了，它已经抓住你了！', emo: 'fearful', prio: 3, dur: 2.4 },
    refuse_used:   { who: 'rocket', text: '这一轮它记住了，再用这招没用。', emo: 'neutral', prio: 2, dur: 3.0 },
    call_name:     { who: 'rocket', text: '无建国——！你怎么又跑出来了！', emo: 'angry', prio: 4, dur: 2.8 },
    after_rescue_1: { who: 'rocket', text: '行了，它去告老师了，你抓紧。', emo: 'happy', prio: 3, dur: 2.8 },
    after_rescue_2: { who: 'rocket', text: '这一嗓子把我嗓子喊哑了，下回带辣条。', emo: 'neutral', prio: 2, dur: 3.2 },
    alert:         { who: 'rocket', text: '等等……有动静。', emo: 'surprised', prio: 3, dur: 2.0 },   // 危险预警：顶掉正在进行的闲聊；撤离那句排在它后面
    flee:          { who: 'rocket', text: '妈呀，它来了！', emo: 'fearful', prio: 3, dur: 1.8 },
    mischief_caught: { who: 'rocket', text: '不是我！我就是……路过！', emo: 'surprised', prio: 0, dur: 2.6 },
    quiet_ok:      { who: 'rocket', text: '行行行，我小声点，就一会儿啊。', emo: 'neutral', prio: 0, dur: 3.0 },
    quiet_refuse:  { who: 'rocket', text: '我凭啥听你的？我玩我的。', emo: 'angry', prio: 0, dur: 2.6 },
    stay_ok:       { who: 'rocket', text: '行，我在这儿待会儿。', emo: 'neutral', prio: 0, dur: 2.2 },
    leave_1:       { who: 'rocket', text: '我先溜达去了，有事喊我。', emo: 'happy', prio: 0, dur: 2.6 },
    m_react:       { who: 'monster', text: '你……你怎么知道这个名字！', emo: 'surprised', prio: 3, dur: 2.6 },
    m_tattle:      { who: 'monster', text: '我要去告老师！', emo: 'angry', prio: 3, dur: 2.0 },
    m_return:      { who: 'monster', text: '老师不在……我回来了。', emo: 'sad', prio: 3, dur: 2.6 }
  };
  /* 67 超市新翼的区域接进来（js/market-data.js）：浣熊的情报、避险与混响都能认得新区域 */
  var MD = NS.marketData;
  if (MD && MD.zones) MD.zones.forEach(function (z) { MAP.zones.push(z); });

  /* 区域名短音频：情报句由「区域名 + 句子主体」两段拼成，字幕显示整句 */
  MAP.zones.forEach(function (z) {
    LINES['zone_' + z.id] = { who: 'rocket', text: z.name, emo: 'neutral', prio: 2, dur: 0.9, zone: true };
  });
  /* 音频路径与注册：交给语音注册表（正式素材 assets/voice/<角色>/<ID>.mp3；?devvoice=1 时用开发期临时素材） */
  var VD = NS.voiceData;
  Object.keys(LINES).forEach(function (id) {
    var l = LINES[id];
    l.id = id;
    l.say = l.say || l.text;
    l.file = VD ? VD.file(l.who || 'rocket', id) : 'assets/voice/' + (l.who === 'monster' ? 'monster_' : 'rocket_') + id + '.mp3';
  });
  if (VD) { VD.addLines(LINES); VD.applyMeta(); }

  /* ---------------- 音乐与音效资源表 ---------------- */
  var ASSETS = {
    /* 首遇舞曲：《落泪》（康熙 & TOYOKI）的片段——"我真的特别爱你"是这首歌的第一句歌词，
       也是火箭浣熊跳舞梗的出处。素材由用户提供（梗视频原声），已按 docs/ASSET_REQUESTS.md 的规格处理：
       裁掉首尾静音、线性增益到 -16 LUFS、开头 0.1 秒淡入 / 结尾 0.3 秒淡出；37.4 秒，可循环。
       bpm 是实测值（后段自相关峰值 0.464 s / 0.232 s / 1.869 s，全段梳状评分 128.4）；舞蹈相位由
       rocket-audio.js 按音频时钟跟踪起音自动吸附。缺失时游戏不播音乐（浣熊照常跳舞），并在控制台如实报告。 */
    danceMusic: { file: 'assets/audio/rocket_dance.mp3', loop: true, gain: 0.55, bpm: 129, dur: 37.4, pending: false },
    voiceDir: 'assets/voice/'
  };

  NS.rocketData = { CFG: CFG, MAP: MAP, MONSTER: MONSTER, LINES: LINES, ASSETS: ASSETS };
})();
