// Exercise relocated pages and resources in an isolated browser profile.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { fileURLToPath, pathToFileURL } = require('node:url');
const { withBrowser } = require('./smoke-browser.cjs');
const { startGame } = require('./smoke-player-helpers.cjs');
const { openingToMap, readScene } = require('./smoke-story-helpers.cjs');

const root = path.resolve(__dirname, '..');
const mapPage = 'game/map/index.html';
const battlePage = 'game/battle/index.html';

function htmlPages(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(directory, entry.name);
    return entry.isDirectory() ? htmlPages(full)
      : entry.name.endsWith('.html') ? [path.relative(root, full).split(path.sep).join('/')] : [];
  });
}

async function smoke({ pressKey, evaluate, click, pointerClick, page, open, cdp, until }) {
  // Capture browser resource errors before a page's first script or stylesheet loads.
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `
    window.__localResourceErrors = [];
    window.addEventListener('error', event => {
      const element = event.target;
      const url = element?.currentSrc || element?.src || element?.href;
      if (typeof url === 'string' && url.startsWith('file:')) {
        window.__localResourceErrors.push(url);
      }
    }, true);
  ` });

  async function resources(label) {
    if (await evaluate('!!document.getElementById("story-player")')) {
      await until('story image in ' + label,
        () => evaluate('!!document.querySelector("#story-player img")'));
    }
    await until('images in ' + label, () => evaluate(`
      Array.from(document.images).every(image => image.complete)
    `));
    await evaluate('window.__fontsReady = false; document.fonts.ready.then(() => { window.__fontsReady = true; });');
    await until('fonts in ' + label, () => evaluate('window.__fontsReady'));
    const assets = await evaluate(`(() => {
      const urls = new Set();
      function add(value) {
        if (!value) return;
        try {
          const url = new URL(value, document.baseURI);
          if (url.protocol === 'file:') urls.add(url.href);
        } catch {}
      }
      for (const element of document.querySelectorAll('script[src], link[rel="stylesheet"], img, audio, video, source')) {
        add(element.currentSrc || element.src || element.href);
      }
      for (const resource of performance.getEntriesByType('resource')) add(resource.name);
      for (const element of document.querySelectorAll('*')) {
        for (const pseudo of [null, '::before', '::after']) {
          const background = getComputedStyle(element, pseudo).backgroundImage;
          for (const match of background.matchAll(/url\\(["']?([^"')]+)["']?\\)/g)) add(match[1]);
        }
      }
      return {
        urls: Array.from(urls),
        errors: window.__localResourceErrors,
        brokenImages: Array.from(document.images)
          .filter(image => image.src.startsWith('file:') && !image.naturalWidth)
          .map(image => image.src),
        brokenFonts: Array.from(document.fonts)
          .filter(font => font.status === 'error').map(font => font.family),
      };
    })()`);
    assert.deepEqual(assets.errors, [], label + ': failed local resources');
    assert.deepEqual(assets.brokenImages, [], label + ': broken images');
    assert.deepEqual(assets.brokenFonts, [], label + ': failed fonts');
    for (const url of assets.urls) {
      assert.ok(fs.existsSync(fileURLToPath(url)), label + ': missing ' + url);
    }
  }

  // Obtain progress through the actual new-game and opening controls.
  await open('game/pages/menu.html');
  await startGame({ evaluate, click: pointerClick, page, cdp, until });
  await openingToMap({ evaluate, click, page, cdp, until });
  await evaluate('localStorage.setItem("IsFirstPlay", "false")');
  const fixture = await evaluate('Object.fromEntries(Object.entries(localStorage))');

  async function reset() {
    await evaluate(`
      localStorage.clear();
      for (const [key, value] of Object.entries(${JSON.stringify(fixture)})) localStorage.setItem(key, value);
    `);
  }

  const pages = ['index.html', ...htmlPages(path.join(root, 'game')).sort()];
  for (const file of pages) {
    await reset();
    if (file === 'index.html') {
      await cdp.send('Page.navigate', { url: pathToFileURL(path.join(root, file)).href });
      await page('game/pages/menu.html');
    } else await open(file);
    await resources(file);
  }
  console.log('PASS  ' + pages.length + ' runtime pages, local resources and initial story images');

  for (const [chapter, entry, nodes, destination] of [
    [3, 'plot', ['road', 'city'], battlePage],
    [3, 'plot-after', ['wall', 'road'], mapPage],
    [4, 'plot1', ['sea', 'island'], battlePage],
    [6, 'plot1', ['confession', 'messenger', 'meeting'], battlePage],
  ]) {
    await reset();
    await evaluate(`(() => {
      const current = JSON.parse(localStorage.current);
      current.level = ${chapter - 1};
      localStorage.current = JSON.stringify(current);
    })()`);
    await open('game/story/chapter-' + chapter + '/' + entry + '.html');
    await evaluate('window.initialStoryDocument = document');
    for (const node of nodes) {
      await until('chapter ' + chapter + ' dialogue ' + node, () => evaluate(
        'document.getElementById("story-player")?.dataset.storyNode === ' + JSON.stringify(node)));
      assert.ok(await evaluate('window.initialStoryDocument === document'), 'A dialogue change replaced the page');
      await readScene({ evaluate, click: pointerClick, cdp, until }, node);
    }
    await page(destination);
    if (destination === battlePage) assert.equal(await evaluate('level'), chapter - 1);
  }
  console.log('PASS  consecutive chapter 3, 4 and 6 dialogues retain their document and reach the authored exit');

  // Both authored post-battle variants must finish on the map with chapter 5
  // available; simply changing the skip destination would miss this route.
  for (const poison of [false, true]) {
    await reset();
    await evaluate(`(() => {
      const current = JSON.parse(localStorage.current);
      current.level = 3;
      current.hidden_clue_poison = ${poison};
      current.hidden_clue_god = ${poison};
      localStorage.current = JSON.stringify(current);
      for (let level = 1; level <= 4; level++) localStorage.setItem('level' + level, '1');
      localStorage.MSYgamename = '第四章';
    })()`);
    await open('game/story/chapter-4/plot3.html');
    assert.equal(await evaluate('storyScene.lines.length'), poison ? 3 : 8);
    await readScene({ evaluate, click: pointerClick, cdp, until });
    await page(mapPage);
    const saved = await evaluate('JSON.parse(localStorage.getItem("game.save"))');
    assert.equal(saved.progress.levels[3], 1);
    assert.equal(saved.progress.current.hidden_clue_poison, poison);
    assert.equal(saved.progress.current.hidden_clue_god, poison);
    await pointerClick('#Level5');
    await page('game/story/chapter-5/plot1.html');
    assert.equal(await evaluate('JSON.parse(localStorage.current).level'), 4);
    assert.equal(await evaluate('localStorage.MSYgamename'), '第五章');
  }
  console.log('PASS  both chapter 4 endings naturally return to the map and continue into chapter 5');

  const achievementKeys = ['ach1', 'ach2', 'ach3', 'ach4', 'ach6', 'ach7', 'ach8'];
  for (const unlocked of [[], ['ach2', 'ach4', 'ach6', 'ach8'], ['ach1', 'ach3', 'ach7']]) {
    await reset();
    await evaluate('localStorage.testachievement = ' + JSON.stringify(JSON.stringify(
      Object.fromEntries(achievementKeys.map(key => [key, Number(unlocked.includes(key))])))));
    await evaluate('window.__achievementDocumentBeforeOpen = true');
    await open('game/pages/achievements.html');
    assert.equal(await evaluate('window.__achievementDocumentBeforeOpen'), undefined,
      'Opening the same URL must wait for the new document before reading its cards');
    const cards = await evaluate(`Array.from(document.querySelectorAll('.exh_border')).map(card => ({
      key: card.dataset.achievement, title: card.querySelector('.exh').textContent.trim(),
      description: card.querySelector('.exh_back').textContent.trim(),
      unlocked: card.style.backgroundImage.includes('ach-front.png'),
    }))`);
    assert.deepEqual(cards.map(card => card.key), achievementKeys);
    for (const card of cards) assert.equal(card.unlocked, unlocked.includes(card.key),
      card.key + ': achievement status was mapped to a different card');
    const hidden = cards.find(card => card.key === 'ach3');
    assert.equal(hidden.title, unlocked.includes('ach3') ? '铲除神族' : '隐藏成就');
    assert.equal(hidden.description, unlocked.includes('ach3') ? '用主角或者鸢阑击杀叶岱' : '隐藏成就详情将在解锁后显示');
    assert.equal(cards.find(card => card.key === 'ach6').title, '神所创造的世界 并非完美');
    assert.equal(cards.find(card => card.key === 'ach7').title, '唯我独尊');
    assert.equal(cards.find(card => card.key === 'ach8').title, '杀人如麻 以杀证道');
    // The existing card CSS transitions background images for 600 ms. Check
    // the assigned state above immediately, then observe the settled rendering.
    await until('achievement card transitions finish', () => evaluate(`
      Array.from(document.querySelectorAll('.exh_border')).every(card => {
        getComputedStyle(card).backgroundImage;
        return card.getAnimations().every(animation => animation.playState === 'finished' || animation.playState === 'idle');
      })
    `));
    const rendered = await evaluate(`Array.from(document.querySelectorAll('.exh_border')).map(card => ({
      key: card.dataset.achievement, unlocked: getComputedStyle(card).backgroundImage.includes('ach-front.png'),
    }))`);
    for (const card of rendered) assert.equal(card.unlocked, unlocked.includes(card.key),
      card.key + ': settled card rendering disagrees with the achievement state');
  }
  console.log('PASS  all seven achievement cards retain their own unlock state and hidden achievement text');

  const winTargets = [
    'game/story/chapter-1/plot-after.html',
    'game/story/chapter-2/plot-after.html',
    'game/story/chapter-3/plot-after.html',
    'game/story/chapter-4/plot3.html',
    'game/story/chapter-5/plota.html',
    'game/story/chapter-6/true-ending-first.html',
  ];
  const loseTargets = [mapPage, mapPage, mapPage, mapPage,
    'game/story/chapter-5/bad-ending.html', 'game/story/chapter-6/bad-ending.html'];

  async function confirmResult(level, outcome) {
    await evaluate('document.querySelector("[data-settings-open]").focus()');
    await pressKey('Tab');
    assert.ok(await evaluate(`document.activeElement.matches('button#confirm:focus-visible')
      && getComputedStyle(document.activeElement).outlineStyle !== 'none'`), 'Tab should visibly focus the result button');

    if (outcome === 'win') {
      if (level % 2 === 0) await pressKey('Enter');
      else await pressKey('Space');
    } else if (level % 3 === 2) {
      await pointerClick('#confirm', { xFraction: 0.99 });
    } else {
      await pointerClick(level % 3 === 0 ? '.result_inform label' : '#confirm-text');
    }
  }

  for (let level = 0; level < 6; level++) {
    for (const outcome of ['win', 'lose']) {
      await reset();
      await evaluate(`(() => {
        const current = JSON.parse(localStorage.current);
        current.level = ${level};
        localStorage.current = JSON.stringify(current);
      })()`);
      await open(battlePage);
      await click('#mission_confirm_button');
      await resources('battle ' + (level + 1));
      if (outcome === 'win') await click('#skip_game_hover_initial_mask');
      else await evaluate('lose()');
      const result = 'game/battle/results/level-' + (level === 5 ? 'extra' : level + 1) + '/' + outcome + '.html';
      await page(result);
      await resources(result);
      await confirmResult(level, outcome);
      const destination = (outcome === 'win' ? winTargets : loseTargets)[level];
      await page(destination);
      await resources(destination);
      if (outcome === 'win' && level === 4) {
        await evaluate('window.initialStoryDocument = document');
        assert.ok(await evaluate('document.getElementById("good-ending").hidden'));
        await readScene({ evaluate, click: pointerClick, cdp, until });
        await until('normal ending begins', () => evaluate(`(() => {
          const ending = document.getElementById('good-ending');
          return ending && !ending.hidden && getComputedStyle(ending.querySelector('p')).opacity === '1';
        })()`));
        assert.ok(await evaluate('window.initialStoryDocument === document'));
        assert.ok(await evaluate('!document.querySelector("[data-story-skip], #story-player .image-container")'));
        assert.match(await evaluate('document.getElementById("audioPlayer").src'), /015-normal-ending\.mp3$/);
        await until('ending title revealed', () => evaluate(
          'getComputedStyle(document.querySelector("#good-ending p:last-child")).opacity === "1"'), 22000);
      }
    }
  }
  console.log('PASS  six battle maps, victory/defeat routes and result-page continuation');

  await reset();
  await evaluate(`(() => {
    const current = JSON.parse(localStorage.current);
    current.hidden_clue_god = true;
    current.hidden_clue_poison = true;
    localStorage.current = JSON.stringify(current);
  })()`);
  await open('game/battle/results/level-5/win.html');
  await click('#confirm');
  await page('game/story/chapter-5/plotb.html');
  await resources('hidden-clue branch');

  await reset();
  const finalVictory = 'game/battle/results/level-extra/win.html';
  const firstEnding = 'game/story/chapter-6/true-ending-first.html';
  const beforeEnding = await evaluate(`(() => {
    const achievements = JSON.parse(localStorage.testachievement);
    achievements.ach4 = 1;
    localStorage.testachievement = JSON.stringify(achievements);
    return GameProgress.saveAuto().achievements;
  })()`);
  assert.equal(beforeEnding.ach6, 0);
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `
    if (location.pathname.endsWith('/true-ending-first.html')) {
      const schedule = window.setTimeout;
      window.setTimeout = (callback, ms, ...args) => schedule(callback, ms / 5, ...args);
    }
  ` });
  const awardVisible = '!document.querySelector(".story-achievement-backdrop").hidden';
  const creditsVisible = 'getComputedStyle(document.querySelector(".video-container")).display !== "none"';
  async function checkEndingSave() {
    const expected = { ...beforeEnding, ach6: 1 };
    const copies = await evaluate(`[JSON.parse(localStorage.testachievement),
      JSON.parse(localStorage.getItem("game.save")).achievements]`);
    assert.deepEqual(copies, [expected, expected], 'Only the true-ending award changes in both copies');
  }
  async function checkCredits() {
    await until('true-ending credits visible', async () => {
      const [award, credits] = await evaluate(`[${awardVisible}, ${creditsVisible}]`);
      assert.equal(award, false, 'Credits must proceed without another achievement prompt');
      return credits;
    }, 22000);
    assert.equal(await evaluate('document.getElementById("audioPlayer").paused'), true);
    await checkEndingSave();
  }
  await open(finalVictory);
  await pointerClick('#confirm');
  await page(firstEnding);
  await until('first true-ending award', () => evaluate(awardVisible));
  await checkEndingSave(); // Check before navigation can trigger the generic pagehide save.
  assert.equal(await evaluate(creditsVisible), false);
  await pointerClick('.story-achievement-confirm');
  await checkCredits();

  const {frameTree} = await cdp.send('Page.getFrameTree');
  await cdp.send('Page.reload');
  await until('new true-ending document after refresh', async () =>
    (await cdp.send('Page.getFrameTree')).frameTree.frame.loaderId !== frameTree.frame.loaderId);
  await page(firstEnding);
  await checkCredits(); // Already unlocked: proceed without clicking the award.
  await open('game/pages/menu.html');
  await open(firstEnding);
  await checkCredits();
  await open(finalVictory);
  await pointerClick('#confirm');
  await page('game/story/chapter-6/true-ending.html');
  await resources('replayed true ending');
  console.log('PASS  hidden-clue branch and first/replayed true endings');
}

withBrowser(smoke).then(() => console.log('PASS  relocated game navigation')).catch(error => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
