const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { withBrowser } = require('./smoke-browser.cjs');
const { startGame } = require('./smoke-player-helpers.cjs');
const { openingToMap, readScene } = require('./smoke-story-helpers.cjs');

async function smoke(browser) {
  const { evaluate, click, pointerClick, pressKey, page, cdp, until } = browser;
  await cdp.send('Page.navigate', { url: pathToFileURL(path.resolve(__dirname, '../index.html')).href });
  await page('game/pages/menu.html');
  await startGame(browser);
  assert.equal(await evaluate('localStorage.username'), 'test');
  await openingToMap(browser);
  const save = await evaluate('JSON.parse(localStorage.getItem("game.save"))');
  assert.equal(save.version, 1);
  assert.ok(Number.isFinite(Date.parse(save.savedAt)));
  assert.equal(save.progress.chapterName, '序章');
  assert.deepEqual(save.progress.levels, Array(6).fill(0));
  assert.equal(save.progress.isFirstPlay, true);
  const current = save.progress.current;
  assert.equal(current.level, 0);
  assert.equal(current.user_level.level, 1);
  assert.deepEqual(current.perfect_level_complete, Array(6).fill(false));
  await click('#Level1');
  await page('game/story/chapter-1/plot.html');
  await readScene(browser);
  await until('battle choice', () => evaluate('!!document.querySelector("#button1")'));
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `
    window.openedTutorials = [];
    window.open = url => { window.openedTutorials.push(new URL(url, location.href).href); return null; };
  ` });
  await click('#button1');
  await page('game/battle/index.html');
  assert.equal(await evaluate('level'), 0);
  assert.equal(await evaluate('GameProgress.capture().progress.isFirstPlay'), false);
  assert.deepEqual(await evaluate('openedTutorials'), [], 'First battle must not open the tutorial automatically');
  await pressKey('Enter');
  assert.ok(await evaluate('!document.querySelector("#task_book").open && document.querySelector("#unit_0")'));

  // Follow the Tab order through the first player's action bar and toolbar.
  await evaluate('document.getElementById("operation_hover_initial_mask").focus()');
  const buttons = await evaluate('Array.from(document.querySelectorAll(".battle-control:enabled"), button => button.id)');
  assert.ok(buttons.includes('operation_hover_initial_mask_0') && buttons.includes('check_mission_info_mask'));
  for (const id of buttons) {
    await pressKey('Tab');
    assert.equal(await evaluate('document.querySelector("button:focus-visible")?.id'), id);
    assert.notEqual(await evaluate('getComputedStyle(document.activeElement).outlineStyle'), 'none');
    if (id === 'operation_hover_initial_mask_0') {
      await pressKey('Space');
      assert.equal(await evaluate('selected_operation'), 'move');
    }
  }
  await pressKey('Tab');
  assert.ok(await evaluate('document.activeElement.matches("[data-settings-open]:focus-visible")'));
  await pointerClick('#guide_hover_initial_mask', { xFraction: 0.98 });
  assert.deepEqual(await evaluate('openedTutorials'), [pathToFileURL(path.resolve(__dirname, '../docs/game-guide.pdf')).href]);
  await pointerClick('#skip_game_hover_initial_mask');
  await page('game/battle/results/level-1/win.html');
  assert.match(await evaluate('document.querySelector(".result_inform").textContent'), /胜利/);
}

withBrowser(smoke).then(() => console.log('PASS  first battle victory via skip')).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
