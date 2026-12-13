import { BasePage } from './base-page.js';
import { probeNative } from './services/native.js';

const DESIGN_WIDTH = 960;

function viewportWidth() {
  try {
    if (typeof WXEnvironment !== 'undefined' && WXEnvironment && WXEnvironment.deviceWidth > 0) {
      return Number(WXEnvironment.deviceWidth);
    }
  } catch (e) {}
  return DESIGN_WIDTH;
}

class App extends $falcon.App {
  onLaunch(options) {
    super.onLaunch(options);
    const w = viewportWidth();
    this.setViewPort(w);
    $falcon.useDefaultBasePageClass(BasePage);
    console.warn('BD viewport=' + w);
    // P5 自检：原生能力探测（penio → fs + global.execShell → none）
    // 探测失败不会让应用白屏，页面会自己提示「固件缺少模块」
    probeNative().then(function (b) {
      console.warn('BD native=' + b.kind);
      if (b.kind === 'penio') {
        try {
          console.warn('BD penio ' + b.penio.version() + ' sh=' + b.penio.execShell('true'));
        } catch (e) {
          console.warn('BD penio selfcheck err ' + ((e && e.message) || e));
        }
      }
    });
  }
}

export default App;