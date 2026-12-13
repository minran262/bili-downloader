# 编译 libjsapi_penio.so（P5 / RK3566 的 shell + 文件原语）
#
# 依赖：
#   zig 0.13.0            —— 默认 ..\env\pyzig\ziglang\zig.exe，可用 ZIG_EXE 覆盖
#   quickjs-2020-07-05 头 —— 设备 package.json 里 quickjs 版本就是 20200705，ABI 对得上
#                            默认 ..\env\quickjs-2020-07-05，可用 QJS_INC 覆盖
#
# 产物：libs/libjsapi_penio.so（打包时 aiot-vue-cli 会自动同步进 AMR 的 libs/）
$ErrorActionPreference = 'Stop'
$base = Split-Path -Parent $PSScriptRoot

$zig = $env:ZIG_EXE
if (-not $zig) {
  $c = Join-Path (Split-Path -Parent $base) 'env\pyzig\ziglang\zig.exe'
  if (Test-Path $c) { $zig = $c }
}
if (-not $zig -or -not (Test-Path $zig)) { throw 'zig not found: set ZIG_EXE' }

$qjs = $env:QJS_INC
if (-not $qjs) {
  $c = Join-Path (Split-Path -Parent $base) 'env\quickjs-2020-07-05'
  if (Test-Path $c) { $qjs = $c }
}
if (-not $qjs -or -not (Test-Path $qjs)) { throw 'quickjs headers not found: set QJS_INC' }

$cache = if ($env:ZIG_CACHE) { $env:ZIG_CACHE } else { Join-Path $env:TEMP 'bd-zig-cache' }
$env:ZIG_GLOBAL_CACHE_DIR = $cache
$env:ZIG_LOCAL_CACHE_DIR = $cache + '-local'

$out = "$base\libs\libjsapi_penio.so"
New-Item -ItemType Directory -Force -Path "$base\libs" | Out-Null

# 不链接 libquickjs：JS_* 全部留 undefined，由宿主 libfalcon 在 dlopen 时解析
$args0 = @(
  'cc', '-target', 'aarch64-linux-gnu.2.17',
  '-O2', '-g0', '-Wl,-s', '-fPIC', '-shared', '-fvisibility=hidden',
  '-I', $qjs,
  '-o', $out,
  "$base\native\csrc\penio\penio.c"
)
& $zig @args0
if ($LASTEXITCODE -ne 0) { throw 'build fail: libjsapi_penio.so' }
Write-Host ("OK -> {0} ({1} KB)" -f $out, [math]::Round((Get-Item $out).Length / 1KB, 1)) -ForegroundColor Green
