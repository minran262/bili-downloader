/*
 * penio —— 有道词典笔 P5（RK3566 / Buildroot）原生 JSAPI 模块
 *
 * 存在理由：P5 固件的框架只带 events / qjs-dbus / util 三个 JS 模块，
 * 没有 fs，也没有 X6 Pro 上那个 global.execShell。原版 bili-downloader
 * 一上来就 import 'fs' 和 'global'，在 P5 上挂载阶段直接 ReferenceError
 * → 黑屏。这里把缺的四样补回来：执行 shell、读文件、写文件、取文件大小。
 *
 * 约束：
 *  - 纯 C，不链 libstdc++；除 libc 外不依赖任何库（设备上没有 libssl 头）。
 *  - 导出走 QuickJS CModule（与 cgnative 同款骨架），模块名 "penio"。
 *  - execShell 同步阻塞，与 X6 Pro 的 global.execShell 语义一致（返回 bool，无 stdout）。
 */
#include <dirent.h>
#include <signal.h>
#include <spawn.h>
#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <sys/types.h>
#include <sys/wait.h>
#include <unistd.h>

#include "quickjs.h"

extern char **environ;

#define PENIO_VERSION "penio 1.0.0 (p5/rk3566)"

/* ---------------- 小工具 ---------------- */

static char *read_whole(const char *path, size_t *out_len) {
    FILE *f = fopen(path, "rb");
    if (!f) return NULL;
    if (fseek(f, 0, SEEK_END) != 0) { fclose(f); return NULL; }
    long n = ftell(f);
    if (n < 0) { fclose(f); return NULL; }
    rewind(f);
    char *buf = (char *)malloc((size_t)n + 1);
    if (!buf) { fclose(f); return NULL; }
    size_t got = fread(buf, 1, (size_t)n, f);
    fclose(f);
    buf[got] = '\0';
    if (out_len) *out_len = got;
    return buf;
}

static int write_whole(const char *path, const char *data, size_t len) {
    FILE *f = fopen(path, "wb");
    if (!f) return 0;
    size_t put = len ? fwrite(data, 1, len, f) : 0;
    int ok = (put == len) && (fflush(f) == 0);
    fclose(f);
    return ok;
}

static int mkdir_p(const char *path) {
    char tmp[1024];
    size_t len = strlen(path);
    if (len == 0 || len >= sizeof(tmp)) return 0;
    memcpy(tmp, path, len + 1);
    for (size_t i = 1; i < len; i++) {
        if (tmp[i] != '/') continue;
        tmp[i] = '\0';
        if (mkdir(tmp, 0755) != 0 && errno != EEXIST) return 0;
        tmp[i] = '/';
    }
    if (mkdir(tmp, 0755) != 0 && errno != EEXIST) return 0;
    return 1;
}

/* ---------------- 导出函数 ---------------- */

static JSValue js_version(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv) {
    (void)this_val; (void)argc; (void)argv;
    return JS_NewString(ctx, PENIO_VERSION);
}

/* execShell(cmd) -> bool —— 同步等子进程结束，退出码 0 才算 true
 *
 * 用 posix_spawn 而不是 fork：宿主是多线程进程，fork 出来的子进程如果
 * 在 exec 之前碰上别的线程持有的 malloc/stdio 锁，就会**永远卡在 open() 里**，
 * 表现为父进程 waitpid 挂死 → QuickJS 主线程冻住 → UI 停在半路（真机踩过：
 * "写入索引…"卡死）。posix_spawn 走 clone+exec，不会继承这把锁。
 */
/* ---- 执行核心 ----
 * 真机结论（P5 / Buildroot 2018.02）：
 *   1) posix_spawn 一律失败（返回 -1，libc 不支持/被裁）→ 只能 fork+execl。
 *   2) 宿主把 SIGCHLD 设成了 SIG_IGN（自动回收子进程），于是我们的 waitpid
 *      永远拿到 -1/ECHILD —— 命令其实**照跑不误**，但拿不到退出码，sh() 全报 false。
 *      （这就是「LoliMedia 索引明明写进去了，UI 却报写入失败」的真凶。）
 *   对策：fork 前把 SIGCHLD 临时改回 SIG_DFL，waitpid 拿到状态后再还原。
 *   窗口只有子进程存活的那几十毫秒，宿主这段时间退出的别家子进程最多变僵尸，
 *   不会丢数据。
 */
