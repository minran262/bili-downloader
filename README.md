# bili 下载器（词典笔 miniapp）

基于开源项目 **PenBili 3.5.26** 源码改造的网易有道词典笔小程序：保留账号态与 B 站接口层，
删除播放/直播/字幕/弹幕/互动视频，新增「取流 → 下载 → ffmpeg 本地合并 → 落盘/写索引」下载链路。

- appid：`8001795325325326`
- 版本：`1.0.8`（生产包 `8001795325325326.1_0_8.amr`，大小与 SHA256 见文末「本轮产物」；`aiot-cli -q -p` 生成的 `.js.bin` 字节码包）
- 目标设备：有道词典笔 Falcon 运行时（960×266 触摸屏，Buildroot 镜像）；
  已验证 **X6/X7 Pro（RK3562）** 与 **P5（RK3566）** 两代硬件（P5 适配见
  [`docs/P5-RK3566-PORT.md`](docs/P5-RK3566-PORT.md)，需要随包分发的原生模块 `libs/libjsapi_penio.so`）
- 布局单位：全部 vw/vh（按 PStore 设计规范，无 px 正文尺寸）

## 目录结构

```
bili-downloader/
├── package.json                  # appid / 版本 / 图标 / quickjs 配置
├── icon.png                      # 应用图标（192×192，粉底白色小电视）
├── assets/logo.png               # 会被打包器拷入产物根目录
├── src/
│   ├── app.js                    # WXEnvironment.deviceWidth → setViewPort
│   ├── app.json                  # pages: index / blank（必须 ≥2 页，单页包无法被 start 挂载）
│   ├── base-page.js              # 统一释放 token / timer
│   ├── assets/                   # 词标、导航图标（PNG，import 后由打包器拷成 images/<hash>.png）
│   ├── pages/
│   │   ├── index/index.vue       # 全部界面（单页 + view 状态机）
│   │   ├── index/index.js
│   │   └── blank/blank.{js,vue}  # 占位第二页（凑多入口）
│   └── services/
│       ├── bili/{client,wbi,playurl,md5,video_meta}.js   # B 站接口层（来自 PenBili）
│       ├── net.js storage.js imgurl.js input.js          # 基础设施（来自 PenBili）
│       ├── feed.js               # 推荐 / 热门 / 搜索（视频·作者·图文）
│       ├── space.js              # 作者信息、粉丝数、投稿
│       ├── mine.js               # 我的信息、我的投稿、收藏夹、收藏内容
│       ├── detail.js             # 稿件详情、相关推荐、评论
│       ├── session.js            # 复用 LoliMedia 的登录 cookie
│       ├── shell.js              # execShell / 文件读写原语
│       ├── download.js           # 下载任务内核（取流→curl→ffmpeg→落盘→写索引）
│       ├── library.js            # 应用自有库 /userdisk/bili_downloader/index.json
│       └── loli.js               # LoliMedia 索引读写（Python json.dumps 风格）
```

## 功能对照（用户需求）

| 需求 | 状态 |
| --- | --- |
| 左侧三键：视频 / 搜索 / 设置 | ✅ 位图图标（LoliMedia 包内素材提亮加粗），灰圆角底，选中粉底 |
| 顶部显示栏：logo + 「下载」+ 推荐/热搜 + 刷新 + 头像 | ✅ 下划线式 tab，刷新无底色 |
| 主页一行视频横向滚动（封面/时长/标题/作者）+ 行尾「刷新更多」 | ✅ `scroll-direction="horizontal"` |
| 作者页：名称 + 粉丝数 + 投稿（开头作者卡） | ✅ 数据真机验证（fans=33643 / 12 条） |
| 搜索页：大搜索框 + 视频/作者/图文 | ✅ 数据真机验证（video 20 条、author 20 条） |
| 个人主页：我的投稿 / 收藏 / 已下载 | ✅ 数据真机验证（投稿 12、收藏夹 28、收藏 20、本库 1） |
| 详情页：左暗化封面 + 两个下载按钮 + 分P/简介/评论/相关 | ✅ 数据真机验证（pages=4、已下载检测生效） |
| 删除播放/直播/字幕/弹幕/互动视频 | ✅ 相关模块与页面全部删除 |
| 下载到 `favorite/bili`（LoliMedia 可识别） | ✅ 真机 36.5MB/1080P 落盘 + 写索引，LoliMedia 未回收该条目 |
| 下载到 `/userdisk/bili_downloader` | ✅ 真机落盘 + `index.json` |
| 下载进度条 | ✅ 每 700ms 轮询 `fs.stat`，按 Content-Length 计算 |
| 下载完成 → 直接跳 LoliMedia 哔哩下载页 | ✅ `miniapp_cli start 8001687764241349 apps_bilis` |

## 取流与下载原理

1. **账号**：直接复用 LoliMedia 已登录的 cookie（`/userdisk/loli/datas/bili_credentials.db`），
   `/x/web-interface/nav` 校验；不做扫码登录，因此没有登录 UI。未登录时最高 480P。
2. **取流**：`GET /x/player/wbi/playurl`，参数经 WBI 签名（`wts` + `w_rid`，mixinKey 由 nav 的
   `wbi_img` 派生），`fnval=16&fourk=1&fnver=0` 取 DASH；按 AVC 优先、分辨率/帧率/带宽排序。
   登录态实测可得 `116(1080P60)/80/64/32/16`。
3. **下载**：`/bin/curl` 后台双轨（视频 `v.m4s` + 音频 `a.m4s`），
   `{ cmd; echo $? > rc; } > log 2>&1 &` 立即返回，避免 `execShell` 同步阻塞；
   进度由 `fs.stat` 轮询文件大小得出。
4. **合并**：`/bin/ffmpeg -y -hide_banner -loglevel error -i v.m4s -i a.m4s -map 0:v:0 -map 1:a:0 -c copy -movflags +faststart out.mp4`
   （设备 ffmpeg 4.4.1，无 libx264，但 `-c copy` 不需要编码器；实测 79MB 1080P 合并约 1.2–2s）。
