#!/usr/bin/env bash
# 编译 libjsapi_penio.so（P5 / RK3566 的 shell + 文件原语）
#
# 依赖：
#   zig 0.13.0                —— 用 ZIG_EXE 指定，或在 PATH 里
#   quickjs-2020-07-05 头文件 —— 用 QJS_INC 指定；设备 package.json 的 quickjs.version
#                                就是 20200705，所以头文件版本必须对得上
#
# 用法：
#   ./native/build-penio.sh
#   ZIG_EXE=/opt/zig QJS_INC=/opt/quickjs-2020-07-05 ./native/build-penio.sh
#
# 产物：libs/libjsapi_penio.so（打包时 aiot-vue-cli 会自动同步进 AMR 的 libs/）
set -euo pipefail

BASE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ZIG="${ZIG_EXE:-$(command -v zig || true)}"
QJS="${QJS_INC:-}"

# Git-Bash/MSYS 下 zig 是原生 Windows 程序，不认 /d/... 这种路径，转一下
to_native() {
  if command -v cygpath >/dev/null 2>&1; then cygpath -w "$1"; else printf '%s' "$1"; fi
}

if [ -z "$ZIG" ] || [ ! -x "$ZIG" ]; then
  echo "zig not found: set ZIG_EXE" >&2
  exit 1
fi
if [ -z "$QJS" ] || [ ! -d "$QJS" ]; then
  echo "quickjs headers not found: set QJS_INC" >&2
  exit 1
fi

export ZIG_GLOBAL_CACHE_DIR="${ZIG_CACHE:-${TMPDIR:-/tmp}/bd-zig-cache}"
export ZIG_LOCAL_CACHE_DIR="$ZIG_GLOBAL_CACHE_DIR-local"

mkdir -p "$BASE/libs"
OUT="$BASE/libs/libjsapi_penio.so"

# 不链接 libquickjs：JS_* 全部留 undefined，由宿主 libfalcon 在 dlopen 时解析
"$ZIG" cc -target aarch64-linux-gnu.2.17 \
  -O2 -g0 -Wl,-s -fPIC -shared -fvisibility=hidden \
  -I "$(to_native "$QJS")" \
  -o "$(to_native "$OUT")" \
  "$(to_native "$BASE/native/csrc/penio/penio.c")"

echo "OK -> $OUT ($(du -h "$OUT" | cut -f1))"
