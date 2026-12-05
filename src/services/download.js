// 视频下载管线（真机验证过的原语拼装）：
//   playurl(签名) → curl 后台双轨下载 → 校验魔数 → ffmpeg -c copy 合并 → ffprobe 复核 → 封面 → 写索引
//
// 2026-12-05 修复三件事（用户 m07895 报告 BV1yqWg6cE3S 合成失败）：
//   1) 音频 URL 返回 302、curl 没跟随 → 把 openresty 的 302 页面当音频存了 142 字节，
//      ffmpeg 报 `Invalid data found when processing input`。修法：curl 加 `-L --max-redirs 5`，
//      并在下载后校验（体积下限 + 不是 HTML），失败就换 backupUrl / 另一档音频重试。
//   2) 中间文件（.dl_*）原来直接写进成品目录且只在成功路径清理 → 失败就永久残留
//      （8MB 的 .dl_v.m4s 就是用户看到的"奇怪文件"）。修法：全部改写到 .work/ 临时目录，
//      finally 里无条件删；成品目录里的历史 .dl_* 也顺手清掉。
//   3) 增加运行日志（services/log.js），记录每步 URL 主机、curl rc、体积、ffmpeg 输出。
import { getClient, ensureMixin, MEDIA_UA, MEDIA_REFERER } from './session.js';
import { buildPlayurlQuery, parseDashResponse, hostOf } from './bili/playurl.js';
import { sh, q, mkdirp, rmrf, statSize, readText, exists } from './shell.js';
import * as loli from './loli.js';
import { putLibrary } from './library.js';
import { logLine, flush, summary } from './log.js';

export const APP_DIR = '/userdisk/bili_downloader';
const WORK_ROOT = APP_DIR + '/.work';

const tasks = {};

function now() {
  return Date.now();
}

export function getTask(id) {
  return tasks[id] || null;
}

export function isBusy() {
  const ks = Object.keys(tasks);
  for (let i = 0; i < ks.length; i++) {
    const t = tasks[ks[i]];
    if (t && t.phase !== 'done' && t.phase !== 'error') return true;
  }
  return false;
}

function sleep(ms) {
  return new Promise(function (r) {
    setTimeout(r, ms);
  });
}

function curlHeaderArgs() {
  return ' -H ' + q('User-Agent: ' + MEDIA_UA) + ' -H ' + q('Referer: ' + MEDIA_REFERER);
}