5. **落盘**：
   - LoliMedia：`/userdisk/Favorite/bili/<bvid>/<分P标题>.mp4` + 同名 `.jpg` 封面，再按
     Python `json.dumps` 风格（`", "` / `": "` 带空格、字段顺序固定）写
     `/userdisk/loli/datas/bili_local_videos.db`；`page` 用「该稿件已下载文件序号（0 起）」。
   - 本应用：`/userdisk/bili_downloader/<bvid>/<分P标题>.mp4` + 封面 + `index.json`。

## 真机验证记录（2026-11-21）

- 数据层：`session ok=true mid=500740545`、`search video n=20`、`search author n=20`、
  `author fans=33643`、`authorVideos n=12`、`myinfo ok`、`myVideos n=12`、`favFolders n=28`、
  `favItems n=20`、`library n=1`。
- 详情页自检：`BD detail ok pages=4`、`BD detail exists size=83114745`（已下载状态正确）。
- 全视图渲染走查（脚本按顺序切换 6 个视图，模板分支有错会打 error 日志）：
  `browse n=20 pages=7` → `hot n=12` → `search n=20` → `searchAuthor n=20` →
  `author 咕的岛鸽 n=12` → `mine 善解人意大泯然 n=12` → `favs folders=28 n=20` →
  `downloads n=2` → `settings ok` → `detail pages=4 rel=20 rep=6`，全程无 error。
- 下载（1080P，qn=80）：`app phase=done size=83114745` / `loli phase=done size=83114745`，
  `ffprobe` 校验 `h264 1920x1080 + aac 151.7s`。
- 下载（720P，qn=64，字节码包）：`app/loli phase=done size=36496431`。
- LoliMedia 接受外部写入：启动 LoliMedia 后索引文件内容与大小（544B）均未变化，条目未被回收。

### 详情页 / 跳转 / 输入法（2026-11-21 23:30–23:31 脚本自检）

详情页（已下载稿件 BV1YYaS61EsY，打开即探测两处落盘）：

```
BD detail ok title=[Phigros/主线第九章 pages=4 cid=42865395756
BD detail exists size=36496431
SMK detail done dlDone=true pages=4 play=501739 danmaku=1581 owner=咕的岛鸽/521730845 msg=已下载 34.8M
```

跳转 LoliMedia：

```
BD loli navToApp ok=true
home-index===topAppId===from 8001795325325326 change to 8001687764241349=isTopChange=true
```

> 坑：**不能用 `execShell` 调 `/bin/miniapp_cli start` 跨应用跳转** —— 框架线程正阻塞在我们的同步 JS 里，
> 而 miniapp_cli 又要请求框架，双方互等，页面直接卡死（实测日志停在调用点、无后续输出）。
> 正确做法是框架自带的 `$falcon.__NAVIGATOR.navToApp(appid, page)`。

搜索页调起系统输入法（payload 完整传到输入法 app）：

```
console(8001666679481944).warn.0: this.$page.loadOptions.contents==== {"text":"","placeholder":"输入关键词","maxlength":40,"autofocus":true}
home-index===topAppId===from 8001795325325326 change to <输入法appid>=isTopChange=true
```

### 下载进度条（2026-11-21 23:35 脚本自检，qn=16 / 第 4 分P）

`dl.phase` / `dl.progress` / `dlFillStyle.width` / `dl.message` 的逐秒实测（页面内 computed 绑到 `.dprogFill` 宽度）：

| 秒 | phase | pct | bar | message |
| --- | --- | --- | --- | --- |
| 1 | probe | 5 | 5% | 探测文件大小… |
| 2 | download | 8 | 8% | 下载中… |
| 3 | download | 22 | 22% | 下载中… 1.8M/9.3M |
| 4 | download | 41 | 41% | 下载中… 4.2M/9.3M |
| 5 | download | 68 | 68% | 下载中… 7.8M/9.3M |
| 6 | merge | 85 | 85% | 合并音视频… |
| 7–12 | cover | 92 | 92% | 下载封面… |
| 13 | done | 100 | 100% | 已保存 9.4M |

总耗时约 11 秒（9.3 MB 视频轨 + 音频轨，360P）。落盘 `EZ.mp4` 9849675 B、`EZ.jpg` 145400 B，
`index.json` 同时补入该条目（owner/ownerMid/play/danmaku/cover 齐全，cover 已归一化为 `archive.biliimg.com`）。

> 观察：`cover` 阶段会占 ~5 秒（封面走的是 jsapi 图片下载），进度停留在 92%；属正常，非卡死。

### 跳到 LoliMedia 的落点（2026-11-21 23:38 脚本自检，已确认落在哔哩下载页）

框架的 `DictPen_<时间>.log` 会写页面生命周期，这是唯一能证明「跳过去到底落在哪一页」的证据：

```
PageLifecycle->onStart:_app->getNickName()=LoliMedia. _pageName=apps_bilis.
```

同一时刻的旁证：

```
BD loli navToApp ok=true
home-index===topAppId===from 8001795325325326 change to 8001687764241349=isTopChange=true
dynamic_load_jsapi .../8001687764241349/b/libs/libjsapi_bridge_1757385283.so
```

> 查法：`adb shell "grep -a bilis /userdata/applog/DictPen_*.log | tail"`（`PageLifecycle` 行只出现在这个文件里）。
> 注意 `miniapp` 的 `console.warn` 在 `YD_PEN_APP.log`，框架侧的页面生命周期在 `DictPen_*.log`，两边都要看。

### 详情页布局重做（2026-11-21 23:48，按用户逐条反馈）

用户对旧详情页（左封面 + 右侧平铺四面板 + 按钮在底部一行）的判定：按钮被挤到看不见、标题信息应在右栏、
右侧不该平铺成两栏、作者头像/昵称/分P 显示不全、播放量出现两次、字号太小、最右侧有一条空白。

