// 认二维码 (扫码连接同步用; js/vendor/jsqr.js: jsQR, Apache-2.0)。打开扫码时才载入 (这个库 250 KB)

import jsQR from './vendor/jsqr.js';

// 一帧画面 (RGBA) 里找二维码, 返回里面的字; 没找到返回 null
export function readQr(rgba, width, height) {
  const r = jsQR(rgba, width, height, { inversionAttempts: 'dontInvert' });
  return r ? r.data : null;
}
