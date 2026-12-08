/* 夜班 · 67超市：5 套玩家外观配置 + 第一人称手掌配色 + 3D 玩家模型工厂（单机逃亡/未来联机通用） */
(function () {
  'use strict';
  var NS = (window.NS = window.NS || {});

  var SKINS = [
    {
      id: 'mj_classic',
      name: '爱慕杰（经典MJ蜘蛛侠）',
      badge: '#d92828',
      desc: '经典红蓝紧身衣 + 67超市黄围裙',
      coat: 0xc82328, pants: 0x1d4ea0, skin: 0xc82328, apron: 0xf4c430,
      sleeve: 0xc82328, glove: 0x1e4ea0
    },
    {
      id: 'mj_dark',
      name: '黑化共生体 MJ',
      badge: '#23262c',
      desc: '暗黑毒液战衣 + 白色蜘蛛纹 + 红围裙',
      coat: 0x16181e, pants: 0x111318, skin: 0x181a20, apron: 0xd93829,
      sleeve: 0x1c1f26, glove: 0xf1f3f5
    },
    {
      id: 'intern_67',
      name: '67超市金牌实习生',
      badge: '#2b8aef',
      desc: '蓝白便利店工服 + 荧光反光背心',
      coat: 0x2b6ec7, pants: 0x1f252e, skin: 0xe6b898, apron: 0xc8eb38,
      sleeve: 0x2b6ec7, glove: 0xe8ecf0
    },
    {
      id: 'milk_ranger',
      name: '奶娃冲锋手',
      badge: '#f5efe0',
      desc: '乳白连帽卫衣 + 奶牛斑点手套 + 护目镜',
      coat: 0xf4f0e4, pants: 0x2d323a, skin: 0xebc4a8, apron: 0x1e6fd9,
      sleeve: 0xf4f0e4, glove: 0x1e1e22
    },
    {
      id: 'warehouse_king',
      name: '后仓搬砖战神',
      badge: '#f0b429',
      desc: '黄色安全帽 + 迷彩战术背心 + 劳保手套',
      coat: 0x45583a, pants: 0x272a24, skin: 0xd9a780, apron: 0xe8a317,
      sleeve: 0x45583a, glove: 0xc97b36, hat: 0xf0c419
    }
  ];

  var ALIAS = {
    classic: 'mj_classic',
    stealth: 'mj_dark',
    goblin: 'warehouse_king',
    meme: 'milk_ranger'
  };

  var STORAGE_KEY = 'nightshift.skin';
  var currentId = 'mj_classic';
  try {
    var saved = localStorage.getItem(STORAGE_KEY);
    if (saved) currentId = ALIAS[saved] || saved;
  } catch (e) {}

  function get(id) {
    var real = ALIAS[id] || id || currentId;
    for (var i = 0; i < SKINS.length; i++) if (SKINS[i].id === real) return SKINS[i];
    return SKINS[0];
  }

  function set(id) {
    var sk = get(id);
    currentId = sk.id;
    try { localStorage.setItem(STORAGE_KEY, currentId); } catch (e) {}
    if (NS.weapons && NS.weapons.syncSkin) NS.weapons.syncSkin(sk);
    return sk;
  }

  function buildModel(id) {
    var sk = get(id);
    if (NS.npcModels && NS.npcModels.player) {
      var m = NS.npcModels.player(sk.id);
      if (sk.hat && window.THREE && m && m.parts && m.parts.head) {
        var hat = new window.THREE.Mesh(
          new window.THREE.SphereGeometry(0.145, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
          NS.lam ? NS.lam({ color: sk.hat }) : new window.THREE.MeshLambertMaterial({ color: sk.hat })
        );
        hat.position.y = 0.04;
        m.parts.head.add(hat);
      }
      if (NS.tex && NS.tex.loadHero && m && m.group) {
        NS.tex.loadHero('skins/' + sk.id + '.png', { repeat: false, noMaps: true }, function (rec) {
          if (!rec || !rec.tex || m.group.userData.disposed) return;
          m.group.traverse(function (o) {
            if (o.isMesh && o.userData && o.userData.isApron && o.material) {
              o.material.map = rec.tex;
              o.material.needsUpdate = true;
            }
          });
        });
      }
      return m;
    }
    return null;
  }

  NS.playerSkins = {
    list: function () { return SKINS.slice(); },
    get: get,
    set: set,
    current: function () { return get(currentId); },
    currentId: function () { return currentId; },
    buildModel: buildModel
  };
})();