新布局（**左 38vw + 右 62vw = 100vw，无空白**）：

| 区域 | 内容 |
| --- | --- |
| 左列 38vw | 封面 `<image resize="cover">` 铺满整列、`opacity:0.6` 压暗；**两个下载按钮绝对定位浮在封面底部**；下载中在按钮下方显示进度条 + 文案 |
| 右栏顶部 | 圆形头像（点击进作者页）+ 昵称 + 单行 meta「50.2万 播放 · 1581 弹幕 · 4P」+ 返回键 |
| 右栏中部 | 标题（2 行截断） |
| 右栏下部 | 四个胶囊 tab（简介 / 分P N / 评论 N / 相关）切换**单个**面板，内容在 `.dbody` 单个纵向 scroller 内 |

字号整体上调到 `1.85–2.15vw`（≈18–21px，960 宽下），播放量只在 meta 里出现一次；相关推荐封面 13vw×7.31vw。

脚本自检（smoke）：

```
SMK6 open ok title.len=52 owner=咕的岛鸽 pages=4 sub=50.2万 播放 · 1581 弹幕 · 4P dlDone=true
SMK6 panel=pages / replies / related / desc      （逐 700ms 切换，无异常）
SMK6 end panel=desc
```

## 构建 / 安装

```powershell
# 调试包（.js，日志能直接看到）
cd D:\pen_programs\bili-downloader
& 'C:\Users\48987\AppData\Roaming\npm\aiot-cli.cmd' -p

# 生产包（.js.bin 字节码，上架/分发用）
& 'C:\Users\48987\AppData\Roaming\npm\aiot-cli.cmd' -q -p

$adb='C:\Program Files\scrcpy-win64-v3.3.3\adb.exe'
& $adb -s <设备串号> push .\8001795325325326.1_0_1.amr /tmp/bdrel.amr
& $adb -s <设备串号> shell "miniapp_cli install /tmp/bdrel.amr"
& $adb -s <设备串号> shell "miniapp_cli start 8001795325325326"

# 日志（console.log 不落盘，只有 warn/error 落）
& $adb -s <设备串号> shell "grep -a 'BD ' /userdata/applog/YD_PEN_APP.log | tail -n 30"
```

## 离线可用（个人主页）

`src/services/cache.js` 把「上一次成功拿到的数据」写进应用私有存储（key 前缀 `bd_cache_`），
接口失败时自动回退到缓存，并在个人主页顶栏显示橙色「离线缓存」标记。

| 缓存键 | 内容 |
| --- | --- |
| `mine_info` | 账号 mid / 昵称 / 头像 |
| `mine_uploads` | 我的投稿第一页 |
| `mine_favfolders` | 收藏夹列表 |
| `mine_fav_<id>` | 各收藏夹第一页 |

「下载」tab 本身读本地文件（`index.json` + LoliMedia 索引），天然离线可用。

真机验证（断开 wlan0 后冷启动，2026-11-21 23:21）：

```
BD nav login=false uname= err=响应不是 JSON      ← 网络已断
BD mine cache info 善解人意大泯然                ← 账号信息走缓存
BD mine cache uploads n=12                       ← 投稿列表走缓存
BD mine done mtab=uploads n=12 offline=true      ← 顶栏显示「离线缓存」
```

首页列表离线时不再显示原始错误，改为提示「网络不可用，请检查 Wi-Fi 后点刷新」。

## 账号：扫码登录 / 退出登录

会话有三种来源，按优先级取用（`src/services/session.js`）：

| 顺序 | 来源 | 位置 |
| --- | --- | --- |
| 1 | 本应用自己扫码登录（TV 二维码） | `/userdisk/bili_downloader/session.json` |
| 2 | 借用 LoliMedia 已登录的 cookie（仅本机、仅自用方便） | `/userdisk/loli/datas/bili_credentials.db` |
| — | 用户主动退出后写下 opt-out，**不再借用** | `/userdisk/bili_downloader/no_borrow` |

- 设置页账号行：未登录显示「扫码登录」，已登录显示「退出登录」。
- 二维码用 `src/services/login.js` 走 `/bin/curl` 发 **form-urlencoded**（passport 只收表单；`$falcon.jsapi.http` 只会发 JSON），
  回调拿到的 BV 站 cookie 由 `src/services/qrpng.js` 自己编码成 1-bit PNG（3 KB）再 `base64 -d` 落盘给 `<image>` 显示 —— 用 div 拼二维码要上千节点会掉帧。
- 退出登录：清 `session.json` + 写 `no_borrow`，随后 `refreshNav` 变匿名；冷启动实测 `BD cred none` → `BD nav login=false`（仍能取推荐流，只是最高 480P）。
- 本应用**没有** `libs/`（无 native httpjson），所以登录只用 curl + 内建 PNG 编码，不依赖 native 模块。

## LoliMedia 列表刷新（重启宿主）

LoliMedia 与本应用同一个 `/usr/bin/miniapp` 宿主进程，**没有「只关它」的 API**
（`global.restartMiniapp(appid)` 在本固件返回 undefined 且无效果，`$falcon.__NAVIGATOR` 只有 navToApp/closeApp）。

所以「让它重读索引」的唯一办法是重启宿主，做成后台分离脚本：

```sh
# /userdisk/bili_downloader/reopen.sh —— 由 reopenLoli() 写入后 setsid 执行
/bin/sleep 1
kill -9 $(pidof miniapp)
/bin/sleep 16          # 宿主约 13s 后被监督进程拉起，留余量
/bin/miniapp_cli start 8001687764241349 apps_bilis
```

