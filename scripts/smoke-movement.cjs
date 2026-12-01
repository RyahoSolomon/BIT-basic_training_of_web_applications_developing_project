// Verify shared movement ranges and actual player/AI actions in an isolated browser.
const assert = require('node:assert/strict');
const { withBrowser } = require('./smoke-browser.cjs');

const battlePage = 'game/battle/index.html';

async function smoke({ evaluate, pointerClick, page, open, until, cdp }) {
  async function click(selector) {
    await until('clickable image ' + selector, () => evaluate(`(() => {
      const element = document.querySelector(${JSON.stringify(selector)});
      return element && (!(element instanceof HTMLImageElement) || (element.complete && element.naturalWidth > 0));
    })()`));
    await pointerClick(selector);
  }
  await open('game/pages/menu.html');

  async function startBattle(level = 1) {
    await evaluate(`(() => {
      localStorage.clear();
      localStorage.setItem('username', 'test');
      localStorage.setItem('testachievement', JSON.stringify({
        ach1: false, ach2: false, ach3: false, ach4: false,
        ach6: false, ach7: false, ach8: false,
      }));
      GameProgress.newGame('test');
      const current = JSON.parse(localStorage.current);
      current.level = ${level};
      GamePreferences.setVolume('music', 0);
      localStorage.setItem('current', JSON.stringify(current));
      localStorage.setItem('IsFirstPlay', 'false');
    })()`);
    await open(battlePage);
    await click('#mission_confirm_button');
  }

  let comparedUnits = 0;
  for (let level = 0; level < 6; level++) {
    await startBattle(level);
    const ranges = await evaluate(`(() => {
      const result = [];
      for (const unit of battleRoster.field) {
        const id = unit.uuid;
        current_act_unit = id;
        const isPlayer = battleRoster.all.get(id).commander_type === 'player';
        if (isPlayer) start_turn();
        reset_mask();
        const state = read_field_state();
        const before = read_battle_state().units.map(unit => [unit.x, unit.y, unit.speed]);
        const shared = MovementRules.findReachableCells(state, id);
        const ai = AiRules.getCandidates(state, id).reachableCells;
        selected_move(id);
        const highlighted = Array.from(document.querySelectorAll('#mask img.clickable_mask'),
          element => element.id.split('_').map(Number));
        result.push({id, side: battleRoster.all.get(id).side, isPlayer, before,
          after: read_battle_state().units.map(unit => [unit.x, unit.y, unit.speed]),
          shared: shared.map(cell => [cell.x, cell.y]),
          ai: ai.map(cell => [cell.x, cell.y]), highlighted});
      }
      return result;
    })()`);
    assert.ok(ranges.some(range => range.side === 0));
    assert.ok(ranges.some(range => range.side === 1));
    for (const range of ranges) {
      const label = `Map ${level + 1}, unit ${range.id}`;
      assert.deepEqual(range.highlighted, range.isPlayer ? range.shared : [],
        label + ': player highlights require the active player turn');
      assert.deepEqual(range.ai, range.shared, label + ': AI candidate order');
      assert.deepEqual(range.after, range.before, label + ': range queries do not move units');
      comparedUnits++;
    }
  }
  console.log('PASS  six actual battle maps share player highlights and AI ranges for ' + comparedUnits + ' living units');

  await startBattle();
  await evaluate(`(() => {
    map = Array.from({length: height}, () => Array(width).fill(4));
    for (let y = 1; y <= 6; y++) map[4][y] = 7;
    battleRoster = new BattleRoster([new Protagonist(), new YuanLan(), new Goblin(), new Ghoul()]);
    Object.assign(battleRoster.all.get(0), {x: 4, y: 1, speed: 5, attack: 3});
    Object.assign(battleRoster.all.get(1), {x: 4, y: 2});
    Object.assign(battleRoster.all.get(2), {x: 4, y: 5, health: 10, armor: 0});
    Object.assign(battleRoster.all.get(3), {x: 4, y: 3, health: 0});
    battleRoster.recordDeath(battleRoster.all.get(3));

    items = [];
    current_act_unit = 0;
    have_moved = false;
    initial_board();
    start_turn();
  })()`);
  const corridor = await evaluate(`(() => {
    const range = () => MovementRules.findReachableCells(read_field_state(), 0).map(cell => [cell.x, cell.y]);
    const normal = range();
    battleRoster.all.get(0).speed = 0;
    const zeroSpeed = range();
    battleRoster.all.get(0).speed = 1;
    const allyOnly = range();
    battleRoster.all.get(0).speed = 2;
    const throughAlly = range();
    battleRoster.all.get(0).speed = 5;
    battleRoster.recordDeath(battleRoster.all.get(2));
    const throughDeadEnemy = range();
    battleRoster.all.get(2).is_alive = true;
    battleRoster.field.add(battleRoster.all.get(2));
    selected_move(0);
    const rejected = [];
    for (const [x, y] of [[3, 1], [4, 2], [4, 5], [4, 6]]) {
      click_block(x, y);
      rejected.push([battleRoster.all.get(0).x, battleRoster.all.get(0).y, have_moved]);
    }
    // A highlighted destination may become occupied before its event is processed.
    battleRoster.all.get(2).y = 4;
    click_block(4, 4);
    const stale = [battleRoster.all.get(0).x, battleRoster.all.get(0).y, have_moved];
    battleRoster.all.get(2).y = 5;
    selected_move(0);
    return {normal, zeroSpeed, allyOnly, throughAlly, throughDeadEnemy, rejected, stale};
  })()`);
  assert.deepEqual(corridor.normal, [[4, 3], [4, 4]]);
  assert.deepEqual(corridor.zeroSpeed, []);
  assert.deepEqual(corridor.allyOnly, []);
  assert.deepEqual(corridor.throughAlly, [[4, 3]]);
  assert.deepEqual(corridor.throughDeadEnemy, [[4, 3], [4, 4], [4, 5], [4, 6]]);
  assert.deepEqual(corridor.rejected, Array.from({length: 4}, () => [4, 1, false]));
  assert.deepEqual(corridor.stale, [4, 1, false]);

  async function hoverCell(x, y) {
    await until('loaded board mask', () => evaluate(`(() => {
      const action = document.getElementById("${x}_${y}");
      return !action || (action.complete && action.naturalWidth > 0);
    })()`));
    const point = await evaluate(`(() => {
      const cell = document.getElementById("hover_initial_mask_${x}_${y}");
      cell.scrollIntoView({block: "center"});
      const rect = cell.getBoundingClientRect();
      return {x: rect.left + rect.width / 2, y: rect.top + rect.height / 2};
    })()`);
    await cdp.send('Input.dispatchMouseEvent', {type: 'mouseMoved', ...point});
  }
  const preview = () => evaluate(`Array.from(document.querySelectorAll('#move_attack_preview img'),
    img => [(parseInt(img.style.top) + 720) / 64, parseInt(img.style.left) / 64, img.src.split('/').pop()])`);
  const meleeRange = await evaluate('[battleRoster.all.get(0).min_range, battleRoster.all.get(0).max_range]');
  await evaluate('Object.assign(battleRoster.all.get(0), {min_range: 2, max_range: 4})');
  await hoverCell(4, 3);
  await until('hovered move destination shows attack preview', async () => (await preview()).length > 0);
  const ranged = await preview();
  const expectedRanged = [];
  const [rows, cols] = await evaluate('[height, width]');
  for (let x = 0; x < rows; x++) {
    for (let y = 0; y < cols; y++) {
      const distance = Math.abs(x - 4) + Math.abs(y - 3);
      if (distance >= 2 && distance <= 4) {
        expectedRanged.push([x, y, x === 4 && y === 5 ? 'can-attack.png' : 'touchable.png']);
      }
    }
  }
  assert.deepEqual(ranged, expectedRanged, 'Hover respects minimum range, map edges and the vacated origin');
  assert.deepEqual(await evaluate('[battleRoster.all.get(0).x, battleRoster.all.get(0).y, have_moved]'), [4, 1, false]);
  await hoverCell(4, 5);
  assert.deepEqual(await preview(), [], 'Hovering an occupied destination clears the range');
  const enemyRange = () => evaluate(`Array.from(document.querySelectorAll('#enemy_range_preview img'),
    img => [(parseInt(img.style.top) + 720) / 64, parseInt(img.style.left) / 64, img.src.split('/').pop()])`);
  // Corridor ends at column 6; the living ally at column 2 blocks the enemy.
  const expectedEnemyRange = [];
  for (let x = 0; x < rows; x++) {
    for (let y = 0; y < cols; y++) {
      const move = x === 4 && [3, 4, 6].includes(y);
      const attack = [3, 4, 5, 6].some(originY => Math.abs(x - 4) + Math.abs(y - originY) === 2);
      if (move || attack) expectedEnemyRange.push([x, y, move ? 'can-move-on.png' : 'can-attack.png']);
    }
  }
  assert.deepEqual(await enemyRange(), expectedEnemyRange, 'Each threatened cell shows one mask, with movement taking priority');
  assert.equal(await evaluate('getComputedStyle(document.getElementById("mask")).opacity'), '0');
  assert.deepEqual(await evaluate('[current_act_unit, selected_operation, have_moved, battleRoster.all.get(2).x, battleRoster.all.get(2).y]'),
    [0, 'move', false, 4, 5]);
  await hoverCell(4, 3);
  assert.deepEqual(await enemyRange(), [], 'Leaving the portrait clears the enemy range');
  assert.equal(await evaluate('getComputedStyle(document.getElementById("mask")).opacity'), '1');
  assert.deepEqual(await preview(), ranged, 'The player movement preview resumes immediately');
  await hoverCell(4, 5);
  await evaluate('battleRoster.recordDeath(battleRoster.all.get(2)); units_display_update()');
  assert.deepEqual(await enemyRange(), [], 'A defeated enemy clears its preview under a stationary pointer');
  await evaluate('battleRoster.all.get(2).is_alive = true; battleRoster.field.add(battleRoster.all.get(2)); units_display_update()');
  await evaluate(`[battleRoster.all.get(0).min_range, battleRoster.all.get(0).max_range] = ${JSON.stringify(meleeRange)}`);
  await hoverCell(4, 3);
  await hoverCell(4, 4);
  const melee = await preview();
  assert.ok(melee.length > 0);
  await click('#mask img[id="4_4"]');
  assert.deepEqual(await preview(), [], 'Moving clears the preview');
  assert.deepEqual(await evaluate('({x: battleRoster.all.get(0).x, y: battleRoster.all.get(0).y, moved: have_moved, current: current_act_unit})'),
    {x: 4, y: 4, moved: true, current: 0});
  assert.equal(await evaluate('document.getElementById("operation_hover_initial_mask_0").getAttribute("onclick")'), null);
  await click('#operation_hover_initial_mask_0');
  assert.equal(await evaluate('selected_operation'), '');
  await evaluate('selected_move(0); click_block(4, 3);');
  assert.deepEqual(await evaluate('[battleRoster.all.get(0).x, battleRoster.all.get(0).y]'), [4, 4]);
  await click('#operation_hover_initial_mask_1');
  assert.deepEqual(await evaluate(`Array.from(document.querySelectorAll('#mask .mask_img'),
    img => [...img.id.split('_').map(Number), img.src.split('/').pop()])`), melee,
    'Actual attack targets match the last hovered destination');
  await hoverCell(4, 5);
  assert.ok((await enemyRange()).length > 0, 'Enemy inspection also works through a clickable attack mask');
  await click('#mask img[id="4_5"]');
  assert.equal(await evaluate('battleRoster.all.get(2).health'), 7, 'The player can still attack after moving');
  await until('next living player after attack', () => evaluate('current_act_unit === 1'));
  await page(battlePage);
  console.log('PASS  ally traversal, enemy/dead occupancy, speed limits and real move-then-attack actions');

  await startBattle();
  const detour = await evaluate(`(() => {
    map = Array.from({length: height}, () => Array(width).fill(4));
    for (const [x, y] of [[4, 1], [3, 1], [2, 1], [2, 2], [2, 3], [3, 3], [4, 3]]) map[x][y] = 7;
    battleRoster = new BattleRoster([new Protagonist()]);
    Object.assign(battleRoster.all.get(0), {x: 4, y: 1, speed: 3});

    current_act_unit = 0;
    have_moved = false;
    initial_board();
    start_turn();
    selected_move(0);
    const shortRange = MovementRules.findReachableCells(read_field_state(), 0).map(cell => [cell.x, cell.y]);
    click_block(4, 3);
    const position = [battleRoster.all.get(0).x, battleRoster.all.get(0).y, have_moved];
    battleRoster.all.get(0).speed = 6;
    const longRange = MovementRules.findReachableCells(read_field_state(), 0).map(cell => [cell.x, cell.y]);
    return {shortRange, position, longRange};
  })()`);
  assert.deepEqual(detour.shortRange, [[3, 1], [2, 1], [2, 2]]);
  assert.deepEqual(detour.position, [4, 1, false], 'Manhattan proximity cannot bypass a longer blocked route');
  assert.deepEqual(detour.longRange, [[3, 1], [2, 1], [2, 2], [2, 3], [3, 3], [4, 3]]);
  console.log('PASS  path length, rather than straight-line distance, bounds move execution');

  for (const kind of ['attack', 'move', 'wait']) {
    await startBattle();
    const outcome = await evaluate(`(() => {
      map = Array.from({length: height}, () => Array(width).fill(4));
      for (let y = 1; y <= 9; y++) map[4][y] = 7;
      battleRoster = new BattleRoster([new Goblin(), new Protagonist(), new YuanLan()]);
      Object.assign(battleRoster.all.get(0), {x: 4, y: 1, speed: 2, attack: 3, min_range: 1, max_range: 1,
        AI_type: ${JSON.stringify(kind === 'wait' ? 'wait' : 'normal')}});
      Object.assign(battleRoster.all.get(1), {x: 4, y: ${kind === 'move' ? 8 : 4}, health: 10, armor: 0});
      Object.assign(battleRoster.all.get(2), {x: 4, y: 9});

      items = [];
      current_act_unit = 0;
      have_moved = false;
      initial_board();
      reset_mask();
      render_operation_buttons([]);
      const random = Math.random;
      try {
        Math.random = () => 0;
        start_turn();
      } finally {
        Math.random = random;
      }
      return {position: [battleRoster.all.get(0).x, battleRoster.all.get(0).y], targetHealth: battleRoster.all.get(1).health,
        current: current_act_unit,
        confirm: typeof document.getElementById('operation_hover_initial_mask_0').onclick};
    })()`);
    assert.deepEqual(outcome.position, kind === 'wait' ? [4, 1] : [4, 3], kind + ': AI final position');
    assert.equal(outcome.targetHealth, kind === 'attack' ? 7 : 10, kind + ': damage only when attacking');
    assert.equal(outcome.current, 0, kind + ': AI waits for confirmation');
    assert.equal(outcome.confirm, 'function');
    await click('#operation_hover_initial_mask_0');
    await until(kind + ': confirmation advances once', () => evaluate('current_act_unit === 1'));
    assert.equal(await evaluate('battleRoster.all.get(1).health'), outcome.targetHealth, kind + ': confirmation does not repeat damage');
  }
  console.log('PASS  actual AI movement, attack and wait actions retain the confirmation flow');
}

withBrowser(smoke, {userGesture: false}).catch(error => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