static int penio_run(const char *cmd) {
    struct sigaction old, tmp;
    int changed = 0;
    if (sigaction(SIGCHLD, NULL, &old) == 0 && (old.sa_handler == SIG_IGN)) {
        tmp = old;
        tmp.sa_handler = SIG_DFL;
        if (sigaction(SIGCHLD, &tmp, NULL) == 0) changed = 1;
    }

    int out = -1;
    pid_t pid = fork();
    if (pid == 0) {
        int dn = open("/dev/null", O_RDWR);
        if (dn >= 0) {
            dup2(dn, 0);
            dup2(dn, 1);
            dup2(dn, 2);
            if (dn > 2) close(dn);
        }
        execl("/bin/sh", "sh", "-c", cmd, (char *)NULL);
        _exit(127);
    }
    if (pid > 0) {
        int status = 0;
        while (waitpid(pid, &status, 0) < 0) {
            if (errno != EINTR) break;
        }
        out = WIFEXITED(status) ? WEXITSTATUS(status) : -2;
    }

    if (changed) sigaction(SIGCHLD, &old, NULL);
    return out;
}

static JSValue js_exec_shell(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv) {
    (void)this_val;
    if (argc < 1) return JS_NewBool(ctx, 0);
    const char *cmd = JS_ToCString(ctx, argv[0]);
    if (!cmd) return JS_NewBool(ctx, 0);
    int rc = penio_run(cmd);
    JS_FreeCString(ctx, cmd);
    return JS_NewBool(ctx, rc == 0);
}

/* readFile(path) -> string | null */
static JSValue js_read_file(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv) {
    (void)this_val;
    if (argc < 1) return JS_NULL;
    const char *path = JS_ToCString(ctx, argv[0]);
    if (!path) return JS_NULL;
    size_t len = 0;
    char *buf = read_whole(path, &len);
    JS_FreeCString(ctx, path);
    if (!buf) return JS_NULL;
    JSValue ret = JS_NewStringLen(ctx, buf, len);
    free(buf);
    return ret;
}

/* writeFile(path, data) -> bool */
static JSValue js_write_file(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv) {
    (void)this_val;
    if (argc < 2) return JS_NewBool(ctx, 0);
    const char *path = JS_ToCString(ctx, argv[0]);
    if (!path) return JS_NewBool(ctx, 0);
    size_t len = 0;
    const char *data = JS_ToCStringLen(ctx, &len, argv[1]);
    int ok = 0;
    if (data) {
        ok = write_whole(path, data, len);
        JS_FreeCString(ctx, data);
    }
    JS_FreeCString(ctx, path);
    return JS_NewBool(ctx, ok);
}

/* fileExists(path) -> bool */
static JSValue js_file_exists(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv) {
    (void)this_val;
    if (argc < 1) return JS_NewBool(ctx, 0);
    const char *path = JS_ToCString(ctx, argv[0]);
    if (!path) return JS_NewBool(ctx, 0);
    struct stat st;
    int ok = (stat(path, &st) == 0);
    JS_FreeCString(ctx, path);
    return JS_NewBool(ctx, ok);
}

/* fileSize(path) -> number（不存在返回 -1） */
static JSValue js_file_size(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv) {
    (void)this_val;
    if (argc < 1) return JS_NewInt64(ctx, -1);
    const char *path = JS_ToCString(ctx, argv[0]);
    if (!path) return JS_NewInt64(ctx, -1);
    struct stat st;
    int64_t size = (stat(path, &st) == 0) ? (int64_t)st.st_size : -1;
    JS_FreeCString(ctx, path);
    return JS_NewInt64(ctx, size);
}

