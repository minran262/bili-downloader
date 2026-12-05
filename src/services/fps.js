// 60fps：通过单文件 bind mount 覆盖只读的 /etc/miniapp/resources/cfg.json
// 框架在 Choreographer 构造时读 cfg 的 screen.fps_max，故必须「挂载后重启宿主」才生效。
//
// 注意（2026-12-05 踩坑）：shell.js 的 readText 返回 **Promise**，不是字符串。
// 早期版本按字符串用（out.indexOf / regex.exec）导致 is60() 恒 false、挂载状态读不到，
// 表现为「点 60 帧没反应」「点 30 帧不撤销」。这里全部改成 async/await。
import { sh, readText, writeTextAtomic } from './shell.js';
import { logWarn } from './storage.js';

export const CFG = '/etc/miniapp/resources/cfg.json';
export const BAK = '/userdisk/cfg30.bak';
export const C60 = '/userdisk/cfg60.json';
const MARK = '/userdisk/bili_downloader/fps60';
const TMP_PREFIX = '/tmp/_bd_fps_';
let seq = 0;

async function readOut(tmp) {
  let out = '';
  try {
    out = (await readText(tmp, 1500)) || '';
  } catch (e) {
    out = '';
  }
  return String(out);
}

async function run(cmd) {
  seq += 1;
  const tmp = TMP_PREFIX + seq + '.txt';
  const line = 'rm -f ' + tmp + '; ' + cmd + ' > ' + tmp + ' 2>&1; echo "RC=$?" >> ' + tmp;
  const r = sh(line);
  let out = await readOut(tmp);
  // 首次读偶尔拿到空/旧文件，重跑一次
  if (!out || out.indexOf('RC=') < 0) {
    sh(line);
    out = await readOut(tmp);
  }
  return { ok: r.ok, out: out, ms: r.ms };
}

// 当前 cfg 里的 fps_max（没有就是 30）
export async function fpsNow() {
  const r = await run('/bin/grep -o fps_max[^,}]* ' + CFG);
  const m = /fps_max"?\s*:\s*(\d+)/.exec(r.out || '');
  if (m) return Number(m[1]) || 30;
  return 30;
}

export async function is60() {
  try {
    const v = await fpsNow();
    return v >= 55;
  } catch (e) {
    return false;
  }
}

// 诊断：本进程视角看到的挂载与 cfg 内容（排查「应用与 SSH 看到的挂载不一致」）
export async function fpsDiag() {
  let mounts = '';
  let grep = '';
  try {
    const a = await run('cat /proc/mounts | grep cfg.json');
    mounts = String(a.out || '').replace(/RC=\d+/g, '').replace(/\n/g, ' ').slice(0, 120);
  } catch (e) {}
  try {
    const b = await run('grep fps_max ' + CFG);
    grep = String(b.out || '').replace(/RC=\d+/g, '').replace(/\n/g, ' ').slice(0, 60);
  } catch (e) {}
  return { mounts: mounts, grep: grep, is60: await is60() };
}

// 生成 60fps cfg 并挂载（幂等）；返回 {ok, out}
export async function mount60() {
  const script = [
    'set -e',
    '[ -f ' + BAK + ' ] || cp ' + CFG + ' ' + BAK,
    // 实测：dbuffer:true 时 60fps 会出现花屏/撕裂，这里同时关掉双缓冲
    'sed -e "s/\\"bpp\\": 32/\\"bpp\\": 32, \\"fps_max\\": 60/" -e "s/\\"dbuffer\\": true/\\"dbuffer\\": false/" ' + BAK + ' > ' + C60,
    'grep -q fps_max ' + C60 + ' || { echo GEN_FAIL; exit 2; }',
    'mountpoint -q ' + CFG + ' && umount ' + CFG + ' 2>/dev/null || true',
    'mount --bind ' + C60 + ' ' + CFG,
    'echo MOUNT_OK'
  ].join('\n');
  await writeTextAtomic('/userdisk/bd_fps.sh', script);
  const r = await run('/bin/sh /userdisk/bd_fps.sh');
  logWarn('BD fps mount ' + (r.ok ? 'ok' : 'fail') + ' ' + String(r.out || '').replace(/\n/g, ' ').slice(0, 90));
  return r;
}

// 撤掉挂载，回到 30fps（重启宿主后生效）
export async function unmount60() {
  const r = await run('umount ' + CFG + ' 2>/dev/null || /bin/busybox umount ' + CFG + ' 2>/dev/null; echo UNMOUNTED');
  logWarn('BD fps unmount ' + String(r.out || '').slice(0, 60));
  return r;
}

// 记录用户选择，便于下次启动提示「设置将在重启后生效」
export function savePref(on) {
  try {
    writeTextAtomic(MARK, on ? '1' : '0');
  } catch (e) {}
}

export function saveFpsPref(on) {
  return savePref(on);
}

export async function loadPref() {
  try {
    const t = await readText(MARK, 800);
    return String(t || '').trim() === '1';
  } catch (e) {
    return false;
  }
}

// 重启宿主并回到本应用（与 LoliMedia 刷新同一套做法：脚本落盘 + setsid，否则随宿主退出）
export function restartApp(appid) {
  const id = String(appid || '');
  const script = [
    '#!/bin/sh',
    'sleep 1',
    'kill -9 $(pidof miniapp) 2>/dev/null',
    'sleep 6',
    'miniapp_cli start ' + id + ' >/dev/null 2>&1',
    'echo DONE >> /tmp/bd_restart.log'
  ].join('\n');
  writeTextAtomic('/userdisk/bd_restart.sh', script);
  const r = sh('/bin/setsid /bin/sh /userdisk/bd_restart.sh > /tmp/bd_restart.log 2>&1 &');
  logWarn('BD restart self ' + (r.ok ? 'ok' : 'fail'));
  return r;
}