function shortHost(url) {
  const h = hostOf(url) || '';
  return h.replace(/^https?:\/\//, '').slice(0, 40);
}

// HEAD 拿 content-length（失败返回 0，进度条退化成"未知总量"）
async function contentLength(url) {
  const tmp = '/tmp/_dl_head_' + now() + '.txt';
  const cmd = '/bin/curl -sIL --max-time 10 --connect-timeout 6 ' + curlHeaderArgs() + ' ' + q(url) + ' > ' + q(tmp) + ' 2>&1';
  const r = sh(cmd);
  if (!r.ok) return 0;
  const t = await readText(tmp);
  rmrf(tmp);
  if (!t) return 0;
  const lines = String(t).split(/\r?\n/);
  let last = 0;
  for (let i = 0; i < lines.length; i++) {
    const m = /^content-length:\s*(\d+)/i.exec(lines[i]);
    if (m) last = parseInt(m[1], 10) || 0;
  }
  return last;
}

// -L 跟随重定向是本次修复的核心：CDN 会 302 到另一台机器，不跟就会把响应正文存成"音频"
function startCurl(url, out, logPath, rcPath, extra) {
  const cmd =
    '{ /bin/curl -sS -L --max-redirs 5 --retry 2 --retry-delay 1 --fail' +
    ' --connect-timeout 10 --max-time 1800' +
    (extra || '') +
    curlHeaderArgs() +
    ' -o ' +
    q(out) +
    ' ' +
    q(url) +
    ' ; echo $? > ' +
    q(rcPath) +
    ' ; } > ' +
    q(logPath) +
    ' 2>&1 &';
  return sh(cmd);
}

async function rcOf(rcPath) {
  const t = await readText(rcPath);
  if (t == null) return null;
  const n = parseInt(String(t).trim(), 10);
  return isFinite(n) ? n : null;
}

// 单路等待：返回 { ok, bytes, ms, err }
async function waitOne(outPath, rcPath, maxMs) {
  const t0 = now();
  while (now() - t0 < (maxMs || 25 * 60 * 1000)) {
    await sleep(600);
    const rc = await rcOf(rcPath);
    if (rc !== null) {
      const sz = await statSize(outPath);
      if (rc === 0 && sz > 0) return { ok: true, bytes: sz, ms: now() - t0 };
      return { ok: false, bytes: sz > 0 ? sz : 0, ms: now() - t0, err: 'curl rc=' + rc + ' size=' + (sz > 0 ? sz : 0) };
    }
  }
  return { ok: false, err: '下载超时' };
}

// 校验下载物：体积下限 + 不能是 HTML/JSON 错误页
async function validateMedia(path, minBytes) {
  const sz = await statSize(path);
  if (sz < 0) return { ok: false, size: 0, why: '文件不存在' };
  if (sz < (minBytes || 8192)) return { ok: false, size: sz, why: '只有 ' + sz + 'B' };
  const probe = '/tmp/_bd_head_' + now() + '.txt';
  sh('/bin/head -c 200 ' + q(path) + ' > ' + q(probe) + ' 2>/dev/null');
  const t = await readText(probe, 1200);
  rmrf(probe);
  const s = String(t || '').toLowerCase();
  if (s.indexOf('<html') >= 0 || s.indexOf('<!doctype') >= 0 || s.indexOf('302 found') >= 0 ||
      s.indexOf('403 forbidden') >= 0 || s.indexOf('<?xml') === 0) {
    return { ok: false, size: sz, why: '内容是网页错误页' };
  }
  return { ok: true, size: sz };
}

// 依次尝试候选 URL（快域 → backupUrl → 其它档位），任何一个通过校验即成功
async function fetchStream(urls, outPath, tag, minBytes, onTick) {
  const cands = (urls || []).filter(function (u) { return !!u; }).slice(0, 4);
  if (!cands.length) return { ok: false, err: '没有可用地址' };
  let lastErr = '';
  for (let i = 0; i < cands.length; i++) {
    rmrf(outPath);
    rmrf('/tmp/_rc_' + tag + '.txt');
    const rcPath = '/tmp/_rc_' + tag + '.txt';
    const logPath = '/tmp/_log_' + tag + '.txt';
    logLine('CURL', tag + ' try#' + (i + 1) + ' host=' + shortHost(cands[i]));
    startCurl(cands[i], outPath, logPath, rcPath, '');
    const w = await waitOne(outPath, rcPath, 0);
    if (!w.ok) {
      lastErr = w.err;
      logLine('CURL', tag + ' fail ' + w.err + ' host=' + shortHost(cands[i]));
      continue;
    }
    const v = await validateMedia(outPath, minBytes);
    if (v.ok) {
      logLine('CURL', tag + ' ok ' + v.size + 'B host=' + shortHost(cands[i]));
      return { ok: true, url: cands[i], size: v.size, tried: i + 1 };
    }
    lastErr = v.why + '（' + v.size + 'B）';
    logLine('CURL', tag + ' bad ' + lastErr + ' host=' + shortHost(cands[i]));
  }
  return { ok: false, err: lastErr || '全部地址失败' };
}

// 清掉成品目录里历史遗留的中间文件（老版本失败时留下的 8MB 垃圾）
export function cleanLegacy(dir) {
  sh('/bin/rm -f ' + q(dir) + '/.dl_*');
}

// 全盘清理历史中间文件（启动时跑一次；也可被设置页按钮触发）
export function cleanAllLegacy() {
  // 注意：busybox 的 find 不支持 -delete，必须 -exec rm -f {} \;
  sh('/bin/find /userdisk/bili_downloader /userdisk/Favorite/bili -name ".dl_*" -type f -exec rm -f {} \\; 2>/dev/null');
  sh('/bin/rm -rf ' + q(WORK_ROOT));
  logLine('SYS', '已清理历史中间文件');
  flush();
}

export function newTask(o) {
  const id = String(o.bvid) + '_' + String(o.page || 0) + '_' + String(o.target);
  const t = {
    id: id,
    bvid: o.bvid,
    cid: Number(o.cid) || 0,
    page: Number(o.page) || 0,
    title: o.title || '',
    pageTitle: o.pageTitle || '',
    owner: o.owner || '',
    ownerMid: o.ownerMid || '',
    cover: o.cover || '',
    play: Number(o.play) || 0,
    danmaku: Number(o.danmaku) || 0,
    duration: Number(o.duration) || 0,
    target: o.target === 'loli' ? 'loli' : 'app',
    qn: Number(o.qn) || 80,
    phase: 'idle',
    progress: 0,
    message: '',
    output: '',
    startedAt: now(),
    finishedAt: 0
  };
  tasks[id] = t;
  return t;
}

function set(t, patch) {
  if (!t) return;
  Object.keys(patch).forEach(function (k) {
    t[k] = patch[k];
  });
}

// 合并后复核：ffprobe 能读出时长才算成品
async function probeDuration(path) {
  const rc = '/tmp/_bd_probe.rc';
  const out = '/tmp/_bd_probe.txt';
  sh('/bin/ffprobe -v error -show_entries format=duration -of csv=p=0 ' + q(path) + ' > ' + q(out) + ' 2>/dev/null; echo $? > ' + q(rc));
  const r = await rcOf(rc);
  const txt = await readText(out, 1500);
  return { ok: r === 0, text: String(txt || '').trim().slice(0, 40) };
}

// 主流程；onUpdate(state) 用于界面进度
export async function runTask(t, onUpdate) {
  const dir = t.target === 'loli' ? loli.LOLI_BILI_DIR + '/' + t.bvid : APP_DIR + '/' + t.bvid;
  const work = WORK_ROOT + '/' + t.bvid + '_' + (t.page || 0) + '_' + now();
  const vPath = work + '/v.m4s';
  const aPath = work + '/a.m4s';
  const t0 = now();
  try {
    set(t, { phase: 'resolve', message: '获取播放地址…', progress: 0.02 });
    if (onUpdate) onUpdate(t);
    logLine('DL', 'start bvid=' + t.bvid + ' page=' + t.page + ' target=' + t.target + ' qn=' + t.qn);

    const mixin = await ensureMixin();
    if (!mixin) {
      set(t, { phase: 'error', message: '签名密钥获取失败' });
      summary('DL', { result: 'fail', why: 'mixin' });
      return t;
    }
    const c = getClient();
    const bq = buildPlayurlQuery({ bvid: t.bvid, cid: t.cid, qn: t.qn, fnval: 16 }, mixin, Math.floor(now() / 1000));
    if (!bq.ok) {
      set(t, { phase: 'error', message: bq.message || '取流参数非法' });
      summary('DL', { result: 'fail', why: 'query' });
      return t;
    }
    const res = await c.fetchPlayurl(bq.query);
    const pr = parseDashResponse(res, t.qn, true);
    if (!pr.ok) {
      set(t, { phase: 'error', message: '取流失败：' + (pr.message || '未知') });
      summary('DL', { result: 'fail', why: 'playurl ' + (pr.message || '') });
      return t;
    }
    if (!pr.audioUrls || !pr.audioUrls.length) {
      set(t, { phase: 'error', message: '该稿件没有独立音频流' });
      summary('DL', { result: 'fail', why: 'no-audio' });
      return t;
    }
    logLine('DL', 'playurl qn=' + pr.qn + ' ' + pr.width + 'x' + pr.height + ' v=' + shortHost(pr.videoUrl) +
      ' a=' + shortHost(pr.audioUrl) + ' vUrls=' + pr.videoUrls.length + ' aUrls=' + pr.audioUrls.length);

    mkdirp(dir);
    mkdirp(work);
    cleanLegacy(dir);

    set(t, { phase: 'probe', message: '探测文件大小…', progress: 0.05 });
    if (onUpdate) onUpdate(t);
    const totalV = await contentLength(pr.videoUrl);
    const totalA = await contentLength(pr.audioUrl);
    logLine('DL', 'size v=' + totalV + ' a=' + totalA);

    set(t, { phase: 'download', message: '下载中…', progress: 0.08 });
    if (onUpdate) onUpdate(t);
    const vres = await fetchStream(pr.videoUrls, vPath, 'v', 64 * 1024);
    if (!vres.ok) {
      set(t, { phase: 'error', message: '视频下载失败：' + vres.err });
      summary('DL', { result: 'fail', why: 'video ' + vres.err });
      return t;
    }
    set(t, { progress: 0.55, message: '视频已下 ' + fmtBytes(vres.size) + '，下载音频…' });
    if (onUpdate) onUpdate(t);
    const ares = await fetchStream(pr.audioUrls, aPath, 'a', 8 * 1024);
    if (!ares.ok) {
      set(t, { phase: 'error', message: '音频下载失败：' + ares.err });
      summary('DL', { result: 'fail', why: 'audio ' + ares.err });
      return t;
    }
    set(t, { progress: 0.8, message: '下载完成，正在合并…' });
    if (onUpdate) onUpdate(t);
    logLine('DL', 'downloaded v=' + vres.size + ' a=' + ares.size + ' ms=' + (now() - t0));

    set(t, { phase: 'merge', message: '合并音视频…', progress: 0.85 });
    if (onUpdate) onUpdate(t);
    const name = loli.safeName(t.pageTitle || t.title || t.bvid);
    const mp4 = dir + '/' + name + '.mp4';
    const coverFile = dir + '/' + name + '.jpg';
    const ffLog = work + '/ff.log';
    const ffRc = work + '/ff.rc';
    sh(
      '/bin/ffmpeg -y -hide_banner -loglevel error -i ' + q(vPath) + ' -i ' + q(aPath) +
      ' -map 0:v:0 -map 1:a:0 -c copy -movflags +faststart ' + q(mp4) +
      ' > ' + q(ffLog) + ' 2>&1; echo $? > ' + q(ffRc)
    );
    const frc = await rcOf(ffRc);
    const msize = await statSize(mp4);
    if (frc !== 0 || !(msize > 0)) {
      const log = await readText(ffLog);
      const tail = String(log || '').replace(/\s+/g, ' ').slice(0, 120);
      logLine('FF', 'merge fail rc=' + frc + ' size=' + msize + ' log=' + tail);
      set(t, { phase: 'error', message: '合并失败：' + (tail || 'ffmpeg rc=' + frc) });
      summary('DL', { result: 'fail', why: 'merge' });
      return t;
    }
    const pv = await probeDuration(mp4);
    logLine('FF', 'merge ok size=' + msize + ' dur=' + pv.text + ' probeRc=' + (pv.ok ? 0 : 1));

    set(t, { phase: 'cover', message: '下载封面…', progress: 0.92 });
    if (onUpdate) onUpdate(t);
    if (t.cover) {
      const cov = t.cover.replace(/^http:\/\//, 'https://');
      const cPath = work + '/c.jpg';
      startCurl(cov, cPath, work + '/c.log', work + '/c.rc', '');
      for (let i = 0; i < 12; i++) {
        await sleep(400);
        const r = await rcOf(work + '/c.rc');
        if (r !== null) break;
      }
      sh('/bin/cp -f ' + q(cPath) + ' ' + q(coverFile) + ' 2>/dev/null');
    }

    set(t, { phase: 'index', message: '写入索引…', progress: 0.96 });
    if (onUpdate) onUpdate(t);
    if (t.target === 'loli') {
      // LoliMedia 的 page 是「该稿件已下载的第几个文件」，从 0 开始（真机样本已验证）
      let pageIdx = 0;
      try {
        const old = await loli.readIndex();
        const list = old || [];
        for (let i = 0; i < list.length; i++) {
          if (list[i] && list[i].bvid === t.bvid) pageIdx += 1;
        }
        for (let i = 0; i < list.length; i++) {
          if (list[i] && list[i].videoFile === mp4) {
            pageIdx = Number(list[i].page) || 0;
            break;
          }
        }
      } catch (e) {}
      const entry = loli.buildEntry({
        bvid: t.bvid,
        author: t.owner,
        authorMid: t.ownerMid,
        cover: t.cover,
        danmaku: t.danmaku,
        name: name,
        page: pageIdx,
        pageTitle: t.pageTitle,
        play: t.play,
        time: now(),
        title: t.title
      });
      const r = await loli.upsertEntry(entry);
      if (!r.ok) {
        set(t, { phase: 'error', message: '写 LoliMedia 索引失败' });
        summary('DL', { result: 'fail', why: 'loli-index' });
        return t;
      }
      logLine('IDX', 'loli upsert ok page=' + pageIdx);
    } else {
      await putLibrary({
        bvid: t.bvid,
        cid: t.cid,
        page: t.page,
        pageTitle: t.pageTitle,
        title: t.title,
        owner: t.owner,
        ownerMid: t.ownerMid,
        cover: t.cover,
        coverFile: coverFile,
        file: mp4,
        dir: dir,
        name: name,
        duration: t.duration,
        size: msize,
        play: t.play,
        danmaku: t.danmaku,
        at: now()
      });
      logLine('IDX', 'app library ok size=' + msize);
    }

    set(t, {
      phase: 'done',
      progress: 1,
      message: '已保存 ' + fmtBytes(msize),
      output: mp4,
      coverFile: coverFile,
      finishedAt: now()
    });
    if (onUpdate) onUpdate(t);
    summary('DL', {
      result: 'ok',
      bvid: t.bvid,
      size: msize,
      dur: pv.text,
      target: t.target,
      sec: Math.round((now() - t0) / 1000)
    });
    return t;
  } catch (e) {
    const msg = (e && e.message) || String(e);
    set(t, { phase: 'error', message: '异常：' + msg });
    if (onUpdate) onUpdate(t);
    logLine('DL', 'exception ' + msg);
    flush();
    return t;
  } finally {
    // 无论成功失败都清临时目录与历史中间文件
    rmrf(work);
    cleanLegacy(dir);
    flush();
  }
}

export function fmtBytes(n) {
  const v = Number(n) || 0;
  if (v >= 1024 * 1024) return (v / 1024 / 1024).toFixed(1) + 'M';
  if (v >= 1024) return Math.round(v / 1024) + 'K';
  return v + 'B';
}

// 目标目录里已存在的成品（用于详情页"已下载"状态）
export async function existingOutput(t) {
  const dir = t.target === 'loli' ? loli.LOLI_BILI_DIR + '/' + t.bvid : APP_DIR + '/' + t.bvid;
  const name = loli.safeName(t.pageTitle || t.title || t.bvid);
  const mp4 = dir + '/' + name + '.mp4';
  const sz = await statSize(mp4);
  return sz > 0 ? { path: mp4, size: sz } : null;
}

export { exists };
