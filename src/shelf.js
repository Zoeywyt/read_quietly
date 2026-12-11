'use strict';
const input = document.querySelector('#key');
const status = document.querySelector('#status');
const summary = document.querySelector('#summary');
const books = document.querySelector('#books');
const save = document.querySelector('#save');
const refresh = document.querySelector('#refresh');
async function sync(key) {
  save.disabled = refresh.disabled = true; status.textContent = '正在验证并读取书架…';
  try {
    const result = await window.readQuietly.load(key);
    if (result.error) { status.textContent = result.error; return; }
    input.value = ''; status.textContent = result.shelf.upgradeInfo || '';
    const { books: items, albums, hasMp } = result.shelf;
    summary.textContent = `共 ${items.length + albums.length + Number(hasMp)} 个条目 · ${items.length} 本电子书 · ${albums.length} 本有声书${hasMp ? ' · 文章收藏' : ''}`;
    books.replaceChildren();
    for (const item of items) {
      const card = document.createElement('div'); card.className = 'book';
      const title = document.createElement('strong'); title.textContent = item.title || '未命名书籍';
      const author = document.createElement('small'); author.textContent = item.author || '未知作者';
      card.append(title, author);
      const url = item.readerLink || item.deepLink;
      if (url) {
        const button = document.createElement('button'); button.textContent = item.readerLink ? '打开阅读' : '查看详情';
        button.addEventListener('click', () => window.readQuietly.open(url)); card.append(button);
      }
      books.append(card);
    }
    for (const item of albums) {
      const card = document.createElement('div'); card.className = 'book';
      const title = document.createElement('strong'); title.textContent = item.title || '未命名有声书';
      const author = document.createElement('small'); author.textContent = `${item.author || '未知作者'} · 有声书`;
      card.append(title, author); books.append(card);
    }
  } catch { status.textContent = '读取书架失败，请稍后重试'; }
  finally { save.disabled = refresh.disabled = false; }
}
save.addEventListener('click', () => sync(input.value));
refresh.addEventListener('click', () => sync());
document.querySelector('#reader').addEventListener('click', () => window.readQuietly.reader());
document.querySelector('#get-key').addEventListener('click', (event) => {
  event.preventDefault(); window.readQuietly.open('https://weread.qq.com/r/weread-skills');
});
window.readQuietly.hasKey().then((hasKey) => { if (hasKey) sync(); });
