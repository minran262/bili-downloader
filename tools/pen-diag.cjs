// 在笔上跑诊断命令（SSH），避免 PowerShell 引号地狱
const { execFileSync } = require('child_process');
const SSH = 'C:/Windows/System32/OpenSSH/ssh.exe';
const KEY = 'D:/pen_programs/adb-wifi/keys/id_ed25519';
const HOST = process.env.PEN_HOST || '192.168.31.232';

function sh(cmd, timeout) {
  return execFileSync(
    SSH,
    ['-F', 'none', '-n', '-o', 'StrictHostKeyChecking=no', '-o', 'UserKnownHostsFile=NUL',
     '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=8', '-o', 'LogLevel=ERROR',
     '-p', '2222', '-i', KEY, 'root@' + HOST, cmd],
    { encoding: 'utf8', timeout: timeout || 60000 }
  );
}

const cmds = [
  'D=/userdisk/bili_downloader/BV1yqWg6cE3S; F=/userdisk/Favorite/bili/BV1yqWg6cE3S',
  'for d in $D $F; do echo "=== $d ==="; echo "-- a.rc:"; cat $d/.dl_a.rc; echo "-- a.m4s head:"; head -c 220 $d/.dl_a.m4s | cat -v; echo; echo "-- v.rc:"; cat $d/.dl_v.rc; echo "-- ff.rc:"; cat $d/.dl_ff.rc; echo "-- ff.log:"; cat $d/.dl_ff.log; echo; done'
];
try {
  console.log(sh(cmds.join('; ')));
} catch (e) {
  console.log('ERR', String(e.stdout || ''), String(e.stderr || ''), e.message);
}
