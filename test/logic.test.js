const assert = require('node:assert/strict');
const { test } = require('node:test');
const { isTrustedPage, bounded } = require('../src/logic');

test('only the official HTTPS host can navigate inside the authenticated window', () => {
  assert.equal(isTrustedPage('https://weread.qq.com/web/reader/abc'), true);
  for (const url of ['http://weread.qq.com/', 'https://weread.qq.com.evil.test/',
    'https://fake-weread.qq.com/', 'javascript:alert(1)', 'file:///etc/passwd', 'nonsense']) {
    assert.equal(isTrustedPage(url), false, url);
  }
});

test('settings clamp unexpected values from persistent storage', () => {
  assert.equal(bounded(Number.NaN, 17, 11, 32), 17);
  assert.equal(bounded(-100, 17, 11, 32), 11);
  assert.equal(bounded(100, 17, 11, 32), 32);
});