/* listDir(path) -> [names...] （目录不存在返回空数组） */
static JSValue js_list_dir(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv) {
    (void)this_val;
    JSValue arr = JS_NewArray(ctx);
    if (argc < 1) return arr;
    const char *path = JS_ToCString(ctx, argv[0]);
    if (!path) return arr;
    DIR *d = opendir(path);
    if (d) {
        struct dirent *e;
        uint32_t i = 0;
        while ((e = readdir(d)) != NULL) {
            if (strcmp(e->d_name, ".") == 0 || strcmp(e->d_name, "..") == 0) continue;
            JS_SetPropertyUint32(ctx, arr, i++, JS_NewString(ctx, e->d_name));
        }
        closedir(d);
    }
    JS_FreeCString(ctx, path);
    return arr;
}

/* mkdirp(path) -> bool */
static JSValue js_mkdir_p(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv) {
    (void)this_val;
    if (argc < 1) return JS_NewBool(ctx, 0);
    const char *path = JS_ToCString(ctx, argv[0]);
    if (!path) return JS_NewBool(ctx, 0);
    int ok = mkdir_p(path);
    JS_FreeCString(ctx, path);
    return JS_NewBool(ctx, ok);
}

/* execShellRc(cmd) -> number —— 诊断用：返回子进程退出码
 *   0       成功
 *   >0      该命令的退出码
 *   -1      posix_spawn 本身失败 / waitpid 出错
 *   -2      被信号杀死
 * 与 execShell 走同一套 spawn 流程，用来区分「壳没跑起来」和「命令自己报错」。
 */
static JSValue js_exec_shell_rc(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv) {
    (void)this_val;
    if (argc < 1) return JS_NewInt64(ctx, -1);
    const char *cmd = JS_ToCString(ctx, argv[0]);
    if (!cmd) return JS_NewInt64(ctx, -1);
    int rc = penio_run(cmd);
    JS_FreeCString(ctx, cmd);
    return JS_NewInt64(ctx, rc);
}

/* ---------------- 模块注册 ---------------- */

#define PENIO_EXPORTS(F)                   \
    F("version",   js_version,   0)        \
    F("execShell", js_exec_shell, 1)       \
    F("execShellRc", js_exec_shell_rc, 1)  \
    F("readFile",  js_read_file, 1)        \
    F("writeFile", js_write_file, 2)       \
    F("fileExists", js_file_exists, 1)     \
    F("fileSize",  js_file_size, 1)        \
    F("listDir",   js_list_dir,  1)        \
    F("mkdirp",    js_mkdir_p,   1)

static int penio_module_init(JSContext *ctx, JSModuleDef *m) {
    JSValue def = JS_NewObject(ctx);
#define PENIO_DEF(name, fn, len)                                                          \
    do {                                                                                  \
        JS_SetPropertyStr(ctx, def, name, JS_NewCFunction(ctx, fn, name, len));           \
        JS_SetModuleExport(ctx, m, name, JS_NewCFunction(ctx, fn, name, len));            \
    } while (0);
    PENIO_EXPORTS(PENIO_DEF)
#undef PENIO_DEF
    JS_SetModuleExport(ctx, m, "default", def);
    return 0;
}

static JSModuleDef *penio_module_load(JSContext *ctx, const char *module_name) {
    if (strcmp(module_name, "penio") != 0) return NULL;
    JSModuleDef *m = JS_NewCModule(ctx, module_name, penio_module_init);
    if (!m) return NULL;
#define PENIO_ADD(name, fn, len) JS_AddModuleExport(ctx, m, name);
    PENIO_EXPORTS(PENIO_ADD)
#undef PENIO_ADD
    JS_AddModuleExport(ctx, m, "default");
    return m;
}

typedef JSModuleDef *(*PenioLoadCModuleFunction)(JSContext *ctx, const char *module_name);
extern void registerCModuleLoader(const char *module_name, PenioLoadCModuleFunction loader);

__attribute__((visibility("default"))) void custom_init_jsapis(void) {
    registerCModuleLoader("penio", &penio_module_load);
}