- 触发点：设置页「重启刷新」；详情页「下载到 LoliMedia」完成后出现的「重启 LoliMedia 刷新列表」按钮（附原因小字）；以及完成后点「打开 LoliMedia」时（`dlJustDone` + `target==='loli'`）。
- **必须落 .sh + `setsid`**：内联 `(kill …; sleep …) &` 从 `execShell` 发出去会随宿主一起被杀，实测执行不到 kill。
- 代价：本应用一起退出，16 秒后自动出现在 LoliMedia 的哔哩下载页（已用提示文案告知）。
- 真机验证（2026-11-22 01:23）：`S3 reopen ok=true ms=28` → 宿主 pid 305→621 → `miniapp_cli start` 输出 `{"ret":0}` → 框架日志 `PageLifecycle->onStart ... LoliMedia ... _pageName=apps_bilis`。

### 2026-11-22 01:34–01:39 第二轮：二维码改 div 点阵 + 下载不再重启

- **点「下载到 LoliMedia」会立刻重启（真 bug）**：`download.js` 的 `runTask` 在 `target==='loli'` 时先调了 `loli.restartLoli()`（最早按「下载前先杀掉 LoliMedia 后台」写的），而 `restartLoli()` 内部试的 `global.restartMiniapp()` 在本固件上**其实会重启整个宿主**（只是返回 undefined）。已删掉这段前置调用，`restartLoli()` 也改成空实现并写明原因，避免再被误用。现在下载过程中不会重启，只有下载完成后点「重启 LoliMedia 刷新列表」才会（这一步是必须的）。
- **二维码仍不显示（真机二次确认）**：文件确实写在 `/userdisk/bili_downloader/qr.png`（5 KB，本地 jsQR 能解码），但 `<image src="file:///userdisk/...">` 在这台笔上就是不显示 ⇒ 改成**用 div 点阵画**：按行把暗段合成 run（45 阶 = 514 个绝对定位方块，3px 每格、白底 147×147），完全不依赖图片解码。日志 `BD qr draw n=45 px=147 segs=514`。
- 产物：`8001795325325326.1_0_1.amr`，103854 B，SHA256 `72917CE2346946E444F6B95F9E08C15D4868D2A8B4E57E507140EA34BC1D6DF7`。

### 2026-11-22 01:42–01:47 启动页（使用说明，一句一页 + 只首次显示）

启动时盖一层说明页（`.sp`，绝对定位铺满），**只有首次启动会显示**（标记文件 `/userdisk/bili_downloader/splash_seen`，存在就跳过，日志 `BD splash skip (seen)`）。共 3 页、一句一页，右上角 `1 / 3` 页码，底部按钮前两页是「下一步」、第三页是「开始使用」：

1. 左侧三个键：视频 / 搜索 / 设置
2. 点视频进详情，选下载位置后点下载
3. 建议搭配 LoliMedia 一起用：下到 LoliMedia 的视频能直接在它里面播放。它和本应用共用同一个后台进程、页面读的是缓存索引，所以下载完要点「重启刷新」让它重新读取（本应用会一起关闭，约 16 秒后自动回到 LoliMedia）

点完「开始使用」写标记文件（`writeTextAtomic`），以后启动直接进主界面。真机自检（2026-11-22 01:45）：`BD splash show` → `page=1` → `page=2` → `BD splash done` → 标记落盘；再次冷启动 `BD splash skip (seen)`。

产物：`8001795325325326.1_0_1.amr`，104797 B，SHA256 `EC147C19742EB894247FACBF7658191DFE9D20F6FA59F48007F2FA67252AB92D`。

## 1.0.2 变更（2026-11-29）

按用户反馈逐条修复（共 19 项）：

1. 下载完成后的详情页，封面下方固定显示小字：重启以刷新 LoliMedia 列表，重启后 5 秒自动打开。
2. 删除搜索页「图文」分类，只保留「视频 / 作者」。
3. 主页进入详情再返回，列表停在进入前的位置（各列表独立保留滚动偏移）。
4. 设置页重做为两列卡片（下载 / 推荐 ｜ LoliMedia / 账号），去掉会被裁切的长文案。
5. 详情页「重启 LoliMedia」按钮与自动打开延时统一改为 5 秒。
6. 个人主页「下载」页优先使用本地已下载封面，断网也能看到全部已下载视频。
7. 搜索结果末尾加「加载更多」（与主页一致，分页追加并去重）。
8. 分P 列表下加「一键下载全部」，进度条按所有分P 聚合显示。
9. 搜索 → 作者页 → 返回，回到原搜索页并停在原列表位置。
10. 下载到 LoliMedia 的条目插入列表首位（此前追加到末尾）。
11. 作者页投稿列表末尾同样加「加载更多」。
12. 首页点刷新后列表回到最左侧第一位。
13. 下载到「应用文件夹」完成后仍保留「下载到 LoliMedia」按钮，可再选一次。
14. 修掉详情页右侧黑块（根因：内容区与外层重复的横向 padding）。
15. 开屏引导改为单页：说明 LoliMedia 需重启刷新、5 秒后自动打开，并提示「部分功能未登录时不可用」；版本升级后首次启动会再显示一次。
16. 推荐流默认不带登录态、不再上报观看历史相关字段（精简请求参数 + 匿名请求），设置里可选推荐源（网页版 / 手机版）与是否带登录态。
17. 列表与作者页显示「播放量 · 上传日期」，详情页头部显示「播放量 · 时长 · 上传日期 · 分P 数」。
18. 详情页排版放松（头部 20vh、简介行高 9.4vh、相关推荐间距 3.4vh）。
19. 详情页背景改为纯黑。

另：作者页对 B 站风控（-352 / 412）做了兜底——用列表项里的昵称/头像兜底显示，投稿拉取失败时提示稍后重试，避免整页空白。


## 1.0.4 变更（2026-11-29）

