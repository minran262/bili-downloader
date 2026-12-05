// 轻量补间：Weex 里没有 rAF，用 setTimeout(16) 驱动，20~60 帧足够顺滑。
export function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

export function easeOutQuint(t) {
  return 1 - Math.pow(1 - t, 5);
}

export function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

// 先小幅回弹再落位（"非线性"手感，用在 toast / 按钮反馈上）
export function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

export function tween(ms, ease, step, done) {
  const dur = Math.max(1, Number(ms) || 200);
  const fn = typeof ease === 'function' ? ease : easeOutCubic;
  const t0 = Date.now();
  const tick = function () {
    const p = Math.min(1, (Date.now() - t0) / dur);
    try {
      step(fn(p), p);
    } catch (e) {
      // 动画失败不影响业务
    }
    if (p < 1) setTimeout(tick, 16);
    else if (typeof done === 'function') done();
  };
  tick();
}
