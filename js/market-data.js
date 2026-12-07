/* 夜班 · 67超市：地图扩展数据（纯数据，不依赖 DOM / three）
   所有新区域的坐标、墙体、路点、交互点、商品与工作都集中在这里。
   js/market-world.js 只按这份数据搭几何体；js/npc-*.js 只按这份数据安排行为。
   坐标约定与 world.js 一致：x 向东为正，z 向南（店门方向）为正，单位米；墙面厚 0.2。
   现有地图（便利店）保持不动，新翼通过两个门洞接入：
     · 卖场东墙拱门（x 8.0~8.4, z 1.0~2.8）→ 生鲜区 → 冷冻区 → 服务过道 → 后区通道
     · 仓库东墙门洞（x -8.4~-8.0, z -14.2~-13.2）→ 后区通道
   后区通道南侧是监控室，北侧是员工休息室 / 老板办公室 / 卸货区。 */
(function () {
  'use strict';
  var NS = (window.NS = window.NS || {});
  var M = { version: 1, name: '67超市' };

  /* ---------- 可行走矩形：game.js 的 inWorld() 在原有三块之外追加这些 ---------- */
  M.walk = [
    [7.6, 1.0, 8.6, 2.8],          // 卖场东墙拱门
    [8.4, -6.5, 16.4, 6.3],         // 东块：生鲜区 + 冷冻区
    [8.6, -12.45, 10.6, -6.3],      // 服务过道
    [1.6, -12.45, 8.6, -6.3],       // 监控室
    [-8.0, -20.4, 10.6, -12.3],     // 后区通道 + 三个房间
    [-8.6, -14.2, -8.0, -13.2]      // 仓库东墙门洞
  ];

  /* ---------- 语义区域（追加到火箭浣熊的 MAP.zones；NPC / 混响 / 情报共用） ---------- */
  M.zones = [
    { id: 'fresh',     name: '生鲜区',     rects: [[8.6, -1.3, 16.2, 6.1]],    nodes: ['fb0', 'fb1', 'fb2', 'fa0', 'fa1', 'fa2'] },
    { id: 'frozen',    name: '冷冻区',     rects: [[8.6, -6.3, 16.2, -1.7]],   nodes: ['fz0', 'fz1', 'fz2', 'sv0'] },
    { id: 'service',   name: '服务过道',   rects: [[8.8, -12.45, 10.4, -6.5]], nodes: ['sv1', 'sv2'] },
    { id: 'cctv',      name: '监控室',     rects: [[1.8, -12.3, 8.4, -6.3]],   nodes: ['q0', 'q1', 'q2'] },
    { id: 'backhall',  name: '后区通道',   rects: [[-8.0, -14.2, 10.4, -12.45]], nodes: ['c0', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6'] },
    { id: 'lounge',    name: '员工休息室', rects: [[-8.0, -20.2, -2.8, -14.4]], nodes: ['l0', 'l1', 'l2'] },
    { id: 'office',    name: '老板办公室', rects: [[-2.6, -20.2, 4.2, -14.4]], nodes: ['b0', 'b1', 'b2', 'b3'] },
    { id: 'unloading', name: '卸货区',     rects: [[4.4, -20.2, 10.4, -14.4]], nodes: ['u0', 'u1', 'u2'] }
  ];
  /* ---------- 墙体：既是碰撞体也是网格。[x0, z0, x1, z1, 墙高] ---------- */
  M.walls = [
    /* 东块（西侧借用卖场东墙，见 M.cuts） */
    [8.4, -6.5, 9.0, -6.3, 3.2], [10.2, -6.5, 16.4, -6.3, 3.2],          // 北墙，留服务过道的门
    [16.2, -6.5, 16.4, 6.3, 3.2],                                          // 东墙
    [8.4, 6.1, 16.4, 6.3, 3.2],                                            // 南墙
    [8.4, -1.7, 11.6, -1.3, 3.2], [13.4, -1.7, 16.4, -1.3, 3.2],          // 生鲜 / 冷冻隔墙，中间留 1.8m 通道
    /* 服务过道 */
    [8.4, -12.45, 8.8, -6.5, 3.2],                                         // 西墙（同时是监控室东墙）
    [10.4, -12.45, 10.6, -6.5, 3.2],                                       // 东墙
    /* 监控室 */
    [1.6, -12.45, 1.8, -6.3, 3.2],                                         // 西墙（南侧借用卖场北墙）
    /* 后区通道 */
    [-8.0, -12.45, 4.2, -12.3, 3.2], [5.4, -12.45, 9.0, -12.3, 3.2], [10.2, -12.45, 10.6, -12.3, 3.2],   // 南墙，留监控室门与服务过道口
    [-8.0, -14.4, -6.2, -14.2, 3.2], [-5.2, -14.4, 0.4, -14.2, 3.2], [1.4, -14.4, 7.0, -14.2, 3.2], [8.0, -14.4, 10.6, -14.2, 3.2],   // 北墙，留三个房间的门
    [10.4, -14.4, 10.6, -12.3, 3.2],                                       // 东端
    /* 北侧三个房间 */
    [-8.0, -20.4, 10.6, -20.2, 3.2],                                       // 北墙
    [-2.8, -20.4, -2.6, -14.4, 3.2],                                       // 休息室 / 办公室
    [4.2, -20.4, 4.4, -14.4, 3.2],                                         // 办公室 / 卸货区
    [10.4, -20.4, 10.6, -14.4, 3.2]                                        // 卸货区东墙
  ];
  /* 要在现有墙体上开的门洞：world.js 里对应的碰撞体要按此切分，网格也要留缺口 */
  M.cuts = [
    { id: 'arch_east', collider: [8.0, -6.3, 8.4, 6.3], keep: [[8.0, -6.3, 8.4, 1.0], [8.0, 2.8, 8.4, 6.3]], note: '卖场东墙拱门' },
    { id: 'door_wh', collider: [-8.4, -26.4, -8.0, -12.1], keep: [[-8.4, -26.4, -8.0, -14.2], [-8.4, -13.2, -8.0, -12.1]], note: '仓库东墙门洞' }
  ];

  /* ---------- 门：只有这两扇是真正的门（会挡路、挡声音、会被推开），其余缺口都是敞开的 ----------
     hinge: 合页位置；width: 门扇宽；col: 关门时的碰撞体；openYaw: 全开时门扇绕 y 轴的转角（弧度） */
  M.doors = [
    { id: 'bossDoor', name: '老板办公室门', hinge: [0.4, -14.3], width: 1.0, col: [0.4, -14.4, 1.4, -14.2], openYaw: -1.45 },
    { id: 'cctvDoor', name: '监控室门', hinge: [4.2, -12.375], width: 1.2, col: [4.2, -12.45, 5.4, -12.3], openYaw: 1.45 }
  ];

  /* ---------- 房间：地板 / 天花板 / 灯（几何体由 market-world.js 生成） ---------- */
  M.rooms = [
    { id: 'fresh',     name: '生鲜区',     rect: [8.4, -1.5, 16.4, 6.3],    ceil: 3.2, floor: 'wetTile',  light: { x: 12.4, z: 2.4,  color: 0xdfe9ff, intensity: 0.9, range: 11 } },
    { id: 'frozen',    name: '冷冻区',     rect: [8.4, -6.5, 16.4, -1.5],   ceil: 3.2, floor: 'frostTile', light: { x: 12.4, z: -3.9, color: 0xcfe4ff, intensity: 0.8, range: 10 } },
    { id: 'service',   name: '服务过道',   rect: [8.4, -12.45, 10.6, -6.3], ceil: 3.2, floor: 'concrete', light: { x: 9.6,  z: -9.4, color: 0xffe6b8, intensity: 0.55, range: 8 } },
    { id: 'cctv',      name: '监控室',     rect: [1.6, -12.45, 8.4, -6.3],  ceil: 3.2, floor: 'carpet',   light: { x: 5.0,  z: -9.4, color: 0x9fd0ff, intensity: 0.5, range: 8 } },
    { id: 'backhall',  name: '后区通道',   rect: [-8.0, -14.4, 10.6, -12.3], ceil: 3.2, floor: 'concrete', light: { x: 1.0,  z: -13.3, color: 0xffe6b8, intensity: 0.6, range: 10 } },
    { id: 'lounge',    name: '员工休息室', rect: [-8.0, -20.4, -2.6, -14.2], ceil: 3.2, floor: 'lino',     light: { x: -5.4, z: -17.3, color: 0xffd9a0, intensity: 0.7, range: 8 } },
    { id: 'office',    name: '老板办公室', rect: [-2.8, -20.4, 4.4, -14.2], ceil: 3.2, floor: 'wood',     light: { x: 0.8,  z: -17.3, color: 0xffcf8a, intensity: 0.75, range: 8 } },
    { id: 'unloading', name: '卸货区',     rect: [4.2, -20.4, 10.6, -14.2], ceil: 4.2, floor: 'concrete', light: { x: 7.4,  z: -17.3, color: 0xf2f6ff, intensity: 0.8, range: 11 } }
  ];

  /* ---------- 路点：新翼内部 + 与现有路点图的连接 ---------- */
  M.nodes = {
    ar0: [7.5, 1.9],                                   // 卖场侧，拱门前
    fb0: [9.6, 1.9], fb1: [12.4, 1.9], fb2: [15.0, 1.9],
    fa0: [9.6, 4.8], fa1: [12.4, 4.8], fa2: [15.0, 4.8],
    fo0: [12.5, -1.5],                                 // 生鲜 / 冷冻之间的通道
    fz0: [9.6, -3.9], fz1: [12.5, -3.9], fz2: [15.0, -3.9],
    sv0: [9.6, -5.6], sv1: [9.6, -9.5], sv2: [9.6, -12.0],
    /* c0 / w0 贴着仓库东墙门洞的中线（门洞 z -14.2~-13.2，扣掉寻路半径 0.3 后中心只能走 z -13.9~-13.5） */
    c0: [-7.0, -13.6], c1: [-5.7, -13.3], c2: [-2.0, -13.3], c3: [0.9, -13.3], c4: [4.8, -13.3], c5: [7.5, -13.3], c6: [9.6, -13.3],
    w0: [-9.2, -13.7],                                 // 仓库侧，门洞内
    q0: [4.8, -11.4], q1: [6.6, -9.2], q2: [3.2, -9.2],
    l0: [-5.7, -15.4], l1: [-6.6, -18.4], l2: [-3.9, -18.4],
    b0: [0.9, -15.4], b1: [0.9, -18.0], b2: [3.2, -17.0], b3: [-1.6, -17.0],
    u0: [7.5, -15.4], u1: [7.5, -18.6], u2: [9.2, -17.2]
  };
  M.edges = [
    ['a2s', 'ar0'], ['ar0', 'fb0'], ['fb0', 'fb1'], ['fb1', 'fb2'], ['fb0', 'fa0'], ['fb1', 'fa1'], ['fb2', 'fa2'], ['fa0', 'fa1'], ['fa1', 'fa2'],
    ['fb1', 'fo0'], ['fo0', 'fz1'], ['fz0', 'fz1'], ['fz1', 'fz2'], ['fz0', 'sv0'], ['sv0', 'sv1'], ['sv1', 'sv2'], ['sv2', 'c6'],
    ['c0', 'c1'], ['c1', 'c2'], ['c2', 'c3'], ['c3', 'c4'], ['c4', 'c5'], ['c5', 'c6'], ['c0', 'w0'], ['w0', 'e2'],
    ['c4', 'q0'], ['q0', 'q1'], ['q0', 'q2'],
    ['c1', 'l0'], ['l0', 'l1'], ['l0', 'l2'],
    ['c3', 'b0'], ['b0', 'b1'], ['b0', 'b2'], ['b0', 'b3'],
    ['c5', 'u0'], ['u0', 'u1'], ['u0', 'u2']
  ];

  /* ---------- 交互点（世界坐标 y 为离地高度） ---------- */
  M.poi = {
    /* 生鲜区 */
    freshShelfA: [10.6, 0.95, 3.6], freshShelfB: [14.2, 0.95, 3.6], freshScale: [12.4, 1.0, 5.4],
    freshSpill: [13.2, 0.05, 1.2], freshSign: [9.0, 1.9, 5.9],
    /* 冷冻区 */
    freezerA: [11.2, 1.1, -5.9], freezerB: [14.6, 1.1, -5.9], walkIn: [15.9, 1.2, -3.9], frostSpill: [12.4, 0.05, -3.2],
    /* 监控室 */
    cctvDesk: [5.2, 1.05, -7.1], paMic: [3.0, 1.2, -7.1], breaker2: [2.1, 1.5, -9.6],
    /* 员工休息室 */
    lockerA: [-7.6, 1.2, -16.2], lockerB: [-7.6, 1.2, -18.2], sofa: [-4.6, 0.5, -19.4], water: [-3.2, 1.1, -15.2],
    /* 老板办公室 */
    bossDesk: [0.9, 0.85, -18.6], bossPhone: [1.9, 1.0, -18.6], bossSafe: [-2.2, 0.7, -19.6], bossRoster: [-1.9, 1.4, -15.0], bossPA: [3.6, 1.1, -19.4],
    /* 卸货区 */
    palletA: [6.2, 0.5, -16.4], palletB: [8.8, 0.5, -18.8], handTruck: [9.8, 0.8, -15.4], rollup: [7.4, 1.4, -20.2]
  };

  /* ---------- 可交互商品：火箭浣熊会打碎、顾客会拿、灭霸打响指会消失 ----------
     stand: 站位 [x,z]；yaw: 面向；item: 商品中心；floor: 掉落后的落点；kind 决定碎裂表现与声音强度 */
  M.shelves = [
    { id: 'fr_apple',  zone: 'fresh',  kind: 'produce', stand: [10.6, 3.0], yaw: 0,        item: [10.6, 0.95, 3.6], floor: [10.7, 2.9],  price: 2, name: '苹果' },
    { id: 'fr_milk',   zone: 'fresh',  kind: 'bottle',  stand: [14.2, 3.0], yaw: 0,        item: [14.2, 0.95, 3.6], floor: [14.3, 2.9],  price: 1, name: '牛奶' },
    { id: 'fr_sausage', zone: 'fresh', kind: 'carton',  stand: [12.4, 4.9], yaw: 3.1416,   item: [12.4, 0.95, 5.4], floor: [12.4, 4.8],  price: 2, name: '红肠' },
    { id: 'fr_egg',    zone: 'fresh',  kind: 'glass',   stand: [15.4, 1.2], yaw: -1.5708,  item: [15.9, 0.95, 1.2], floor: [15.3, 1.2],  price: 2, name: '鸡蛋' },
    { id: 'fz_dumpling', zone: 'frozen', kind: 'carton', stand: [11.2, -5.2], yaw: 3.1416,  item: [11.2, 1.0, -5.9], floor: [11.2, -5.1], price: 3, name: '速冻水饺' },
    { id: 'fz_ice',    zone: 'frozen', kind: 'bottle',  stand: [14.6, -5.2], yaw: 3.1416,  item: [14.6, 1.0, -5.9], floor: [14.6, -5.1], price: 2, name: '冰棍' },
    { id: 'un_box',    zone: 'unloading', kind: 'carton', stand: [6.2, -15.8], yaw: 3.1416, item: [6.2, 0.6, -16.4], floor: [6.2, -15.7], price: 0, name: '货箱' },
    { id: 'un_can',    zone: 'unloading', kind: 'can',    stand: [8.8, -18.2], yaw: 3.1416, item: [8.8, 0.6, -18.8], floor: [8.8, -18.1], price: 0, name: '罐头' }
  ];

  /* ---------- 埋伏 / 躲藏点（贵宾犬等待位、浣熊避险位、玩家躲藏位） ---------- */
  M.hideSpots = [
    { id: 'freezer',  zone: 'frozen',    node: 'fz2', x: 15.4, z: -2.4, fx: 14.4, fz: -2.4, yaw: -1.5708, kind: 'rack' },
    { id: 'freshbin', zone: 'fresh',     node: 'fa2', x: 15.4, z: 5.4,  fx: 14.4, fz: 5.4,  yaw: -1.5708, kind: 'bin' },
    { id: 'loungeLocker', zone: 'lounge', node: 'l2', x: -3.4, z: -19.6, fx: -3.4, fz: -18.6, yaw: 0, kind: 'locker' },
    { id: 'dockPallet', zone: 'unloading', node: 'u1', x: 9.6, z: -19.6, fx: 8.6, fz: -19.6, yaw: -1.5708, kind: 'pallet' }
  ];

  /* ---------- 工作（小丑发布；报酬单位是棍母辣条） ----------
     kind 决定玩法：carry 搬运 / hold 长按 / serve 收银 / fix 维修 / clean 清洁 / settle 结算 */
  M.jobs = [
    { id: 'restock_fresh', name: '生鲜理货', kind: 'carry', from: 'stock', to: 'freshShelfA', pay: 2, sec: 45, zone: 'fresh' },
    { id: 'replenish_frozen', name: '冷冻补货', kind: 'carry', from: 'stock', to: 'freezerA', pay: 2, sec: 50, zone: 'frozen' },
    { id: 'clean_fresh', name: '清理生鲜区', kind: 'clean', to: 'freshSpill', pay: 1, sec: 25, zone: 'fresh' },
    { id: 'clean_frost', name: '清理冷冻区', kind: 'clean', to: 'frostSpill', pay: 1, sec: 25, zone: 'frozen' },
    { id: 'unload', name: '卸货', kind: 'carry', from: 'palletA', to: 'stock', pay: 3, sec: 55, zone: 'unloading' },
    { id: 'fix_cctv', name: '维修监控', kind: 'fix', to: 'cctvDesk', pay: 3, sec: 75, zone: 'cctv', needs: 'ironman' },   // 75 秒：要留出「找到钢铁侠 → 付 2 包 → 他走过来修」的时间
    { id: 'fix_light', name: '检修照明', kind: 'fix', to: 'breaker2', pay: 2, sec: 35, zone: 'cctv' },
    { id: 'serve', name: '收银', kind: 'serve', to: 'register', pay: 1, sec: 90, zone: 'cashier' },
    { id: 'settle', name: '工资结算', kind: 'settle', to: 'bossDesk', pay: 0, sec: 0, zone: 'office' }
  ];

  /* ---------- 价格（单位：棍母辣条）。existing 指的是现有卖场的商品 ---------- */
  M.prices = { water: 1, chips: 2, oden: 3, noodleChoc: 5, noodleSausage: 5, milk: 1, sausage: 2, veg: 2, dumpling: 3, service: 2 };

  /* ---------- 监控机位（监控室用）：位置 + 朝向 ---------- */
  M.cams = [
    { id: 'cam_fresh',  pos: [8.9, 2.9, 5.8],   look: [13.5, 1.0, 0.5] },
    { id: 'cam_frozen', pos: [8.9, 2.9, -5.9],  look: [13.5, 1.0, -2.5] },
    { id: 'cam_hall',   pos: [-7.6, 2.9, -13.3], look: [6.0, 1.0, -13.3] },
    { id: 'cam_dock',   pos: [10.1, 3.6, -14.8], look: [6.5, 1.0, -18.5] }
  ];

  /* ---------- NPC / 经营用的站位（世界坐标 [x, z]） ---------- */
  M.spots = {
    doorOut: [0, 7.9],                 // 店门外（顾客入场 / 离场）
    doorIn: [0, 5.2],                  // 店内门厅
    cashier: [-4.0, 1.9],              // 收银员站位（玩家值守收银台时站这里）
    queue: [[-4.0, 3.75], [-3.1, 4.05], [-2.2, 4.35]],   // 顾客排队位（柜台南侧）
    duckTill: [-5.6, 3.4],             // 鸭子守收银台时的站位
    stock: [-9.85, -11.1],             // 仓库取货点（e1）
    bossDesk: [0.9, -18.0],            // 小丑在办公室的站位（b1）
    bossFront: [0.9, -15.4],           // 鸭子讨薪时站的位置（b0）
    bossStand: [-2.0, 2.4],            // 67餐厅领域：小丑站在拌面旁边
    food: [-3.0, 1.4]                  // 67餐厅领域：拌面放在这里（stf）
  };

  NS.marketData = M;
})();