1. **修 bug：下载到 LoliMedia 完成后不显示按钮**。`startDl` 的进度回调重写 `dl` 时丢了 `target`，导致完成后走「应用文件夹」分支（显示「下载到 LoliMedia」+「查看下载位置」）；现三处状态都带 `target`，完成时显式写 `{ phase:'done', progress:1, target, message }`。真机验证日志 `S105 done dlDone=true target=loli phase=done msg=已保存 63.3M`。
2. **详情页本地优先**：打开视频详情先查本地索引（`/userdisk/loli/datas/bili_local_videos.db` 与 `index.json`），命中就立刻显示「打开 LoliMedia」/已下载状态，再拿联网结果补全；断网时保留本地信息并提示「离线：显示本地已下载信息」。
3. **loli 目标下载完成后的按钮**：底部由「查看下载位置」改为「**重启词典笔刷新列表**」，小字说明「重启后 5 秒自动打开 LoliMedia」；下到「应用文件夹」的仍保留「下载到 LoliMedia」按钮（可再选一次），小字改为指向「个人主页 - 下载」。
4. **作者页缓存**：`/userdisk/bili_downloader/author_<mid>.json` 缓存作者信息与首页投稿，进作者页先渲染上次结果再后台刷新；B 站风控拦截时提示「已显示上次结果，点「加载更多」可重试刷新」。
5. 版本号：`package.json` 与设置页显示 `1.0.4`（1.0.3 已上架，本次按补丁版号递增）。

产物：`8001795325325326.1_0_4.amr`，110015 B，SHA256 `21A14B2B209B6BEDF6048552DF5D1B6DBA3C8CD0FEAAF04C50344222C4428E6C`。

## 1.0.6 变更（2026-12-05，用户报「带登录态时推荐列表空、要重新登录才恢复」）

**复现与取证**（笔上 `curl` 直打 `api.bilibili.com`）：
- 同一时刻连打多次，偶尔返回的是 **HTTP 200 的验证码 HTML**（`<title>验证码_哔哩哔哩</title>` + `window._riskdata_.v_voucher`），而不是 JSON；旧代码只在 `tryParseJson` 失败时报「响应不是 JSON」，页面上就只剩空白。
- 匿名模式（开关「不带登录态」= 开）当年发的是**空 Cookie**，B 站风控把"没有 buvid3"的请求当机器人，直接给验证码页 —— 这就是「部分情况下不返回推荐视频」。
- 会话被风控判死后 `nav` 回 `-101 账号未登录`，于是表现为「必须重新登录才恢复」。

**修法**：
1. `client.js` 识别风控页：响应体前 600 字节命中 `<html` / `<!doctype` / `risk-captcha` / `v_voucher` 时归一为 `stage:'risk'`（不再当成 JSON 解析失败）。
2. 匿名请求改为**带 buvid3（有则带 buvid4）设备指纹、不带 SESSDATA**，不再发空 Cookie。
3. 首页推荐加**降级链**：按设置的首选身份 → 换另一种身份（匿名↔登录）→ 热门兜底 → 上次缓存。每一步都写日志（`BD feed rcmd-anon ok=true n=20` / `BD feed fallback: …`）。
4. 缓存 `/userdisk/bili_downloader/feed_cache.json`（7 天有效，40 条）：全部失败时显示上次内容并提示「没取到新内容，先显示上次的」，不再白屏。
5. 失败文案分流：风控 →「B站要求人机校验（风控），稍后点刷新重试」；`-101` →「登录已过期，请到设置里重新扫码登录」；网络 →「网络不可用，请检查 Wi-Fi 后点刷新」。

**真机验证**：注入失败传输（`S107` 冒烟）后，匿名首选失败 → 自动切登录态取到 20 条；反向（登录态首选失败 → 切匿名）同样取到 20 条；正常路径 `BD feed rcmd-login ok=true n=20 code=0`，`feed_cache.json` 已落盘 8469 B。

产物：`8001795325325326.1_0_6.amr`，114978 B，SHA256 `06D62E39901EDC60336BFD4B017F9F3A13B13C79D39393E5D1B960B0C369AED0`。

## 1.0.5 变更（2026-12-05，用户报「音视频合成失败」）

**根因**：音频流 URL 被 CDN 302 重定向，而下载命令没有 `-L`，于是把 openresty 的 302 页面（142 字节 HTML）当成音频存了下来，ffmpeg 报 `Invalid data found when processing input`。视频轨那次没被重定向所以正常 —— 这就是「同一网络状况下有的视频行、有的不行」。另外中间文件 `.dl_*` 只在成功路径清理，失败就永久留在目标目录（用户看到的「奇怪的文件」，其中 `.dl_v.m4s` 有 8.7MB）。

**修法**：
1. `curl` 加 `-L --max-redirs 5 --retry 2 --retry-delay 1`：跟随重定向（真机验证：`b23.tv` 短链无 `-L` 得到 302 HTML，加 `-L` 后 200 拿到正文）。
2. 下载后**校验**：体积下限（视频 64KB、音频 8KB）+ 前 200 字节不能是 HTML/XML 错误页；不合格就换 `backupUrl`、换其它音频档重试（`parseDashResponse` 现在额外返回 `videoUrls[]` / `audioUrls[]` 候选队列，9 个音频候选可用）。
3. 中间文件全部改写到 `/userdisk/bili_downloader/.work/<bvid>_<page>_<ts>/`，`finally` 里无条件删除；成品目录里的历史 `.dl_*` 每次下载前也顺带清掉。
4. 合并后用 `ffprobe` 复核时长，避免"文件有了但播不了"。
5. **新增运行日志**：`src/services/log.js` → `/userdisk/bili_downloader/log.txt`（超 400KB 轮转为 `log.1.txt`），记录每步：`[DL] playurl qn=… vhost=… ahost=…`、`[CURL] v try#1 host=…`、`[CURL] v ok 16819513B`、`[FF] merge ok size=… dur=…`、`[IDX] …`，收尾一行 `[DL] result=ok bvid=… size=… sec=…`。
6. **设置页新增「诊断」卡片**：`运行日志 - 查看`（全屏浮层，可刷新/清空，显示最后 80 行）、`清中间文件`（一次性清掉所有历史 `.dl_*` 与 `.work`）。

