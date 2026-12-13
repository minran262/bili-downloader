// 原生能力探测（不同固件提供的模块不一样，必须先探再用）
//
//   P5 / 词典笔 778（RK3566）：**没有 fs 模块，也没有 global.execShell**，
//                              只有随包分发的 `penio`（libs/libjsapi_penio.so）
//   X6 / X7 Pro（RK3562）：fs + global.execShell 齐全；penio 有就用，没有也能跑
//
// 设计要点：这里**不静态 import 任何原生模块**。静态 import 失败会让整个模块
// 初始化直接抛错，表现就是白屏 —— 这正是 P5 上最初的现象，也是最难排查的形态。
// 所以一律用动态 import 去探，谁不可用就降级，绝不把整个应用带崩。
//
// 探测顺序：
//   1) penio（能力最全：shell + 文件读写都同步）
//   2) fs + global.execShell（上游原有路线，纯 JS）
//   3) none —— 让页面显示「固件缺少模块」的提示，而不是白屏

let backend = null; // { kind: 'penio' | 'js' | 'none', penio?, fs?, g? }
let probing = null;

// global 模块的导出形态各固件不同：{ Global } / default 构造函数 / default.Global / 模块本身
function pickGlobal(m) {
  const cands = [];
  if (m && typeof m.Global === 'function') cands.push(m.Global);
  if (m && m.default) {
    if (typeof m.default === 'function') cands.push(m.default);
    if (m.default && typeof m.default.Global === 'function') cands.push(m.default.Global);
  }
  if (typeof m === 'function') cands.push(m);
  for (let i = 0; i < cands.length; i++) {
    try {
      const inst = new cands[i]();
      if (inst && typeof inst.execShell === 'function') return inst;
    } catch (e) {
      // 换下一个候选
    }
  }
  return null;
}

function probeJs() {
  const out = { kind: 'js', penio: null, fs: null, g: null };
  return import('fs')
    .then(
      function (m) {
        out.fs = (m && (m.default || m)) || null;
      },
      function () {}
    )
    .then(function () {
      return import('global').then(
        function (m) {
          out.g = pickGlobal(m);
        },
        function () {}
      );
    })
    .then(function () {
      if (out.g) {
        backend = out;
        return backend;
      }
      backend = { kind: 'none' };
      return backend;
    });
}

export function probeNative() {
  if (probing) return probing;
  probing = import('penio')
    .then(function (m) {
      const p = m && (m.default || m);
      if (p && typeof p.execShell === 'function' && typeof p.readFile === 'function') {
        backend = { kind: 'penio', penio: p };
        return backend;
      }
      return probeJs();
    })
    .catch(function () {
      return probeJs();
    });
  return probing;
}

// 同步取用：探测完成后 shell.js 每次调用都会来这里拿后端
export function nativeApi() {
  return backend;
}

export function nativeKind() {
  return backend ? backend.kind : 'pending';
}
