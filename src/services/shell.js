// shell + 文件原语（双后端：penio / 纯 JS）
//
// 这块是 P5 适配的核心，也是唯一需要碰系统能力的地方。两代固件的差别都是真机实测：
//
//   P5（RK3566 / 词典笔 778）
//     - 框架**没有 fs 模块**，也没有 X6 Pro 上那个 global.execShell
//     - 只有随包分发的原生模块 penio（libs/libjsapi_penio.so）：
//       execShell / readFile / writeFile / fileExists / fileSize / listDir / mkdirp
//     - 工具在 /usr/bin：curl / ffmpeg / ffprobe / test / miniapp_cli；
//       /bin 下只有 busybox 那批（base64 / mkdir / rm / mv / sh / chmod / sleep），/bin/test 干脆没有
//     - 宿主把 SIGCHLD 设成 SIG_IGN，execShell 的返回值不可信 —— 一律以命令写出的
//       rc 文件或产物文件为准（下载链路本来就是 `echo $? > rc` 落盘）
//
//   X6 / X7 Pro（RK3562）
//     - fs + global.execShell 都有，工具在 /bin
//     - penio 有就用（能力更全），没有就走纯 JS 老路
//
// 后端由 native.js 在启动时探测决定，这里只负责按后端分派。任一后端都不可用时
// 所有原语返回失败而不是抛错 —— 页面能正常渲染，再由页面给「固件缺少模块」的提示。
import { nativeApi } from './native.js';

function api() {
  return nativeApi();
}

// penio 后端对象（没有则 null）
function pn() {
  const a = api();
  return a && a.kind === 'penio' ? a.penio : null;
}

// global.execShell 实例（没有则 null）
function gl() {
  const a = api();
  return a && a.kind === 'js' ? a.g : null;
}

function fsApi() {
  const a = api();
  return a && a.kind === 'js' ? a.fs : null;
}

// ---------------------------------------------------------------- 工具路径
// 运行时探测：两代固件的 curl/ffmpeg/ffprobe/test 分别在 /usr/bin 和 /bin，
// 写死任何一边都会在另一边炸；探测一次后缓存。
const TOOL_CANDIDATES = [
  ['curl', '/usr/bin/curl', '/bin/curl'],
  ['ffmpeg', '/usr/bin/ffmpeg', '/bin/ffmpeg'],
  ['ffprobe', '/usr/bin/ffprobe', '/bin/ffprobe'],
  ['test', '/usr/bin/test', '/bin/test'],
  ['miniappCli', '/usr/bin/miniapp_cli', '/bin/miniapp_cli']
];

let _paths = null;

export function toolPaths() {
  if (_paths) return _paths;
  const out = {
    sh: '/bin/sh',
    base64: '/bin/base64',
    mkdir: '/bin/mkdir',
    rm: '/bin/rm',
    mv: '/bin/mv',
    chmod: '/bin/chmod',
    sleep: '/bin/sleep'
  };
  for (let i = 0; i < TOOL_CANDIDATES.length; i++) {
    const name = TOOL_CANDIDATES[i][0];
    const primary = TOOL_CANDIDATES[i][1];
    const fallback = TOOL_CANDIDATES[i][2];
    out[name] = exists(primary) ? primary : fallback;
  }
  _paths = out;
  return out;
}

// 兼容老写法：TOOL.curl 之类仍可用（首次访问时探测）
export const TOOL = {
  get curl() {
    return toolPaths().curl;
  },
  get ffmpeg() {
    return toolPaths().ffmpeg;
  },
  get ffprobe() {
    return toolPaths().ffprobe;
  },
  get test() {
    return toolPaths().test;
  },
  get miniappCli() {
    return toolPaths().miniappCli;
  },
  get sh() {
    return toolPaths().sh;
  },
  get base64() {
    return toolPaths().base64;
  },
  get mkdir() {
    return toolPaths().mkdir;
  },
  get rm() {
    return toolPaths().rm;
  },
  get mv() {
    return toolPaths().mv;
  },
  get chmod() {
    return toolPaths().chmod;
  },
  get sleep() {
    return toolPaths().sleep;
  }
};

