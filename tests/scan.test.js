import { test } from 'node:test';
import assert from 'node:assert/strict';
import { connectDataFromText, connectLinkData } from '../js/sync.js';
import { readQr } from '../js/scan.js';
import { qrMatrix } from '../js/qr.js';

const data = connectLinkData({ owner: 'someone', repo: 'wengu-data', token: 'github_pat_test123' });
const link = `https://someone.github.io/wengu/#/sync/connect/${data}`;

test('扫到的字: 温故的连接二维码才认', () => {
  assert.equal(connectDataFromText(link), data);
  assert.equal(connectDataFromText(`  ${link}\n`), data);
  assert.equal(connectDataFromText('https://example.com/'), null);
  assert.equal(connectDataFromText('https://someone.github.io/wengu/#/sync/connect/abc'), null); // 看不懂的
  assert.equal(connectDataFromText(null), null);
});

// 把二维码画成一张图 (每格 4 像素, 四周留白), 再认回来
function image(text, scale = 4, quiet = 4) {
  const m = qrMatrix(text);
  const n = (m.length + quiet * 2) * scale;
  const px = new Uint8ClampedArray(n * n * 4).fill(255);
  m.forEach((row, r) =>
    row.forEach((dark, c) => {
      if (!dark) return;
      for (let y = 0; y < scale; y++)
        for (let x = 0; x < scale; x++) {
          const i = (((r + quiet) * scale + y) * n + (c + quiet) * scale + x) * 4;
          px[i] = px[i + 1] = px[i + 2] = 0;
        }
    }),
  );
  return { px, n };
}

test('认二维码: 「在手机上连接」出的二维码能认回原来的链接', () => {
  const { px, n } = image(link);
  assert.equal(readQr(px, n, n), link);
  assert.equal(connectDataFromText(readQr(px, n, n)), data);
});

test('认二维码: 白纸上没有二维码返回 null', () => {
  const px = new Uint8ClampedArray(100 * 100 * 4).fill(255);
  assert.equal(readQr(px, 100, 100), null);
});