**真机验证（BV1yqWg6cE3S，即用户报的那条）**：
- 修复前：`.dl_a.m4s` = 142 B 的 302 页面，`ff_rc=1`。
- 修复后 `target=app`：`18:54:24 start → 18:54:33 downloaded v=16819513 a=1216228 ms=8353 → [FF] merge ok size=18121835 dur=146.868000 → result=ok sec=10`；`ffprobe` 识别 h264 1920×1076 + aac，目录里只剩 `.mp4` 与 `.jpg`。
- 修复后 `target=loli`：写入 `/userdisk/Favorite/bili/BV1yqWg6cE3S/`，LoliMedia 索引 `page=0` 正确追加。
- 设备上历史遗留的 313 个 `.dl_*` 文件已清理（`busybox find` 不支持 `-delete`，代码里用 `-exec rm -f {} \;`）。

产物：`8001795325325326.1_0_5.amr`，113814 B，SHA256 `FBE14A82FF0299C40E5B9C6846B3E43140AE5D143259175A28F222F7F7CA8905`。

## 1.0.7 变更（2026-12-05，用户在一次更新里提了五条）

1. **设置页重写**：两列挤成一团 → 改成单列全宽卡片、可纵向滚动；标题/行高改用 vw 基准（`1vw=9.6px`），
   不再出现「标题压住第一行」「右列被屏幕裁掉」。六张卡：下载 / 推荐 / 界面帧率 / LoliMedia / 账号 / 诊断。
2. **推荐与热搜各自独立**：两块面板绝对定位叠放（`hwOn`/`hwOff`，隐藏面板用 `top:200vh` 移出屏幕而不销毁），
   各自保留滚动位置与分页；切 tab 不重载已有列表（`BD tab -> hot rcmd=20 hot=12`，`TABS back rcmd n=20`）。
3. **搜索 → 作者 → 返回回搜索页**：`closeAuthor` 优先用 `authorFrom`（进入作者页时记录的来源），
   再退回 `srcMode`；日志 `BD author back to search` / `AUTHORBACK mode=search searchN=20`。
4. **评论**：`/x/v2/reply` 支持分页（`fetchReplies(aid, pn, ps)`，每页 20），底部「加载更多评论」；
   解析 `content.pictures` 显示缩略图（`.cmtPic` 11vw，截图 `shots/_cmtpics.png`），点缩略图开全屏放大层
   （`.zoomImg` 84vw×72vh，黑底，点任意处关闭）。
5. **动画 + 60fps**：新增 `src/services/anim.js`（`tween(ms, ease, step, done)` 用 `setTimeout(16)` 驱动，
   `easeOutCubic/Quart/Back` 等），详情、评论、日志浮层做淡入 + `translateY` 入场，toast 用 `easeOutBack` 弹入；
   设置里加「界面帧率 30/60」：60 帧靠**单文件 bind mount** 覆盖 `/etc/miniapp/resources/cfg.json`
   （`fps_max:60` 且 `dbuffer:false`，`dbuffer:true` 实测花屏），挂载后自重启宿主生效。
   - 关键坑：`shell.js` 的 `readText` 返回 **Promise**，早期按字符串用导致 `is60()` 恒 false、
     点 60 帧没反应；1.0.7 已全改 async/await，并加 `fpsDiag()` 把「本进程看到的挂载/cfg」写进日志。
   - 关键坑 2：`readText` 读的是固定临时文件，**execShell 刚写完时再读可能拿到上一次的旧内容**
     （表现为 `is60()` 时真时假、界面帧率 chip 高亮错乱）。1.0.7 改成每次用唯一的 `/tmp/_bd_fps_<n>.txt`
     并先 `rm -f`。
   - 关键坑 3：`applyFps` 改成 async 后忘了 `await`，`this.fps60 = is60()` 把 **Promise** 赋进了状态
     （`[object Promise]` 恒真）⇒ chip 永远高亮 60 帧。日志里 `BD settings open fps60=[object Promise]` 就是这个。
   - **自重启循环事故（2026-12-05 20:35）**：为验证 60 帧，我装了一个带「启动即调 `setFps60(true)`」冒烟的
     build；因为当时 `is60()` 恒 false（上面的 Promise bug），每次启动都会「挂载 + 重启宿主」，
     形成无限重启、连 ADB 都打不开。修法两层：`setFps60` 以 `await is60()` 的真实状态做守卫
     （已是目标帧率就 `no-op`，日志 `BD fps same 60 (no-op)`），并且**不要**给会自重启的路径加"启动即触发"的冒烟。

产物：`8001795325325326.1_0_7.amr`，119685 B，SHA256 `BF72D683BCF88D88C40289434870627512668DDA1589241868F69549CA2DD376`。

## 1.1.1 变更（2026-12-13）：修「搜索页越往右越暗」

- 根因：卡片入场动画 cardStyle(i) 用的是 (stg - i*0.16) / 0.7，动画结束（stg=1）时第 7 张之后的 k 变成负数被夹到 0，不透明度永久停在 12% —— 于是列表越往右越暗（评论列表 cmtStyle 同病）。
- 修法：改成「每张有自己的起始时刻，但全部在 stg=1 之前收尾」：start = min(0.55, i*0.05)、dur = 1 - start、k = clamp((stg - start)/dur)，结束时恒为 1。
- 真机验证（冒烟打印实际计算值）：OPAC cards 0:1 1:1 … 13:1、OPAC cmts 0:1 … 9:1，搜索页第 4 张卡片与第 1 张亮度一致。
- 产物：8001795325325326.1_1_1.amr，122045 B，SHA256 95662D91DDA138DDD8605DE2571AF53763A31BD6E6E831B6B4AADC83C4971966。

## 1.1.0 变更（2026-12-13）

五条来自实际使用的修复：

