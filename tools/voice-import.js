#!/usr/bin/env node
/* 夜班 · 67超市：配音导入管线（FFmpeg）
   正式配音由灵光AI 生成；这里负责：从视频提取音轨、裁剪对白、调音量、转成游戏用的单声道 MP3，并生成清单。

   用法：
     node tools/voice-import.js --list [--char clown] [--batch 1] [--json]        列出需要哪些配音
     node tools/voice-import.js --doc docs/VOICE_REQUESTS.md [--char clown]        生成配音需求表 + 灵光AI 提示词
     node tools/voice-import.js --template jobs.json [--char clown] [--batch 1]    生成导入任务模板
     node tools/voice-import.js --jobs jobs.json [--out assets/voice] [--force] [--dry]
     node tools/voice-import.js --ingest <目录> [--trim-silence] [--force]         整目录导入：<目录>/<角色>/<台词ID>[_2].<扩展名>
     node tools/voice-import.js --manifest [--out assets/voice]                    只重扫目录、重写清单
     node tools/voice-import.js --check [--out assets/voice]                       对照注册表检查覆盖率（不需要 ffmpeg）

   任务文件（JSON）：
   {
     "source": "D:/灵光AI/第一批",            // 源文件所在目录（默认是任务文件所在目录）
     "defaults": { "gain": 0, "normalize": true, "peak": -1.5, "trimSilence": true, "channels": 1, "rate": 44100, "bitrate": "96k" },
     "clips": [
       { "char": "clown", "id": "clown_open_1", "variant": 1, "file": "小丑_开场1.mp4", "start": 0.4, "end": 3.2 },
       { "char": "clown", "id": "clown_open_1", "variant": 2, "file": "小丑_开场1_重录.mp3", "start": 0, "dur": 2.9, "gain": -2 }
     ]
   }
   · start / end / dur 单位是秒，也可以写 "00:01:02.500"；不写 end 就截到文件结尾。
   · normalize：按峰值自动调到 peak（默认 -1.5 dBFS），再叠加 gain（dB）。
   · maxDur：单条最长保留多少秒（默认 120），防止写错范围时生成超长文件。
   · 输出：<out>/<角色>/<台词ID>.mp3（变体是 <台词ID>_2.mp3、<台词ID>_3.mp3……），随后重写 <out>/manifest.json。
   · 正式素材没导入的台词，游戏会静音运行、字幕照常、控制台如实报告；不会用占位音冒充。 */
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm'), cp = require('child_process');

var ROOT = path.resolve(__dirname, '..');
var NOTE = '正式配音素材（灵光AI 生成）。把 <角色>/<ID>.mp3 放进这个目录并运行 tools/voice-import.js 即可生效；缺失时静音运行、字幕照常。';
var MEDIA = /\.(mp3|wav|m4a|aac|flac|ogg|opus|mp4|mov|mkv|webm)$/i;

