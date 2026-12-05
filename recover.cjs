// 恢复脚本：设备一旦能被 adb 看到，就清掉循环自启的旧包并装干净的 1.0.7
// 用法：node recover.cjs
// 前置：笔上已打开 ADB 开关并插线；或 SSH 通道已恢复（此处只走 adb，最可靠）
const { execFileSync, spawnSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const ADB = 'C:\\Program Files\\scrcpy-win64-v3.3.3\\adb.exe';
const SN = 'ME81900008901070';
const APPID = '8001795325325326';
const AMR = path.join(__dirname, '8001795325325326.1_0_7.amr');

function adb(args, opts) {
  return spawnSync(ADB, ['-s', SN].concat(args), Object.assign({ encoding: 'utf8' }, opts || {}));
}

function waitDevice(maxSec) {
  const t0 = Date.now();
  while ((Date.now() - t0) / 1000 < maxSec) {
    const r = spawnSync(ADB, ['devices'], { encoding: 'utf8' });
    const out = String(r.stdout || '');
    if (out.indexOf(SN) >= 0 && out.indexOf('device') >= 0) return true;
    spawnSync('powershell', ['-NoProfile', '-Command', 'Start-Sleep -Milliseconds 1500']);
  }
  return false;
}

if (!fs.existsSync(AMR)) {
  console.error('缺少包: ' + AMR);
  process.exit(2);
}

console.log('等待设备出现（最多 10 分钟）…');
if (!waitDevice(600)) {
  console.error('设备未出现：请在笔上确认 ADB 开关已打开、线已插好');
  process.exit(1);
}
console.log('设备已连接');

// 1) 清掉可能残留的自启脚本（循环重启的根因之一）
adb(['shell', 'rm -f /userdisk/bd_restart.sh /userdisk/bd_fps.sh /tmp/bd_restart.log']);
console.log('已清理残留自启脚本');

// 2) 卸载旧包（带着冒烟自启的那版）
adb(['shell', 'miniapp_cli uninstall ' + APPID]);
console.log('已卸载旧包');

// 3) 装干净的 1.0.7
adb(['push', AMR, '/tmp/rel107.amr']);
const ins = adb(['shell', 'miniapp_cli install /tmp/rel107.amr']);
console.log('install => ' + String(ins.stdout || ins.stderr || '').slice(0, 200));

// 4) 冷启动一次，确认不再循环
adb(['shell', 'kill -9 $(pidof miniapp) 2>/dev/null']);
console.log('等 16 秒后启动…');
spawnSync('powershell', ['-NoProfile', '-Command', 'Start-Sleep -Seconds 16']);
adb(['shell', 'miniapp_cli start ' + APPID]);
spawnSync('powershell', ['-NoProfile', '-Command', 'Start-Sleep -Seconds 12']);
const log = adb(['shell', "grep -a 'BD mounted\\|BD list 20\\|BD fps' /userdata/applog/YD_PEN_APP.log | tail -n 6"]);
console.log('--- 启动日志 ---');
console.log(String(log.stdout || '').trim());
const pid = adb(['shell', 'pidof miniapp']);
console.log('miniapp pid=' + String(pid.stdout || '').trim() + '（30 秒后若 pid 变了说明又在重启）');
