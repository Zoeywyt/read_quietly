'use strict';

function bounded(value, fallback, min, max) {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

function isTrustedPage(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && parsed.hostname === 'weread.qq.com';
  } catch { return false; }
}

module.exports = { bounded, isTrustedPage };
