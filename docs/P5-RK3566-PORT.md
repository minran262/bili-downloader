# P5 / RK3566 适配记录（有道词典笔）

> 目标机实测：`YoudaoDictionaryPen-778`（机型/序列号已打码），`rockchip,rk3566-almond-v2`，
> Linux 4.19.161 aarch64，面板逻辑画布 **960×266**（DSI 原生 480×960，weston 转 90°）。
> 上游原来只声明「1 台实机验证」，那台是 X6/X7 Pro 系（RK3562）；本文是同一份产物搬到
> P5（RK3566）上的全部差异与踩坑，结论均为真机实测，不是推断。

## 一、症状

原版 amr 装到 P5 上：**一进去就是黑屏**，日志里是

```
fpath(/etc/miniapp/resources/framework/js_modules/fs.js.bin) open failed, errno 2
ReferenceError: could not load module filename 'fs'
```

关键点：这个 `ReferenceError` 发生在 **模块初始化阶段**，一抛就是白屏/黑屏——
页面根本没机会渲染，也看不到任何提示。所以这次改动的第一条目标就是
**别再让「缺模块」等于「黑屏」**。

## 二、与 X6/X7 Pro 的差异（实测）

| 项 | 上游假设（X6/X7 Pro） | P5（RK3566） |
|---|---|---|
| 框架 JS 模块 | 有 `fs` / `global` 全套 | `js_modules/` 只有 **events / qjs-dbus / util** |
| `import 'fs'` | 可用（readFile/stat 返回 Promise） | **模块不存在** → 挂载阶段直接死 |
| `import 'global'` | 导出具名类 `Global` | 模块**在**，但只导出 `default`（`Object.keys → ['default']`） |
| `execShell` | `global.Global().execShell()` 同步阻塞 | 同一入口可用（**但见下面 SIGCHLD 的坑**），返回 true/false |
| curl / ffmpeg / ffprobe / test | `/bin/` | **`/usr/bin/`**；`/bin/test` 根本不存在 |
| busybox 那批（base64/mkdir/rm/mv/sh/chmod/sleep） | `/bin/` | `/bin/`（一致） |
| ffmpeg | 4.4.1 | **4.1.3**（mp4 muxer 在，`-c copy` 可用） |
| `posix_spawn` | 可用 | **一律返回 -1**（Buildroot 的 libc 不支持/被裁）→ 只能 fork+execl |
| `$falcon.jsapi` | 多个模块 | 只有 **http / modal / storage**（CModule 走的是另一套机制，别混） |

## 三、做法：运行时探测后端，而不是静态 import

`shell.js` 原来是 `import fs from 'fs'` + `import global from 'global'` 写死的。
P5 上 `fs` 不存在 → 静态 import 失败 → 整个应用起不来。

现在的结构：

```
shell.js（唯一封装层，导出 API 不变）
   └── native.js（启动时探测一次，缓存结果）
         ├── penio            ← P5：随包分发的原生模块，shell + 文件读写都同步
         ├── fs + global      ← X6/X7 原有路线（纯 JS）
         └── none             ← 两者都没有 → 页面给明确提示，不白屏
```

要点：

- **不静态 import 任何原生模块**，一律用动态 `import()` 探，失败只降级，不抛；
- 后端没就绪 / 不可用时，所有原语返回失败对象（`{ok:false}` / `null` / `[]`），
  绝不 `throw` —— 页面能照常渲染；
- `native.js` 探测顺序是 **penio 优先**：它能力更全（有 `readFile`/`writeFile`/`fileSize`），
  在没有 `fs` 的固件上是唯一能干活的路；在 X7 上即便 `.so` 没加载成功，
  也会自然回落到 `fs + global`，行为与改动前一致；
- 两者都没有时，首页渲染一张兜底说明页（「当前固件缺少 fs / penio 模块」），
  而不是黑屏——这是最难排查的形态，宁可多写一句话。

工具路径同样是运行时探测（`/usr/bin` → `/bin` 依次试），
上游代码里散落的 `/bin/curl`、`/bin/ffmpeg`、`/bin/test` 统一在 `sh()` 里改写一次。

## 四、penio 原生模块

`native/csrc/penio/penio.c`，纯 C，只依赖 libc：

| 导出 | 说明 |
|---|---|
| `execShell(cmd) -> bool` | `/bin/sh -c` 同步执行，退出码 0 才算 true |
| `execShellRc(cmd) -> number` | 诊断用：返回真实退出码（-1 spawn 失败 / -2 被信号杀） |
| `readFile(path) -> string\|null` | 一次读完 |
| `writeFile(path, data) -> bool` | 直接覆盖写（不再走 base64+shell 分块那条老路） |
| `fileExists(path) -> bool` | |
| `fileSize(path) -> number` | 不存在返回 -1 |
| `listDir(path) -> string[]` | |
| `mkdirp(path) -> bool` | |

### 构建（可复现）

```powershell
# Windows
powershell -NoProfile -ExecutionPolicy Bypass -File native/build-penio.ps1
```

```bash
# Linux / macOS / WSL
./native/build-penio.sh
```

| 项 | 值 |
|---|---|
| 编译器 | **zig 0.13.0**（`ZIG_EXE` 可覆盖） |
| 目标三元组 | `aarch64-linux-gnu.2.17`（产物只引 `GLIBC_2.17` 符号） |
| QuickJS 头 | **quickjs-2020-07-05**（设备 `package.json` 的 `quickjs.version` 就是 `20200705`，ABI 对得上） |
| 链接 | **不链接 libquickjs**：`JS_*` 全部留 undefined，由宿主 `libfalcon` dlopen 时解析 |
| 产物 | `libs/libjsapi_penio.so`，**11 KB**，打包时由 `aiot-vue-cli` 自动同步进 AMR 的 `libs/` |

