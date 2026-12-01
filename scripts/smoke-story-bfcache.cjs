// Exercise real HTTP history traversal: file URLs do not reliably enter BFCache.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const { withBrowser } = require('./smoke-browser.cjs');

const root = path.resolve(__dirname, '../game');
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2',
};

async function serve(request, response) {
  const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
  const file = path.resolve(root, '.' + pathname.slice('/game'.length));
  if (!pathname.startsWith('/game/') || !file.startsWith(root + path.sep)) {
    response.writeHead(404).end();
    return;
  }
  try {
    const content = await fs.readFile(file);
    response.writeHead(200, {
      'Content-Type': types[path.extname(file)] || 'application/octet-stream',
      'Content-Length': content.length,
    }).end(content);
  } catch {
    response.writeHead(404).end();
  }
}

async function smoke({ open, page, evaluate, pointerClick, pressKey, until }) {
  await open('game/pages/menu.html');
  await evaluate('GameProgress.newGame("测试旅人"); GamePreferences.setVolume("music", 0)');
  for (const [story, destination] of [
    ['game/story/chapter-0/background.html', 'game/map/index.html'],
    ['game/story/chapter-1/plot.html', 'game/battle/index.html'],
  ]) {
    await open(story);
    const lines = await evaluate('(storyScene.nodes?.history.lines ?? storyScene.lines).slice(0, 4).map(line => line.text)');
    const waitForLine = index => until(story + ' line ' + (index + 1), () => evaluate(`
      document.querySelector('#story-player .text')?.textContent === ${JSON.stringify(lines[index])}
      && getComputedStyle(document.querySelector('.image-container')).visibility === 'visible'
      && document.body.dataset.storyTransitioning !== 'true'`));
    await waitForLine(0);
    await pointerClick('.image-container');
    await waitForLine(1);
    await evaluate('window.addEventListener("pageshow", event => { window.restoredFromCache = event.persisted; }, { once: true })');
    await pointerClick('[data-story-skip]');
    await page(destination);
    await evaluate('history.back()');
    await page(story);
    assert.equal(await evaluate('window.restoredFromCache'), true, story + ' must return from BFCache');
    await waitForLine(1);
    await pointerClick('.image-container');
    await waitForLine(2);
    await pressKey('Space');
    await waitForLine(3);
    await pointerClick('[data-story-skip]');
    await page(destination);
    console.log('PASS  BFCache restores ' + story + ' with working pointer, keyboard and skip');
  }
}

async function main() {
  const server = http.createServer((req, res) => {
    serve(req, res).catch(() => res.writeHead(500).end());
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  try {
    await withBrowser(smoke, { origin: 'http://127.0.0.1:' + server.address().port });
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
}

main().catch(error => { console.error(error.stack || error.message); process.exitCode = 1; });