/* ---------- 参数 ---------- */
var argv = process.argv.slice(2), opt = { out: 'assets/voice' };
for (var i = 0; i < argv.length; i++) {
  var a = argv[i];
  if (a === '--char') opt.char = argv[++i];
  else if (a === '--batch') opt.batch = +argv[++i];
  else if (a === '--out') opt.out = argv[++i];
  else if (a === '--jobs') opt.jobs = argv[++i];
  else if (a === '--ingest') opt.ingest = argv[++i];
  else if (a === '--doc') opt.doc = argv[++i];
  else if (a === '--template') opt.template = argv[++i];
  else if (a === '--ffmpeg') opt.ffmpeg = argv[++i];
  else if (a === '--force') opt.force = true;
  else if (a === '--dry') opt.dry = true;
  else if (a === '--trim-silence') opt.trimSilence = true;
  else if (a === '--json') opt.json = true;
  else if (a === '--list' || a === '--manifest' || a === '--check' || a === '--help' || a === '-h') opt[a.replace(/^-+/, '')] = true;
  else { console.error('不认识的参数：' + a); process.exit(2); }
}
if (opt.help || !Object.keys(opt).some(function (k) { return ['list', 'doc', 'template', 'jobs', 'ingest', 'manifest', 'check'].indexOf(k) >= 0; })) {
  console.log(fs.readFileSync(__filename, 'utf8').split('*/')[0].replace(/^#![^\n]*\n/, '').replace(/^\/\* ?/, ''));
  process.exit(0);
}

/* ---------- 读注册表（浏览器脚本，在 vm 里跑） ---------- */
function loadVoice() {
  var sandbox = { console: console, location: { search: '' } };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  ['js/market-data.js', 'js/voice-data.js', 'js/rocket-data.js'].forEach(function (f) {
    var p = path.join(ROOT, f);
    if (!fs.existsSync(p)) return;
    try { vm.runInContext(fs.readFileSync(p, 'utf8'), sandbox, { filename: p }); }
    catch (e) { console.error('读取 ' + f + ' 失败：' + e.message); }
  });
  return sandbox.NS.voiceData;
}
var V = loadVoice();
if (!V || !V.lines) { console.error('读不到 js/voice-data.js 的台词注册表'); process.exit(1); }

function lineList() {
  var out = [];
  Object.keys(V.lines).forEach(function (id) {
    var l = V.lines[id];
    if (opt.char && l.char !== opt.char) return;
    if (opt.batch && l.batch !== opt.batch) return;
    out.push({ id: id, l: l, n: Math.max(1, l.variants || 1) });
  });
  var order = { rocket: 0, monster: 1, clown: 2, mj: 3, guard: 4, lecturer: 5, poodle: 6, duck: 7, thanos: 8, ironman: 9, strange: 10, antman: 11, dario: 12 };
  out.sort(function (x, y) { return (order[x.l.char] === undefined ? 99 : order[x.l.char]) - (order[y.l.char] === undefined ? 99 : order[y.l.char]) || (x.l.batch || 9) - (y.l.batch || 9) || (x.id < y.id ? -1 : 1); });
  return out;
}
function fileName(l, id, n) { return id + (n > 1 ? '_' + n : '') + '.mp3'; }
function spoken(l, n) { var k = (n || 1) - 1; return (l.vsay && l.vsay[k]) || l.say || l.text; }
function shown(l, n) { var k = (n || 1) - 1; return (l.vtext && l.vtext[k]) || l.text; }
function acting(l, n) { var k = (n || 1) - 1; return (l.vact && l.vact[k]) || l.act || '自然'; }
function flat(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
function cell(s) { return flat(s).replace(/\|/g, '\\|'); }

/* ---------- ffmpeg ---------- */
function run(bin, args) {
  var r = cp.spawnSync(bin, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return { code: r.status, out: r.stdout || '', err: r.stderr || '', enoent: r.error && r.error.code === 'ENOENT' };
}
function findBin(name, explicit) {
  var cands = [];
  if (explicit) cands.push(explicit);
  if (process.env[name.toUpperCase()]) cands.push(process.env[name.toUpperCase()]);
  cands.push(name);
  var local = process.env.LOCALAPPDATA;
  if (local) {                                                    // winget 装的 Gyan.FFmpeg
    var base = path.join(local, 'Microsoft', 'WinGet', 'Packages');
    try {
      fs.readdirSync(base).filter(function (d) { return /^Gyan\.FFmpeg/i.test(d); }).forEach(function (d) {
        var bb = path.join(base, d);
        fs.readdirSync(bb).forEach(function (v) { cands.push(path.join(bb, v, 'bin', name + '.exe')); });
      });
    } catch (e) { /* 没装就算了 */ }
  }
  for (var i = 0; i < cands.length; i++) {
    try { cp.execFileSync(cands[i], ['-version'], { stdio: ['ignore', 'pipe', 'pipe'] }); return cands[i]; }
    catch (e) { if (e && e.code !== 'ENOENT') return cands[i]; }
  }
  return null;
}
function needFfmpeg() {
  var bin = findBin('ffmpeg', opt.ffmpeg);
  if (!bin) { console.error('找不到 ffmpeg：装好并加入 PATH，或用 --ffmpeg <路径> 指定'); process.exit(1); }
  return bin;
}
function probeDuration(bin, file) {
  var r = run(bin, ['-hide_banner', '-i', file]), m = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(r.err || '');
  return m ? (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]) : 0;
}
function volume(bin, file) {
  var r = run(bin, ['-hide_banner', '-nostats', '-i', file, '-vn', '-af', 'volumedetect', '-f', 'null', '-']);
  var mx = /max_volume:\s*(-?[\d.]+) dB/.exec(r.err || ''), mean = /mean_volume:\s*(-?[\d.]+) dB/.exec(r.err || '');
  return { max: mx ? +mx[1] : null, mean: mean ? +mean[1] : null };
}
function sec(v) {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v === 'number') return v;
  var s = String(v).trim();
  if (/^[\d.]+$/.test(s)) return +s;
  var p = s.split(':').map(Number), t = 0;
  for (var i = 0; i < p.length; i++) t = t * 60 + (p[i] || 0);
  return t;
}

/* ---------- 文件名 → 台词 ID + 变体号 ----------
   台词 ID 本身就常以 _1 / _2 结尾（clown_open_1、guard_warn_2……），所以先问注册表，再按 _2、_3…… 的后缀拆。 */
function parseName(base, ch) {
  function known(id) { var l = V.lines[id]; return !!l && (!ch || l.char === ch); }
  if (known(base)) return { id: base, n: 1, known: true };
  var m = /^(.+)_([2-9]\d*)$/.exec(base);
  if (m && known(m[1])) return { id: m[1], n: +m[2], known: true };
  var m2 = /^(.+?)(?:_([2-9]\d*))?$/.exec(base);
  return { id: m2[1], n: m2[2] ? +m2[2] : 1, known: false };
}

/* ---------- 清单 ---------- */
function relDir(outDir) { return path.relative(ROOT, outDir).split(path.sep).join('/') + '/'; }
function buildManifest(outDir, bin) {
  var items = {};
  if (fs.existsSync(outDir)) {
    fs.readdirSync(outDir, { withFileTypes: true }).filter(function (e) { return e.isDirectory(); }).forEach(function (e) {
      var ch = e.name, dir = path.join(outDir, ch);
      fs.readdirSync(dir).filter(function (f) { return /\.mp3$/i.test(f); }).forEach(function (f) {
        var base = f.replace(/\.mp3$/i, ''), p = parseName(base, ch), key = ch + '/' + (p.known ? p.id : base);
        var dur = bin ? probeDuration(bin, path.join(dir, f)) : 0;
        (items[key] = items[key] || { files: [] }).files.push({ n: p.known ? p.n : 1, file: f, dur: Math.round(dur * 100) / 100 });
      });
    });
  }
  Object.keys(items).forEach(function (k) { items[k].files.sort(function (x, y) { return x.n - y.n; }); });
  return { version: 2, dir: relDir(outDir), generated: new Date().toISOString(), note: NOTE, items: items };
}
function writeManifest(outDir, bin) {
  var m = buildManifest(outDir, bin);
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(m, null, 1) + '\n', 'utf8');
  return m;
}
function coverage(m) {
  var need = 0, have = 0, missing = [], orphan = [], by = {};
  Object.keys(V.lines).forEach(function (id) {
    var l = V.lines[id], key = l.char + '/' + id, n = Math.max(1, l.variants || 1), got = m.items[key] ? m.items[key].files.length : 0;
    need += n; have += Math.min(got, n);
    by[l.char] = by[l.char] || { need: 0, have: 0, lines: 0, files: 0 };
    by[l.char].need += n; by[l.char].have += Math.min(got, n); by[l.char].lines++; by[l.char].files += got;
    if (got < n) missing.push(key + (n > 1 ? '（' + got + '/' + n + '）' : ''));
  });
  Object.keys(m.items).forEach(function (k) { if (!V.lines[k.split('/')[1]] || V.lines[k.split('/')[1]].char !== k.split('/')[0]) orphan.push(k); });
  return { need: need, have: have, missing: missing, orphan: orphan, by: by };
}
function printCoverage(m) {
  var c = coverage(m);
  console.log('覆盖率：' + c.have + ' / ' + c.need + ' 个音频（' + Object.keys(m.items).length + ' 条台词有素材，' + c.missing.length + ' 条待补）');
  Object.keys(c.by).forEach(function (ch) { var b = c.by[ch]; console.log('  ' + ch.padEnd(9) + (V.chars[ch] ? V.chars[ch].name : '').padEnd(14) + b.have + '/' + b.need + ' 音频，' + b.lines + ' 条台词'); });
  if (c.orphan.length) console.log('  清单里有注册表不认识的条目（游戏不会播放）：' + c.orphan.join(', '));
  return c;
}

/* ---------- 单条处理 ---------- */
function processClip(bin, job, defs, sourceDir, outDir) {
  var d = {}, k;
  for (k in defs) d[k] = defs[k];
  for (k in job) d[k] = job[k];
  var src = path.isAbsolute(d.file) ? d.file : path.resolve(sourceDir, d.file);
  if (!fs.existsSync(src)) return { ok: false, err: '找不到源文件 ' + src };
  var n = d.variant || 1, rel = path.join(d.char, fileName(V.lines[d.id] || { char: d.char }, d.id, n)), dst = path.join(outDir, rel);
  var srcDur = probeDuration(bin, src);
  if (!srcDur) return { ok: false, err: '读不到时长（文件损坏或没有音轨）：' + src };
  if (!opt.force && fs.existsSync(dst) && fs.statSync(dst).mtimeMs >= fs.statSync(src).mtimeMs) return { ok: true, skip: true, rel: rel, dur: probeDuration(bin, dst) };
  var start = sec(d.start) || 0, end = sec(d.end);
  if (end === null && d.dur !== undefined && d.dur !== null && d.dur !== '') end = start + sec(d.dur);
  if (end !== null && end <= start) return { ok: false, err: 'end 必须大于 start' };
  var chain = ['atrim=start=' + start + (end !== null ? ':end=' + end : ''), 'asetpts=PTS-STARTPTS'];
  if (d.trimSilence) chain.push('silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03', 'areverse', 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05', 'areverse');
  var ch = String(d.channels || 1), rate = String(d.rate || 44100);
  if (opt.dry) return { ok: true, dry: true, rel: rel, srcDur: srcDur, start: start, end: end };
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  var tmp = dst.replace(/\.mp3$/i, '.tmp.wav');
  var maxDur = Number(d.maxDur) || 120;                                 // 单条台词最长保留这么久，防止任务文件写错时生成超长临时文件
  var r1 = run(bin, ['-hide_banner', '-loglevel', 'error', '-y', '-i', src, '-vn', '-map', '0:a:' + (d.track || 0), '-af', chain.join(','), '-t', String(maxDur), '-ac', ch, '-ar', rate, tmp]);
  if (r1.code !== 0 || !fs.existsSync(tmp)) { try { fs.unlinkSync(tmp); } catch (e) { /* 没有临时文件 */ } return { ok: false, err: '裁剪 / 提取音轨失败：' + flat(r1.err).slice(0, 300) }; }
  var dur = probeDuration(bin, tmp), vol = volume(bin, tmp);
  if (!dur) { try { fs.unlinkSync(tmp); } catch (e) { /* 没有临时文件 */ } return { ok: false, err: '这一段没有声音（裁剪范围不对？）' }; }
  var gain = Number(d.gain) || 0, peak = vol.max;
  if (d.normalize !== false && vol.max !== null) gain += Math.max(-12, Math.min(18, (d.peak === undefined ? -1.5 : d.peak) - vol.max));
  var fi = d.fadeIn === undefined ? 0.01 : d.fadeIn, fo = d.fadeOut === undefined ? 0.03 : d.fadeOut;
  var chain2 = ['volume=' + gain.toFixed(2) + 'dB'];
  if (fi > 0) chain2.push('afade=t=in:st=0:d=' + fi);
  if (fo > 0 && dur > fo) chain2.push('afade=t=out:st=' + (dur - fo).toFixed(3) + ':d=' + fo);
  var r2 = run(bin, ['-hide_banner', '-loglevel', 'error', '-y', '-i', tmp, '-af', chain2.join(','), '-ac', ch, '-ar', rate, '-codec:a', 'libmp3lame', '-b:a', d.bitrate || '96k', dst]);
  try { fs.unlinkSync(tmp); } catch (e) { /* 已清理 */ }
  if (r2.code !== 0 || !fs.existsSync(dst)) return { ok: false, err: '转码失败：' + flat(r2.err).slice(0, 300) };
  return { ok: true, rel: rel, dur: probeDuration(bin, dst), gain: gain, peak: peak, srcDur: srcDur, start: start, end: end };
}

/* ---------- 各模式 ---------- */
if (opt.list) {
  var rows = lineList().map(function (r) {
    var l = r.l;
    return { file: r.l.char + '/' + r.id + '.mp3', char: l.char, id: r.id, variants: r.n, text: l.text, say: l.say, emo: l.emo || '', act: acting(l, 1), trigger: l.trigger || '', scene: l.scene || '', dur: l.dur, batch: l.batch, src: l.src, filter: l.filter };
  });
  if (opt.json) { console.log(JSON.stringify(rows, null, 1)); process.exit(0); }
  console.log('共 ' + rows.length + ' 条台词，' + rows.reduce(function (s, r) { return s + r.variants; }, 0) + ' 个音频');
  rows.forEach(function (r) {
    console.log([r.char + '/' + r.id + (r.variants > 1 ? ' ×' + r.variants : ''), '[' + r.batch + ']', r.src, r.dur + 's', r.text].join('\t'));
  });
}

if (opt.doc) {
  var list = lineList(), total = list.reduce(function (s, r) { return s + r.n; }, 0), chars = [];
  list.forEach(function (r) { if (chars.indexOf(r.l.char) < 0) chars.push(r.l.char); });
  var md = [];
  md.push('# 67超市 · 配音需求表与灵光AI 提示词');
  md.push('');
  md.push('> 本文件由 `node tools/voice-import.js --doc docs/VOICE_REQUESTS.md` 从 `js/voice-data.js`、`js/rocket-data.js` 自动生成，请勿手改。');
  md.push('> 共 ' + chars.length + ' 个角色、' + list.length + ' 条台词、' + total + ' 个音频（含变体）。正式素材未导入前，游戏静音运行、字幕照常。');
  md.push('');
  md.push('## 怎么用');
  md.push('');
  md.push('1. 把某条台词的提示词整段交给灵光AI，生成音频或视频。');
  md.push('2. 文件名按 `<角色>/<台词ID>.mp3` 放（变体是 `<台词ID>_2.mp3`、`<台词ID>_3.mp3`……），或者写一份任务文件用 `--jobs` 导入（支持从视频提取音轨、裁剪、调音量、转码）。');
  md.push('3. 导入：`node tools/voice-import.js --ingest <你的目录>`，或 `node tools/voice-import.js --jobs jobs.json`。');
  md.push('4. 检查：`node tools/voice-import.js --check` 看还差哪些。');
  md.push('');
  md.push('## 角色一览');
  md.push('');
  md.push('| 角色 | 台词 | 音频 | 首批(batch 1) | 说明 |');
  md.push('| --- | --- | --- | --- | --- |');
  chars.forEach(function (ch) {
    var ls = list.filter(function (r) { return r.l.char === ch; }), au = ls.reduce(function (s, r) { return s + r.n; }, 0), b1 = ls.filter(function (r) { return r.l.batch === 1; }).length;
    var c = V.chars[ch] || {};
    md.push('| ' + cell(c.name || ch) + ' | ' + ls.length + ' | ' + au + ' | ' + b1 + ' | ' + cell(c.needsSource ? '原梗未核实：只留接口，不配音' : (c.look || '')) + ' |');
  });
  md.push('');
  md.push('批次：1 = 首批（开场、任务、怪物核心台词），2 = 常规，3 = 彩蛋 / 低频。来源：`原梗` = MJ宇宙资料里查得到的原句（措辞不改）；`原梗改写` = 原句式按本作场景微调；`原创` = 本作原创演绎。');
  md.push('');
  chars.forEach(function (ch) {
    var c = V.chars[ch] || {}, ls = list.filter(function (r) { return r.l.char === ch; });
    md.push('## ' + (c.name || ch));
    md.push('');
    md.push('- 声线：' + (c.style || '待定'));
    md.push('- 设定：' + (c.look || ''));
    if (c.voice) md.push('- 开发期临时素材用的 TTS 音色（仅 `?devvoice=1`，不属于正式配音）：`' + c.voice + '`');
    if (c.needsSource) { md.push('- 在 MJ宇宙资料里查不到这个角色：保留接口，不写台词、不配音。'); md.push(''); return; }
    md.push('');
    md.push('| 音频文件名 | 完整台词 | 情绪 | 表演要求 | 触发条件 | 使用场景 | 推荐时长 | 播放方式 | 批次 | 来源 |');
    md.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
    ls.forEach(function (r) {
      var l = r.l;
      for (var n = 1; n <= r.n; n++) {
        var say = spoken(l, n), show = shown(l, n);
        var text = say === show ? show : '字幕：' + show + '；配音：' + say;
        if (l.note) text += '（' + l.note + '）';
        md.push('| `' + ch + '/' + fileName(l, r.id, n) + '` | ' + cell(text) + ' | ' + cell(l.emo || 'neutral') + ' | ' + cell(acting(l, n)) + ' | ' + cell(l.trigger || '') + ' | ' + cell(l.scene || '') + ' | ' + (l.dur || V.est(say)) + ' 秒 | ' + cell(V.filters[l.filter] ? V.filters[l.filter].label : '原声') + ' | ' + l.batch + ' | ' + l.src + ' |');
      }
    });
    md.push('');
    md.push('### 灵光AI 提示词');
    md.push('');
    ls.forEach(function (r) {
      for (var n = 1; n <= r.n; n++) {
        md.push('#### `' + ch + '/' + fileName(r.l, r.id, n) + '`');
        md.push('');
        md.push('```text');
        md.push(V.promptFor(r.id, n));
        md.push('```');
        md.push('');
      }
    });
  });
  var docPath = path.resolve(ROOT, opt.doc);
  fs.mkdirSync(path.dirname(docPath), { recursive: true });
  fs.writeFileSync(docPath, md.join('\n'), 'utf8');
  console.log('已生成 ' + path.relative(ROOT, docPath) + '（' + chars.length + ' 个角色，' + list.length + ' 条台词，' + total + ' 个音频）');
}

if (opt.template) {
  var tpl = {
    source: './',
    defaults: { gain: 0, normalize: true, peak: -1.5, trimSilence: true, channels: 1, rate: 44100, bitrate: '96k' },
    clips: []
  };
  lineList().forEach(function (r) {
    for (var n = 1; n <= r.n; n++) {
      tpl.clips.push({ char: r.l.char, id: r.id, variant: n, file: '', start: 0, end: '', gain: 0, text: spoken(r.l, n), dur: r.l.dur });
    }
  });
  var tp = path.resolve(ROOT, opt.template);
  fs.mkdirSync(path.dirname(tp), { recursive: true });
  fs.writeFileSync(tp, JSON.stringify(tpl, null, 1) + '\n', 'utf8');
  console.log('已生成任务模板 ' + path.relative(ROOT, tp) + '（' + tpl.clips.length + ' 条；填好 file / start / end 后用 --jobs 导入）');
}

if (opt.jobs) {
  var jp = path.resolve(process.cwd(), opt.jobs), J = JSON.parse(fs.readFileSync(jp, 'utf8')), bin = needFfmpeg();
  var outDir = path.resolve(ROOT, opt.out), srcDir = J.source ? path.resolve(path.dirname(jp), J.source) : path.dirname(jp);
  var ok = 0, bad = 0, unknown = [];
  (J.clips || []).forEach(function (c) {
    if (!c.char || !c.id || !c.file) { bad++; console.log('  跳过（缺 char / id / file）：' + JSON.stringify(c)); return; }
    if (!V.lines[c.id]) unknown.push(c.id);
    var r = processClip(bin, c, J.defaults || {}, srcDir, outDir);
    if (!r.ok) { bad++; console.log('  ✗ ' + c.char + '/' + c.id + '：' + r.err); return; }
    ok++;
    if (r.skip) console.log('  · ' + r.rel + ' 已是最新，跳过');
    else if (r.dry) console.log('  ~ ' + r.rel + ' 源 ' + r.srcDur.toFixed(2) + 's，裁 ' + r.start + '–' + (r.end === null ? '结尾' : r.end));
    else console.log('  ✓ ' + r.rel + '  ' + r.dur.toFixed(2) + 's（源 ' + r.srcDur.toFixed(2) + 's，裁 ' + r.start + '–' + (r.end === null ? '结尾' : r.end) + '，增益 ' + (r.gain >= 0 ? '+' : '') + r.gain.toFixed(1) + ' dB，裁剪前峰值 ' + r.peak + ' dB）');
  });
  if (unknown.length) console.log('  注意：注册表里没有这些台词 ID（导入后游戏不会播放）：' + unknown.join(', '));
  if (!opt.dry) printCoverage(writeManifest(outDir, bin));
  console.log('完成：成功 ' + ok + '，失败 ' + bad + (opt.dry ? '（--dry：没有写任何文件）' : ''));
  if (bad) process.exitCode = 1;
}

if (opt.ingest) {
  var bin2 = needFfmpeg(), srcRoot = path.resolve(process.cwd(), opt.ingest), outDir2 = path.resolve(ROOT, opt.out);
  var files = [];
  (function walk(dir, rel) {
    fs.readdirSync(dir, { withFileTypes: true }).forEach(function (e) {
      var r = rel ? rel + '/' + e.name : e.name;
      if (e.isDirectory()) walk(path.join(dir, e.name), r);
      else if (MEDIA.test(e.name)) files.push(r);
    });
  })(srcRoot, '');
  var ok2 = 0, bad2 = 0, unknown2 = [];
  files.forEach(function (rel) {
    var parts = rel.split('/'), base = parts[parts.length - 1].replace(/\.[^.]+$/, '');
    var ch = parts.length >= 2 ? parts[parts.length - 2] : (V.lines[base] ? V.lines[base].char : null);
    if (!ch) { bad2++; console.log('  ✗ ' + rel + '：文件名不是台词 ID，也不在 <角色>/ 子目录下'); return; }
    var p = parseName(base, ch);
    if (!p.known) unknown2.push(ch + '/' + base);
    var r = processClip(bin2, { char: ch, id: p.known ? p.id : base, variant: p.known ? p.n : 1, file: path.join(srcRoot, rel), trimSilence: !!opt.trimSilence }, {}, srcRoot, outDir2);
    if (!r.ok) { bad2++; console.log('  ✗ ' + rel + '：' + r.err); return; }
    ok2++;
    if (r.skip) console.log('  · ' + r.rel + ' 已是最新，跳过');
    else console.log('  ✓ ' + r.rel + '  ' + r.dur.toFixed(2) + 's（源 ' + r.srcDur.toFixed(2) + 's，增益 ' + (r.gain >= 0 ? '+' : '') + r.gain.toFixed(1) + ' dB）');
  });
  if (unknown2.length) console.log('  注意：注册表里没有这些台词 ID（导入后游戏不会播放）：' + unknown2.join(', '));
  printCoverage(writeManifest(outDir2, bin2));
  console.log('完成：成功 ' + ok2 + '，失败 ' + bad2 + '（共扫描 ' + files.length + ' 个文件）');
  if (bad2) process.exitCode = 1;
}

if (opt.manifest) {
  var outDir3 = path.resolve(ROOT, opt.out);
  printCoverage(writeManifest(outDir3, needFfmpeg()));
  console.log('已重写 ' + relDir(outDir3) + 'manifest.json');
}

if (opt.check) {
  var outDir4 = path.resolve(ROOT, opt.out), mf = path.join(outDir4, 'manifest.json');
  var m4 = fs.existsSync(mf) ? JSON.parse(fs.readFileSync(mf, 'utf8')) : buildManifest(outDir4, null);
  printCoverage(m4);
}
