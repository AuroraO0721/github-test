/* 夜班 · 67超市：开场演出（小丑介绍工作）
   接在 game.js 自己的过场系统上：NS.opening.steps(intro) 返回「小丑三句 + 原有过场」的镜头表；
   NS.opening.update(dt) 每帧驱动小丑模型；NS.opening.stop() 收场（跳过过场时也会被调用）。
   台词正文在 js/voice-data.js（clown_open_1 / 2 / 3），字幕与配音走同一个注册表。 */
(function () {
  'use strict';
  var NS = window.NS, host = null, model = null, on = false, pose = 'idle';

  function text(id) { return NS.voice && NS.voice.text ? NS.voice.text(id) : ''; }
  function dur(id, min) { var d = NS.voice && NS.voice.dur ? NS.voice.dur(id) : 0; return Math.max(min, d + 0.9); }
  function say(id) { if (NS.voice) NS.voice.say(id, { subtitle: false, prio: 9, force: true, noCooldown: true }); }

  function spawn() {
    if (model || !host || !NS.npcModels || !NS.npcModels.clown) return;
    model = NS.npcModels.clown();
    model.group.position.set(0, 0, 7.7);
    model.group.rotation.y = 0;                       // 面朝店外（镜头方向）
    host.scene.add(model.group);
    on = true; pose = 'idle';
    host.emit('opening', {});
  }

  function steps(intro) {
    var C = [0, 1.45, 7.7];                            // 小丑站位：店门外
    return [
      { dur: 1.8, fade: 'in', cam: { a: [2.8, 1.8, 10.6, C[0], C[1], C[2]], b: [2.0, 1.72, 9.8, C[0], C[1], C[2]] }, onStart: spawn },
      { dur: dur('clown_open_1', 3.4), text: text('clown_open_1'), cam: { a: [2.0, 1.72, 9.8, C[0], C[1], C[2]], b: [1.3, 1.68, 9.2, C[0], C[1], C[2]] }, onStart: function () { pose = 'talk'; say('clown_open_1'); } },
      { dur: dur('clown_open_2', 6.6), text: text('clown_open_2'), cam: { a: [1.3, 1.68, 9.2, C[0], C[1], C[2]], b: [0.6, 1.64, 8.8, C[0], C[1], C[2]] }, onStart: function () { pose = 'talk'; say('clown_open_2'); } },
      { dur: dur('clown_open_3', 4.2), text: text('clown_open_3'), cam: { a: [0.6, 1.64, 8.8, C[0], C[1], C[2]], b: [0.15, 1.62, 8.5, C[0], C[1], C[2]] }, onStart: function () { pose = 'talk'; say('clown_open_3'); } }
    ].concat(intro || []);
  }

  function update(dt) {
    if (!on || !model) return;
    model.animate(dt, { pose: pose, speed: 0, talk: NS.voice && NS.voice.mouth ? NS.voice.mouth('clown') : 0, alert: false });
  }

  function stop() {
    if (model && host) host.scene.remove(model.group);
    model = null; on = false; pose = 'idle';
  }

  NS.opening = {
    init: function (h) { host = h; },
    steps: steps, update: update, stop: stop,
    active: function () { return on; }
  };
})();
