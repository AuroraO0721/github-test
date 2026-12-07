/* 夜班 · 67超市：欢乐版开场演出（胖小丑大喇叭迎新，砍掉老版阴间 6 句）
   复用 game.js 过场系统：NS.opening.steps() 返回胖小丑迎新镜头，按 E/空格 可随时跳过。 */
(function () {
  'use strict';
  var NS = window.NS, host = null, model = null, on = false, pose = 'idle';

  function text(id) { return NS.voice && NS.voice.text ? NS.voice.text(id) : ''; }
  function dur(id, min) { var d = NS.voice && NS.voice.dur ? NS.voice.dur(id) : 0; return Math.max(min, d + 0.65); }
  function say(id) { if (NS.voice) NS.voice.say(id, { subtitle: false, prio: 9, force: true, noCooldown: true }); }

  function spawn() {
    if (model || !host || !NS.npcModels || !NS.npcModels.clown) return;
    model = NS.npcModels.clown();
    model.group.position.set(0, 0, 7.6);
    model.group.rotation.y = 0;
    host.scene.add(model.group);
    on = true; pose = 'idle';
    host.emit('opening', {});
  }

  function steps() {
    var C = [0, 1.45, 7.6];
    return [
      { dur: 1.4, fade: 'in', cam: { a: [2.4, 1.8, 10.6, C[0], C[1], C[2]], b: [1.6, 1.72, 9.6, C[0], C[1], C[2]] }, onStart: spawn },
      { dur: dur('clown_open_1', 3.0), text: text('clown_open_1') || '爱慕杰，我给你找到工作了！', cam: { a: [1.6, 1.72, 9.6, C[0], C[1], C[2]], b: [1.0, 1.68, 9.1, C[0], C[1], C[2]] }, onStart: function () { pose = 'talk'; say('clown_open_1'); } },
      { dur: dur('clown_open_2', 5.2), text: text('clown_open_2') || '这里是67超市，你必须在这里值夜班，不然王警卫和讲解师会配你！', cam: { a: [1.0, 1.68, 9.1, C[0], C[1], C[2]], b: [0.4, 1.64, 8.7, C[0], C[1], C[2]] }, onStart: function () { pose = 'talk'; say('clown_open_2'); } },
      { dur: dur('clown_open_3', 3.4), text: text('clown_open_3') || '工资用棍母辣条结算。干得多，拿得多！现在进去打卡！', cam: { a: [0.4, 1.64, 8.7, C[0], C[1], C[2]], b: [0, 1.66, 5.5, 0, 1.45, -2.0] }, onStart: function () { pose = 'talk'; say('clown_open_3'); } }
    ];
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
