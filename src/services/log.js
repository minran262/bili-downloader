// 运行日志（持久化 + 界面可看）
// 目的：真机出问题时能拿到「哪一步、什么 URL、curl rc、ffmpeg 输出」
// 实现约束（真机实测）：
//   - execShell 同步阻塞，所以写盘按「攒够一批再 flush」，避免拖慢下载轮询
//   - fs 没有 append，追加只能走 shell：printf '%s\n' 'a' 'b' >> file
//   - 日志放 /userdisk/bili_downloader/，与配置同目录，用 USB/SSH 都能直接拿
import { sh, q, statSize, rmrf, readText } from './shell.js';

export const LOG_DIR = '/userdisk/bili_downloader';
export const LOG_PATH = LOG_DIR + '/log.txt';
export const LOG_PREV = LOG_DIR + '/log.1.txt';

const MAX_BYTES = 400 * 1024;
const BATCH = 6;
const MAX_TAIL_LINES = 120;

let pending = [];
let memLines = [];
let wrote = 0;

function pad(n) {
  return n < 10 ? '0' + n : String(n);
}

function stamp() {
  const d = new Date();
  return (
    pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' +
    pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds())
  );
}

function push(line) {
  memLines.push(line);
  if (memLines.length > 300) memLines = memLines.slice(-300);
  pending.push(line);
}

// 把 pending 落到文件（同步；失败不影响主流程）
export function flush() {
  if (!pending.length) return;
  const lines = pending.slice();
  pending = [];
  try {
    if (wrote > 0 && wrote < BATCH * 4096) {
      // 轻量轮转：只在明显变大后偶尔查一次 size
    }
    const args = lines.map(function (l) { return q(l); }).join(' ');
    sh('printf \'%s\\n\' ' + args + ' >> ' + q(LOG_PATH));
    wrote += lines.length;
    if (wrote >= 40) {
      wrote = 0;
      checkRotate();
    }
  } catch (e) {}
}

let rotating = false;
async function checkRotate() {
  if (rotating) return;
  rotating = true;
  try {
    const sz = await statSize(LOG_PATH);
    if (sz > MAX_BYTES) {
      rmrf(LOG_PREV);
      sh('/bin/mv -f ' + q(LOG_PATH) + ' ' + q(LOG_PREV));
    }
  } catch (e) {}
  rotating = false;
}

// 写一行：tag 建议用短大写（DL/FF/CURL/IDX），msg 不要带换行
export function logLine(tag, msg) {
  let s = String(msg == null ? '' : msg).replace(/[\r\n]+/g, ' ');
  if (s.length > 220) s = s.slice(0, 220) + '…';
  push(stamp() + ' [' + tag + '] ' + s);
  if (pending.length >= BATCH) flush();
}

// 读最后 n 行（同步 shell 抓 tail，返回字符串数组）
export function tailLines(n) {
  const cnt = Math.max(10, Math.min(MAX_TAIL_LINES, Number(n) || 60));
  const tmp = '/tmp/_bd_tail.txt';
  sh('/bin/tail -n ' + cnt + ' ' + q(LOG_PATH) + ' > ' + q(tmp) + ' 2>/dev/null');
  return readText(tmp, 1500).then(function (t) {
    rmrf(tmp);
    if (!t) return [];
    return String(t).replace(/\r/g, '').split('\n').filter(function (x) { return x.length > 0; });
  });
}

// 清空（界面按钮）
export function clearLog() {
  pending = [];
  memLines = [];
  sh('/bin/rm -f ' + q(LOG_PATH) + ' ' + q(LOG_PREV));
  logLine('SYS', '日志已清空');
  flush();
}

// 一次任务的最简摘要行（下载成功/失败都用它收尾，便于 grep）
export function summary(kind, fields) {
  const parts = [];
  Object.keys(fields || {}).forEach(function (k) {
    const v = fields[k];
    if (v === undefined || v === null || v === '') return;
    parts.push(k + '=' + v);
  });
  logLine(kind, parts.join(' '));
  flush();
}