// shell 单引号安全包裹（内部单引号转义成 '\''）
export function q(s) {
  return "'" + String(s == null ? '' : s).replace(/'/g, "'\\''") + "'";
}

// 工具路径集中修正：上游代码里散落着一堆写死的 /bin/curl、/bin/ffmpeg、/bin/test…
// 固件不同路径就不同，所有命令都过 sh()，在这里统一改写一次比逐个文件改字符串安全。
export function fixCmd(cmd) {
  let s = String(cmd == null ? '' : cmd);
  const t = toolPaths();
  const fix = [
    ['/bin/curl', t.curl],
    ['/bin/ffmpeg', t.ffmpeg],
    ['/bin/ffprobe', t.ffprobe],
    ['/bin/test', t.test],
    ['/bin/miniapp_cli', t.miniappCli]
  ];
  for (let i = 0; i < fix.length; i++) {
    const from = fix[i][0];
    const to = fix[i][1];
    if (from !== to && s.indexOf(from) >= 0) s = s.split(from).join(to);
  }
  return s;
}

// ---------------------------------------------------------------- 执行
// 同步执行，返回 { ok, ms }。注意 P5 上 ok 不可信（SIGCHLD=SIG_IGN），
// 需要真实结果时看 rc 文件 / 产物文件。
export function sh(cmd) {
  const t0 = Date.now();
  const line = fixCmd(cmd);
  const p = pn();
  if (p) {
    try {
      return { ok: p.execShell(line) === true, ms: Date.now() - t0 };
    } catch (e) {
      return { ok: false, ms: Date.now() - t0, err: (e && e.message) || 'throw' };
    }
  }
  const inst = gl();
  if (inst) {
    try {
      return { ok: inst.execShell(line) === true, ms: Date.now() - t0 };
    } catch (e) {
      return { ok: false, ms: Date.now() - t0, err: (e && e.message) || 'throw' };
    }
  }
  return { ok: false, ms: 0, err: 'no-backend' };
}

export function mkdirp(dir) {
  const p = pn();
  if (p) {
    try {
      return { ok: p.mkdirp(dir) === true };
    } catch (e) {
      return { ok: false, err: (e && e.message) || 'mkdirp' };
    }
  }
  return sh(toolPaths().mkdir + ' -p ' + q(dir));
}

export function rmrf(path) {
  return sh(toolPaths().rm + ' -rf ' + q(path));
}

export function exists(path) {
  const p = pn();
  if (p) {
    try {
      return p.fileExists(path) === true;
    } catch (e) {
      return false;
    }
  }
  const inst = gl();
  if (inst && typeof inst.fileExists === 'function') {
    try {
      return inst.fileExists(path) === true;
    } catch (e) {
      return false;
    }
  }
  // 最后兜底：纯 JS 固件用 test -f
  const r = sh('test -e ' + q(path));
  return r.ok === true;
}

// 读文本：penio 同步直读，纯 JS 走 fs.readFile（Promise），契约统一成 Promise
export function readText(path, timeoutMs) {
  return new Promise(function (resolve) {
    const p = pn();
    if (p) {
      try {
        const t = p.readFile(path);
        resolve(typeof t === 'string' ? t : null);
      } catch (e) {
        resolve(null);
      }
      return;
    }
    const fs = fsApi();
    if (fs) {
      let settled = false;
      const guard = setTimeout(function () {
        if (settled) return;
        settled = true;
        resolve(null);
      }, timeoutMs || 3000);
      try {
        const pr = fs.readFile(path);
        if (pr && pr.then) {
          pr.then(function (d) {
            if (settled) return;
            settled = true;
            clearTimeout(guard);
            resolve(typeof d === 'string' ? d : d == null ? '' : String(d));
          }).catch(function () {
            if (settled) return;
            settled = true;
            clearTimeout(guard);
            resolve(null);
          });
        } else {
          settled = true;
          clearTimeout(guard);
          resolve(null);
        }
      } catch (e) {
        settled = true;
        clearTimeout(guard);
        resolve(null);
      }
      return;
    }
    resolve(null);
  });
}

export function statSize(path) {
  return new Promise(function (resolve) {
    const p = pn();
    if (p) {
      try {
        const n = p.fileSize(path);
        resolve(typeof n === 'number' ? n : -1);
      } catch (e) {
        resolve(-1);
      }
      return;
    }
    const fs = fsApi();
    if (fs) {
      try {
        const pr = fs.stat(path);
        if (pr && pr.then) {
          pr.then(function (st) {
            if (!st) return resolve(-1);
            if (typeof st.size === 'number') return resolve(st.size);
            if (typeof st === 'number') return resolve(st);
            resolve(-1);
          }).catch(function () {
            resolve(-1);
          });
        } else {
          resolve(-1);
        }
      } catch (e) {
        resolve(-1);
      }
      return;
    }
    resolve(-1);
  });
}

export function listDir(path) {
  const p = pn();
  if (p) {
    try {
      const a = p.listDir(path);
      return Array.isArray(a) ? a : [];
    } catch (e) {
      return [];
    }
  }
  return [];
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

// JS 字符串 → UTF-8 字节数组（QuickJS 无 TextEncoder）
export function utf8Bytes(str) {
  const s = String(str == null ? '' : str);
  const out = [];
  for (let i = 0; i < s.length; i++) {
    let c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
      const c2 = s.charCodeAt(i + 1);
      if (c2 >= 0xdc00 && c2 <= 0xdfff) {
        c = ((c - 0xd800) << 10) + (c2 - 0xdc00) + 0x10000;
        i++;
      }
    }
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}

export function base64(str) {
  const bytes = utf8Bytes(str);
  let out = '';
  let i = 0;
  while (i < bytes.length) {
    const b0 = bytes[i++];
    const b1 = i < bytes.length ? bytes[i++] : -1;
    const b2 = i < bytes.length ? bytes[i++] : -1;
    out += B64.charAt(b0 >> 2);
    out += B64.charAt(((b0 & 3) << 4) | (b1 < 0 ? 0 : b1 >> 4));
    out += b1 < 0 ? '=' : B64.charAt(((b1 & 15) << 2) | (b2 < 0 ? 0 : b2 >> 6));
    out += b2 < 0 ? '=' : B64.charAt(b2 & 63);
  }
  return out;
}

// 文本落盘：penio 一次写完；纯 JS 固件没有 fs.writeFile，只能 base64 分块追加
const CHUNK = 6000;

export function writeText(path, text) {
  const s = String(text == null ? '' : text);
  const p = pn();
  if (p) {
    try {
      return p.writeFile(path, s) === true ? { ok: true, bytes: s.length } : { ok: false, err: 'writeFile' };
    } catch (e) {
      return { ok: false, err: (e && e.message) || 'writeFile' };
    }
  }
  const t = toolPaths();
  const b64 = base64(s);
  let cmd = t.rm + ' -f ' + q(path) + ' ; ';
  let i = 0;
  while (i < b64.length) {
    cmd += "printf %s " + q(b64.slice(i, i + CHUNK)) + ' | ' + t.base64 + ' -d >> ' + q(path) + ' ; ';
    i += CHUNK;
    if (cmd.length > 7000 || i >= b64.length) {
      const r = sh(cmd);
      if (!r.ok) return r;
      cmd = '';
    }
  }
  return { ok: true, bytes: b64.length };
}

// 文本落盘（先写临时文件再 mv，避免 LoliMedia/我们自己读到半截）
export function writeTextAtomic(path, text) {
  const tmp = path + '.tmp';
  const r = writeText(tmp, text);
  if (!r.ok) return r;
  const mv = sh(toolPaths().mv + ' -f ' + q(tmp) + ' ' + q(path));
  if (mv.ok) return r;
  // mv 没成功（spawn 失败 / 被信号打断）时兜底：直接写目标文件，幂等
  const r2 = writeText(path, text);
  if (r2.ok) {
    rmrf(tmp);
    return r2;
  }
  return { ok: false, err: 'mv-fail:' + String(mv.err || mv.ok) };
}

export function nowMs() {
  return Date.now();
}