1. **评论区彻底跟视频绑定**：`cmtBvid` 记录当前评论属于哪个 bvid，换视频自动清空重拉；
   `openCmt` 在 `aid` 还没就绪时先显示「正在读取视频信息…」并轮询等待（最多 ~5s），
   不再用 `oid=0` 去请求（那会拿到不相关的数据）。切换视频时若评论浮层还开着，直接关掉。
2. **删除 60fps 相关内容**：设置里早已没有开关，这次把残留的 `src/services/fps.js` 一起删掉。
3. **下载进度回到「大小 + 速度」**：补回 `.dprogMeta` / `.dprogNum` / `.dprogSpeed` 的样式（之前模板里有、CSS 丢了，所以文字不显示），
   现在显示「下载中 68%」「已下 31.9M / 共 38.5M」「速度 6.7M/s」。
4. **搜索有明确反馈**：结果页也会出现「正在搜索…」的胶囊（带跳动点和进度条），结果列表暂时淡化；
   搜索再快也保证提示至少显示 700ms，不会一闪而过。
5. **动画更多**：设置页卡片、搜索历史逐条入场；「加载更多」追加的新卡片用软入场（只让新增的淡入，不会整屏重播）；
   搜索历史/设置每次进入都会重播一次入场。

顺带的健壮性改动（为其它机型铺路）：

- `import 'global'` 三重兜底（`Global` → `default` → 模块本身），有些固件只导出 default。
- ffmpeg 合并改成四级降级（`+faststart` → `copy` → `aac_adtstoasc` → 全流 `map`），
  旧固件的 ffmpeg 4.1.x 上单发 `-c copy -movflags +faststart` 会报 `Invalid data found`。

产物：`8001795325325326.1_1_0.amr`，121979 B，SHA256 `7CEA3DAC088DCCC05137B31CF096FDD14F83ABF50808DFC127B7CFED558731F6`。

## 1.0.8 变更（2026-12-05，用户反馈 60fps 抽动 + 要求拆出去）

1. **移除应用内的「全局 60 帧」开关**：不再 bind-mount `cfg.json`、不再改完自重启本应用。
   原因是这条路径会「开启 60 帧 → 重启 → 回到本应用」，用户报告重启后卡在 bili 下载器，而且
   整机 60 帧会让别的应用（含 LoliMedia）也一起变成 60 帧、出现局部抽动。
2. **全局 60 帧拆成独立小程序**「全局 60 帧」（appid `8001795325325329`，工程 `D:\pen_programs\fps-app`）：
   一键把 `fps_max:60` 写进 `/userdisk/cfg60.json` 并单文件 bind-mount 覆盖只读系统盘上的
   `/etc/miniapp/resources/cfg.json`，另有「恢复 30」「重启宿主」两个按钮。本应用设置页只留一行说明。
3. **动画仍在 60Hz 驱动**：`setTimeout` 在 30 帧配置下实测 16–17ms 一跳（`TIMER steps=16 avg=17`），
   即 JS 侧不受框架 30fps 限制；受限制的是框架的提交节奏，而 `fps_max` 只在 `greenui::Choreographer`
   构造时读一次，所以整机 60 帧必须重启宿主才能生效，应用内无法热切换。
4. 参考 PenChat（`8001792332371649`）的 native 库 `libjsapi_penchat_rescue_*.so` 反查过：里面是
   `cfg.json` / `fps_max` / `dbuffer` / DRM 与背光状态自检，**没有** `setConfig` / `Choreographer` /
   `RefreshRate` 之类可运行时改帧率的导出符号 ⇒ 不存在「不重启就全局 60fps」的隐藏 JSAPI。

产物：`8001795325325326.1_0_8.amr`，117696 B，SHA256 `3170F54B10BBBB73BE8C35C6FF981E3FFBB4570619EF6973933DC9A3E90535A9`。

## 已知限制与坑

- **这台笔的 `1vh = 2.66px`（屏幕只有 266px 高）**：任何控件高度都必须按“实际像素 ÷ 2.66”折算。
  按网页习惯写 `height: 5.8vh`（= 15px）配 `font-size: 2vw`（= 19px）会把文字上下切掉，
  看起来像“字太小 / 显示不全”。项目里控件高度统一用 `12–18vh`（32–48px），正文行高用 `9–10vh`（24–26px）。
- 观察：官方「桌面」应用内含 [AppWhitelistCleaner] cleanUnofficialApps，会拉取官方白名单清理非官方应用（本次拉取失败，未触发清理）。侧载应用存在被清理风险，正式分发建议走 PStore。
- **`execShell` 同步阻塞**：耗时命令必须 `{ ...; } > log 2>&1 &` 放到后台，用 rc 文件判结果。
- **`fs` 模块没有 writeFile**：文本落盘只能 `printf %s '<base64>' | /bin/base64 -d >> file`（分块 6000 字符），
  再 `mv -f` 做原子替换。
- **`http.request` 没有 cookie 罐、不返回响应头**：所以下载走 `curl`，账号走显式 `Cookie` 头。
- **图片域名**：`i0/i1/i2.hdslb.com` 在笔上解析不了，封面必须换成 `archive.biliimg.com`（http）。
- **`scroller` 横向滚动属性是 `scroll-direction="horizontal"`**（写成 `direction` 无效）。
- **单页包不能被 `miniapp_cli start` 挂载**，必须 ≥2 页（本项目保留 `blank` 占位页）。
- **`<text>` 内容不能换行**、`flex:1` 简写无效、样式用单类选择器；否则渲染空白或构建告警。
- 写源文件**不要用 PowerShell 的 `Get-Content`/`Set-Content`**（按 GBK 解码会把中文写坏），用编辑器/Node。
- LoliMedia 加载时按 `videoFile` 是否存在回收索引并重写整份文件：务必先落视频文件、再写索引。
- **下载必须带 `-L`**：CDN 会 302 到另一台机器，不跟随就会把 302 的 HTML 当音视频存下来（1.0.5 已修）。
- **busybox 的 `find` 没有 `-delete`**，清文件要 `-exec rm -f {} \;`。