带上 `.so` 后的 AMR 体积：**128,916 B**（上游 v1.1.1 为 121,979 B，净增约 6.8 KB —— 其中 `.so` 本体 11 KB，zip 压缩后省了一截）。

## 五、五个必须记住的坑

### 1. `fs` 是硬缺，`global` 却不是

第一眼看到 `ReferenceError: could not load module filename 'fs'`，很容易顺口说「P5 没有 global」。
实测 `import('global')` 是 **OK** 的，只是导出形态不同：

```
global   OK  exports=[default]        ← P5
global   OK  exports=[Global,default] ← X6/X7（上游就是这么写的）
```

所以 `new globalModule.Global()` 在 P5 上是 `undefined is not a constructor`。
`input.js` / `native.js` 里都做了 `Global → default → 模块本身` 三形态兜底。
**输入法本身是可用的**，调到的就是有道原生那套（`startTextEdit` / `closeTextEdit` / `textEditFinished`）。

### 2. 宿主把 `SIGCHLD` 设成了 `SIG_IGN`

这是最难查的一个。表现极具欺骗性：

- 下载、`mv` 索引、`ffmpeg` 合并**全都真的执行了**，文件也在盘上；
- 但 `waitpid()` 永远返回 -1/ECHILD → `sh()` 恒为 false → UI 报「写入索引失败」；
- 而 LoliMedia 里那条视频明明就在。

对策：fork 前把 `SIGCHLD` 临时改回 `SIG_DFL`，`waitpid` 拿到状态后再还原；
并且全链路的**判断依据一律是 rc 文件或产物文件**（`echo $? > rc`），不依赖 `execShell` 的布尔返回值。
`writeTextAtomic` 在 mv 返回失败时还会回读目标文件核验，双重保险。

### 3. `posix_spawn` 在 P5 上一律失败

为了躲「多线程 fork 继承 malloc 锁」的死锁，一度把 `execShell` 换成 `posix_spawn`，
结果 `execShellRc` 全返回 -1（spawn 本身没起来）——这条固件的 libc 不支持。
只能 fork+execl，且子进程里只做 `open/dup2/execl/_exit` 这些 async-signal-safe 的纯系统调用。

### 4. ffmpeg 4.1.3 的合并要留降级链

上游 v1.0.x 一条 `-map 0:v:0 -map 1:a:0 -c copy -movflags +faststart` 在 P5 上实测会失败
（`Invalid data found when processing input`）。v1.1.0 已加入四级降级，P5 上第 2 档即可成功：

1. `-c copy -movflags +faststart`
2. `-c copy`
3. `-c copy -bsf:a aac_adtstoasc`
4. `-map 0:0 -map 1:0 -c copy`

失败时**不清理临时文件**，并把大小 + 头 32 字节 hexdump 落盘，方便定位到底下到了什么。

### 5. 偶发 `Invalid data found`：curl 没跟 302（v1.0.8 已修）

上游 v1.0.8 已自行修复同一个 bug（用户 m07895 报的 `BV1yqWg6cE3S`，修法是
`curl -L --max-redirs 5` + 魔数校验 + 换 backupUrl 重试）。这里留一份我们自己复现的证据，
供以后排查同类问题：B 站 CDN 会把一部分流地址 **302 到另一个域**（实测
`upos-sz-mirrorhwo1.bilivideo.com` → `zz13.yirujs.com`），不带 `-L` 时 curl 退出码是 **0**，
但 `-o` 落盘的是那个 302 的 HTML 跳转页：

```
$ curl -s -o body.bin -w '%{http_code} %{size_download}\n' <m4s url>
302 142
$ head -c 40 body.bin
<html>\r\n<head><title>302 Found</title>...
```

于是「下载成功（rc=0）」→ ffmpeg 解析 142 字节 HTML → 报 `Invalid data found`。
哪台节点跳、什么时候跳是随机的，所以表现为**偶发**；同一条地址在 PC 上跳、在笔上直接 200，
也是这个原因（跟节点和来源 IP 有关）。

## 六、验收（P5 真机）

| 项 | 结果 |
|---|---|
| 启动 | 正常进首页，推荐流可翻 |
| 搜索 | 弹有道原生输入法（`global.default`），中文候选正常 |
| 下载 | 双轨 curl → 合并 → 24MB mp4 落到 LoliMedia 目录 |
| 索引 | 写 LoliMedia 索引成功，LoliMedia 里可见 |
| 断点追踪 | 每个阶段写 `/tmp/bd_step.txt`，卡住可直接定位 |
| 缺模块兜底 | 强制关掉 penio 探测后重装：**不白屏**，首页显示「当前固件缺少 fs / penio 模块」 |

X6/X7 Pro（RK3562）没有实机，未做端到端验证；代码路径上走的是改动前同一套
`fs + global.execShell`，且 `.so` 加载失败会自动回落，但这一条只能算推断，不能算实测。

## 七、维护与响应

P5 这条线由本次 PR 的作者维护。作者是学生，**周中不常看 GitHub，只有周末
（周六下午到周日中午）能集中处理**，工作日提的 issue / review 意见会在周末统一回复，
不是已读不回。

如果 P5 出现影响使用的回归、又等不到作者，可以直接改本分支——这里的改动都是机型差异
（原生后端探测、工具路径、全局导出形态），不涉及功能逻辑，改动风险很低。

