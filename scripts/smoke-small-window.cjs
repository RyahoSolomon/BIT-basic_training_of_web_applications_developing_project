const assert = require('node:assert/strict');
const { withBrowser } = require('./smoke-browser.cjs');

async function smoke({ open, page, evaluate, pressKey, pointerClick, cdp, until }) {
  const resize = (width, height) => cdp.send('Emulation.setDeviceMetricsOverride',
    { width, height, deviceScaleFactor: 1, mobile: false });
  const hasHorizontalOverflow = () => evaluate('document.scrollingElement.scrollWidth > innerWidth');

  await open('game/pages/menu.html');
  await evaluate("GameProgress.newGame('test'); localStorage.level1 = '1'; localStorage.IsFirstPlay = 'false'");
  await open('game/map/index.html');
  assert.equal(await evaluate('JSON.parse(localStorage.current).level'), 0);
  await evaluate("document.getElementById('level-1').focus()");
  await pressKey('Tab');
  assert.equal(await evaluate('document.activeElement.id'), 'level-2');
  await pressKey('Enter');
  await page('game/story/chapter-2/plot.html');
  await until('chapter skip button', () => evaluate('!!document.querySelector("[data-story-skip]")'));
  await pointerClick('[data-story-skip]');
  await page('game/battle/index.html');
  assert.equal(await evaluate('level'), 1, 'Keyboard selection must prepare the second battle');

  await resize(1024, 600);
  await pointerClick('#mission_confirm_button');
  await until('battle fits after resize', async () => !(await hasHorizontalOverflow()));
  await pointerClick('#operation_hover_initial_mask button[data-skill="move"]');
  await until('loaded movement tile', () => evaluate(`(() => {
    const mask = document.querySelector('#mask img.clickable_mask');
    return mask?.complete && mask.naturalWidth > 0;
  })()`));
  const destination = await evaluate(`(() => {
    const mask = document.querySelector('#mask img.clickable_mask');
    const cell = document.getElementById('block_' + mask.id).getBoundingClientRect();
    const overlay = mask.getBoundingClientRect();
    return {id: mask.id, aligned: ['left','right','top','bottom'].every(key => Math.abs(cell[key] - overlay[key]) < 1)};
  })()`);
  assert.ok(destination.aligned, 'Movement target must cover its terrain cell');
  await pointerClick('#mask img[id="' + destination.id + '"]');
  assert.deepEqual(await evaluate('[battleRoster.all.get(current_act_unit).x, battleRoster.all.get(current_act_unit).y]'),
    destination.id.split('_').map(Number));

  for (const [width, height] of [[1366, 650], [1280, 720], [1024, 650], [600, 500]]) {
    await resize(width, height);
    await until('board resized', () => evaluate(`Math.abs(document.getElementById('board').getBoundingClientRect().width
      - Math.min(1280, ${width}, ${height} * 1280 / 720)) < 1`));
    await pointerClick('#hover_initial_mask_0_18');
    await pointerClick('#hover_initial_mask_0_19');
    // At 1280px the old gear missed the cell center but covered its left half.
    await pointerClick('#hover_initial_mask_0_19', {xFraction: 0.1});
    const gear = '#battle-toolbar [data-settings-open]';
    assert.ok(await evaluate(`(() => {
      const button = document.querySelector('${gear}')?.getBoundingClientRect();
      const bar = document.getElementById('UI').getBoundingClientRect();
      return button && button.top >= bar.top && button.bottom <= bar.bottom && button.left >= bar.left && button.right <= bar.right;
    })()`), `Settings must fit inside the battle toolbar at ${width}×${height}`);
    await pointerClick(gear);
    assert.equal(await evaluate('document.getElementById("game-settings").matches(":modal")'), true);
    await pointerClick('[data-settings-close]');
    assert.equal(await evaluate('document.getElementById("game-settings").open'), false);
  }

  // Fractional tile sizes used to leave single-pixel gaps even when click targets aligned.
  await resize(902, 762);
  await until('fractionally scaled board', () => evaluate("Math.abs(document.getElementById('board').getBoundingClientRect().width - 902) < 1"));
  await evaluate("document.getElementById('board').style.backgroundColor = '#ff00ff'");
  const { data } = await cdp.send('Page.captureScreenshot', {format: 'png', clip: {x: 2, y: 2, width: 898, height: 400, scale: 1}});
  const screenshot = await cdp.send('Runtime.evaluate', {awaitPromise: true, returnByValue: true, expression: `(async () => {
    const image = new Image();
    image.src = 'data:image/png;base64,${data}';
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    const pixels = ctx.getImageData(0, 0, image.width, image.height).data;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i] === 255 && pixels[i + 1] === 0 && pixels[i + 2] === 255) return false;
    }
    return true;
  })()`});
  assert.equal(screenshot.result.value, true, 'The terrain must cover the board background at every tile boundary');

  await resize(800, 600);
  await open('game/pages/achievements.html');
  assert.equal(await hasHorizontalOverflow(), false);
  await cdp.send('Input.dispatchMouseEvent', {type: 'mouseWheel', x: 350, y: 350, deltaX: 0, deltaY: 1200});
  await until('entire last achievement visible', () => evaluate(`(() => {
    const box = document.querySelector('[data-achievement="ach8"]').getBoundingClientRect();
    return box.height > 0 && box.top >= 0 && box.bottom <= innerHeight;
  })()`));
  await pointerClick('.achievement-return');
  await page('game/pages/menu.html');

  await resize(600, 600);
  await open('game/story/chapter-2/plot-after.html');
  await until('skip to decision', () => evaluate('!!document.querySelector("[data-story-skip]")'));
  await pointerClick('[data-story-skip]');
  await until('chapter choices', () => evaluate('!!document.querySelector("[data-story-choice=spare]")'));
  assert.ok(await evaluate(`Array.from(document.querySelectorAll('[data-story-choice]')).every(button => {
    const box = button.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(button.querySelector('.button-text'));
    const label = range.getBoundingClientRect();
    return box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight &&
      label.left >= box.left && label.right <= box.right && label.top >= box.top && label.bottom <= box.bottom;
  })`), 'Options and their full labels must fit inside the viewport');
  await pointerClick('[data-story-choice="spare"]');
  await until('selected branch', () => evaluate('!!document.querySelector("[data-story-achievement-close]")'));
  console.log('PASS  keyboard selection loads the correct battle and small windows preserve map, achievements and choices');
}

withBrowser(smoke).catch(error => { console.error(error.stack || error.message); process.exitCode = 1; });