## 当前界面（用户已逐项验收）

按用户逐项肉眼验收的版本，六视图：浏览（推荐/热搜）、搜索、设置、作者、我的、详情。

| 视图 | 关键布局 |
| --- | --- |
| 左导航 | 8vw 宽；三个 6.2vw 灰色圆角按钮（图标 2.95vw）：视频 / 搜索 / 设置；选中态粉底 |
| 顶栏 | 17vh；bilibili 白色词标（官方图，比例 2.134:1）+「下载」+ 推荐/热搜（选中粉字 + 粉色下划线）+ 刷新 + 头像 |
| 卡片 | 26vw；封面 26vw×14.63vw；标题 1.6vw、UP 1.4vw；横向滚动（scroll-direction="horizontal"）；行尾「+ 刷新更多」 |
| 详情 | 左 42vw 封面（55% 不透明）+ 居中两个胶囊按钮（下载到 LoliMedia / 下载到应用文件夹，完成后换成 打开 LoliMedia / 查看下载位置）+ 进度条；下载到 LoliMedia 完成后额外出现「重启 LoliMedia 刷新列表」按钮与原因小字；右 58vw：头像行（圆形头像可进作者页、评论按钮、返回）→ 标题 → 单滚动页（简介 / 分P / 相关推荐） |
| 评论 | 右侧浮层（left:46vw 起），独立滚动；每条含带图缩略图（11vw）+ 底部「加载更多评论」；图点开是全屏放大层 |
| 设置 | 单列全宽卡片、可滚动：下载（清晰度/保存到）· 推荐（推荐源/按账号推荐）· 界面帧率（30/60）· LoliMedia（重启刷新）· 账号（扫码/退出/刷新 + 版本号）· 诊断（查看运行日志/清中间文件） |
| 搜索 | 大搜索框（系统输入法）+ 搜索/清空按钮 + 视频/作者/图文三个 chip；未搜索时显示搜索历史（可点） |
| 我的 | 投稿 / 收藏 / 下载 三个 tab；收藏夹横滑条；离线时顶栏显示「离线缓存」 |

### 交互修复记录（2026-11-22 00:20–01:05，脚本自检 + 用户验收）

- **搜索**：新增「清空」按钮（回到空搜索框 + 历史）；历史改为落文件 `/userdisk/bili_downloader/hist.json`（原来用 `$falcon.jsapi.storage`，每次冷启动 `n=0` 不持久），冷启动实测 `BD hist n=4 first=明日方舟`。
- **详情返回**：记住本轮浏览的来源列表页 `srcMode`，任意嵌套深度一步返回来源页（日志 `BD detail back to browse (from author)`）。
- **作者页数据**：`rowItems` 之前对所有视图都返回浏览列表，导致作者页显示首页推荐 —— 已按视图分流（search / author / mine / list）；搜索结果里的作者用圆形头像卡片。
- **返回键失灵**：`authorFrom` 会自指成 `author`（作者页→视频→作者页），点返回等于没动；现在从详情进作者页记住 `detail`，并加兜底 `(back === author) ? browse : back`。
- **跳去别的视频（触摸穿透）**：从搜索进详情时底层横滑行仍挂载以保留滚动位置，落在详情页空隙的触摸会漏到下层卡片；现在详情/评论浮层整块挂 `@click="noopTap"` 吞掉触摸，并加 400ms 视图切换锁（日志 `BD tap locked`）。
- **个人主页**：收藏夹条改成横向 scroller（28 个收藏夹可滑）；下载页封面改为优先远端 `archive.biliimg.com`，离线回退本地 `file://` 路径。
- **设备清理**：删除测试下载（EZ / IN / AT 共 133MB）、`_probe` 探测目录与 LoliMedia 索引里的测试条目；保留 `hist.json`（搜索历史）。
- **收藏夹间距**：`.favinner .chip` 是后代选择器，Weex 不支持（构建报 `Selector ... is not supported`），改为单独类 `.favChip`（`margin-right:0.9vw`），收藏夹横向列表间距才真正生效。
- **本轮产物**：`8001795325325326.1_0_2.amr`，108998 B，SHA256 `67552859D82730A54A699F68CB859B9D8E9D1DE00AE768204161E19CDBF1B64C`（`aiot-cli -q -p` 正式包，含 1.0.2 的 19 项修复；已装机冷启动验证 `BD mounted` → `BD splash skip (seen v2)` → `BD list 20`）。

### 2026-11-22 01:25–01:33 收尾修的三处

- **二维码不显示（真 bug）**：`startQr` 里用了 `Math.round(sw * 0.42)`，而 `sw` 是 `data()` 内部的局部变量（`const sw = envNum('deviceWidth', 960)`），方法作用域里根本没有 → `ReferenceError` 被 async 吞掉，二维码文件从未生成（日志只有 `BD qr gen ok=true`，没有后续 `QR png`）。改成 `Math.round(this.N.qr * 2)`，并给 `encodeQr` / `writeQrPng` 各加 try/catch + 日志。
  验证：`QR png size=196 scale=4 bytes=5164 ok=true` → `BD qr img file:///userdisk/bili_downloader/qr.png` → `BD qr poll round=0 state=waiting`；把设备上的 PNG 拉回本地用 jsQR 解码，得到 `https://passport.bilibili.com/x/passport-tv-login/h5/qrcode/auth?auth_code=…`，说明矩阵与 PNG 编码都正确。
- **未登录头像**：原来是 LoliMedia 资源里的橙色圆（实际是番茄小说 icon），换成自制的中性灰圆 + 人形剪影（`src/assets/icons/ic_user.png`，128×128）。
- **详情页重启入口**：下载到 LoliMedia 完成时，封面中间多一个「重启 LoliMedia 刷新列表」按钮，下面一行小字说明为什么必须重启（同一宿主进程、本应用会一起关闭、约 16 秒后自动回到 LoliMedia）。
