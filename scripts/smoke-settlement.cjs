// Exercise both settlement entrances, queued achievement confirmations and real navigation.
const assert = require('node:assert/strict');
const { withBrowser } = require('./smoke-browser.cjs');

const battlePage = 'game/battle/index.html';
const achievementKey = 'testachievement';

async function smoke({ evaluate, pointerClick, page, open, until, withTab }) {
  async function click(selector) {
    await until('clickable image ' + selector, () => evaluate(`(() => {
      const element = document.querySelector(${JSON.stringify(selector)});
      return element && (!(element instanceof HTMLImageElement) || (element.complete && element.naturalWidth > 0));
    })()`));
    await pointerClick(selector);
  }

  async function startBattle(level = 0) {
    await open('game/pages/menu.html');
    await evaluate(`(() => {
      localStorage.clear();
      localStorage.setItem('username', 'test');
      localStorage.setItem(${JSON.stringify(achievementKey)}, JSON.stringify({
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

  async function arrange(extra = '') {
    await evaluate(`(() => {
      map = Array.from({length: height}, () => Array(width).fill(7));
      battleRoster = new BattleRoster([new Protagonist(), new Goblin()]);
      Object.assign(battleRoster.all.get(0), {x: 4, y: 1, health: 10, armor: 0, max_armor: 0});
      Object.assign(battleRoster.all.get(1), {x: 4, y: 3, health: 10, armor: 0, max_armor: 0});

      items = [];
      current_act_unit = 0;
      round = 3;
      current_info.perfect_level_complete = [false, false, false, false, false, false];
      ${extra}
      initial_board();
      units_display_update();
      load_items();
      window.settlementCalls = {win: 0, lose: 0, starts: 0, ids: [], writes: []};
      show_battle_result = outcome => { settlementCalls[outcome]++; };
      start_turn = () => { settlementCalls.starts++; };
      const popup = achievement_popup;
      achievement_popup = (id, callback) => {
        settlementCalls.ids.push(id);
        return popup(id, callback);
      };
      const setItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function(key, value) {
        settlementCalls.writes.push({key: String(key), value: String(value)});
        return setItem.call(this, key, value);
      };
    })()`);
  }

  async function snapshot() {
    return evaluate(`({
      round, current: current_act_unit,
      title: document.querySelector('.achievement_title')?.textContent || '',
      content: document.querySelector('.achievement_content')?.textContent || '',
      calls: settlementCalls,
      achievements: JSON.parse(localStorage.getItem(username + 'achievement')),
      perfect: current_info.perfect_level_complete,
      interactiveMasks: {
        board: document.getElementById('mask').children.length,
        operations: document.getElementById('operation_hover_initial_mask').children.length,
      },
    })`);
  }

  async function confirmOnce() {
    await evaluate('window.previousAchievementButton = document.getElementById("achievement_confirm_button_mask")');
    await click('#achievement_confirm_button_mask');
    const after = await snapshot();
    await evaluate('previousAchievementButton.click(); end_turn(); end_round();');
    assert.deepEqual(await snapshot(), after, 'Old confirmation and repeated entrances must have no further effect');
    return after;
  }

  const expectedPopups = [
    ['杀人如麻 以杀证道', '在第一关中,选择击杀全部敌方单位而非到达指定点.'],
    ['一个都不许少', '所有关卡都至少在没有己方角色阵亡的情况下通关.'],
    ['向死则生', '在只剩一名角色的情况下,通过一道关卡.'],
  ];
  const entranceResults = [];
  for (const entrance of ['end_turn', 'end_round']) {
    await startBattle();
    await arrange(`
      battleRoster.recordDeath(battleRoster.all.get(1));
      battleRoster.all.get(1).health = 0;
      current_info.perfect_level_complete = [false, true, true, true, true, true];
    `);
    assert.ok((await snapshot()).interactiveMasks.operations > 0, 'Fixture starts with actionable unit controls');
    await evaluate(entrance + '()');
    const first = await snapshot();
    assert.equal(first.calls.writes.filter(write => write.key === 'game.save').length, 1,
      'Victory must be checkpointed before the first award is dismissed');
    assert.deepEqual(first.interactiveMasks, {board: 0, operations: 0}, 'Settlement clears actionable battle controls');
    await evaluate('end_turn(); end_round();');
    assert.deepEqual(await snapshot(), first, entrance + ': repeated requests cannot enqueue again');
    const visible = [];
    for (const [title, content] of expectedPopups) {
      const pending = await snapshot();
      assert.equal(pending.title, title, entrance + ': consistent achievement title');
      assert.equal(pending.content, content, entrance + ': consistent achievement description');
      assert.deepEqual([pending.round, pending.current, pending.calls.win, pending.calls.lose, pending.calls.starts],
        [3, 0, 0, 0, 0], entrance + ': battle waits for every confirmation');
      visible.push([pending.title, pending.content]);
      await confirmOnce();
    }
    const finished = await snapshot();
    assert.deepEqual(finished.calls.ids, [7, 0, 3]);
    assert.deepEqual([finished.round, finished.current, finished.calls.win, finished.calls.lose, finished.calls.starts],
      [3, 0, 1, 0, 0], entrance + ': finish once without starting another turn');
    assert.equal(finished.title, '');
    assert.ok(finished.achievements.ach8 && finished.achievements.ach1 && finished.achievements.ach4);
    assert.deepEqual(finished.perfect, [true, true, true, true, true, true]);
    assert.equal(finished.calls.writes.filter(write => write.key === 'current').length, 1);
    const unlockCounts = {ach8: 0, ach1: 0, ach4: 0};
    let previous = {ach8: false, ach1: false, ach4: false};
    for (const write of finished.calls.writes.filter(write => write.key === achievementKey)) {
      const saved = JSON.parse(write.value);
      for (const key of Object.keys(unlockCounts)) if (!previous[key] && saved[key]) unlockCounts[key]++;
      previous = saved;
    }
    assert.deepEqual(unlockCounts, {ach8: 1, ach1: 1, ach4: 1});
    entranceResults.push({visible, ids: finished.calls.ids, perfect: finished.perfect, achievements: finished.achievements});
  }
  assert.deepEqual(entranceResults[0], entranceResults[1]);
  console.log('PASS  both entrances show identical ordered achievements and finish exactly once after real confirmations');

  for (const entrance of ['end_turn', 'end_round']) {
    for (const result of ['win', 'lose']) {
      await startBattle();
      await arrange(result === 'win' ? `
        battleRoster.recordDeath(battleRoster.all.get(1));
        achievements.ach8 = achievements.ach4 = true;
        localStorage.setItem(username + 'achievement', JSON.stringify(achievements));
      ` : 'battleRoster.recordDeath(battleRoster.all.get(0));');
      await evaluate(entrance + '(); end_turn(); end_round();');
      const state = await snapshot();
      assert.deepEqual([state.round, state.current, state.calls.win, state.calls.lose, state.calls.starts],
        [3, 0, result === 'win' ? 1 : 0, result === 'lose' ? 1 : 0, 0]);
      assert.deepEqual(state.calls.ids, []);
      assert.equal(state.calls.writes.filter(write => write.key === achievementKey).length, 0);
      assert.equal(state.calls.writes.filter(write => write.key === 'current').length, 1);
      assert.equal(state.perfect[0], result === 'win');
    }
  }
  console.log('PASS  defeat and previously unlocked victory stop both entrances without repeat saves or extra actions');

  for (const cause of ['bleeding', 'trap']) {
    await startBattle(1);
    await arrange(`
      current_act_unit = 1;
      battle_turn_flow.completed.add(battleRoster.all.get(0));
      achievements.ach4 = true;
      if (${JSON.stringify(cause)} === 'bleeding') {
        battleRoster.all.get(1).health = 1;
        battleRoster.all.get(1).blooding = true;
      } else {
        battleRoster.all.get(0).health = 1;
        const trap = new Trap(2, 1);
        trap.x = battleRoster.all.get(0).x;
        trap.y = battleRoster.all.get(0).y;
        items.push(trap);
      }
    `);
    await evaluate('end_turn()');
    await until(cause + ': round-end settlement', () => evaluate('settlementCalls.win + settlementCalls.lose === 1'));
    const state = await snapshot();
    assert.equal(state.round, 4, cause + ': effects run in the new round once');
    assert.equal(state.calls.starts, 0, cause + ': terminal round effects cannot start another unit');
    assert.equal(state.calls.win, cause === 'bleeding' ? 1 : 0);
    assert.equal(state.calls.lose, cause === 'trap' ? 1 : 0);
    const stable = await snapshot();
    await evaluate('end_turn(); end_round();');
    assert.deepEqual(await snapshot(), stable);
  }
  console.log('PASS  fatal round bleeding and traps settle before the next unit can act');

  for (const victoryAlreadyUnlocked of [false, true]) {
    await startBattle();
    await arrange(`
      battleRoster = new BattleRoster([new Protagonist(), new YuanLan(), new YeDai(), new Goblin()]);
      read_battle_state().units.forEach((unit, id) => Object.assign(unit, {x: 4, y: id + 1, armor: 0, max_armor: 0}));

      read_battle_state().units.slice(0, 3).forEach(unit => { unit.level = 6; unit.exp = 0; });
      battleRoster.all.get(0).level = 5;
      battleRoster.all.get(0).exp = 216;
      battleRoster.all.get(3).health = 1;
      battleRoster.all.get(3).exp = 10;
      achievements.ach8 = ${victoryAlreadyUnlocked};
      localStorage.setItem(username + 'achievement', JSON.stringify(achievements));
    `);
    await evaluate(`battle_turn_flow.actor = battleRoster.all.get(0);
      selected_operation = 'attack';
      click_block(battleRoster.all.get(3).x, battleRoster.all.get(3).y);`);
    assert.equal((await snapshot()).title, '唯我独尊', 'The killing blow achievement remains visible');
    assert.equal((await snapshot()).calls.win, 0);
    await confirmOnce();
    if (!victoryAlreadyUnlocked) {
      assert.equal((await snapshot()).title, '杀人如麻 以杀证道', 'Victory follows the pending damage achievement');
      await confirmOnce();
    }
    const combined = await snapshot();
    assert.deepEqual(combined.calls.ids, victoryAlreadyUnlocked ? [6] : [6, 7]);
    assert.equal(combined.calls.win, 1);
    assert.ok(combined.achievements.ach7 && combined.achievements.ach8);
  }
  console.log('PASS  a killing blow achievement is confirmed before victory, with or without a new victory achievement');

  // Use the real win handler for the final check, including its page transition and saved progress.
  await startBattle();
  await evaluate(`(() => {
    for (const unit of battleRoster.all.values()) if (unit.side === 1) battleRoster.recordDeath(unit);
    battleRoster.all.get(0).exp = 17;
    achievements.ach4 = true;
    localStorage.setItem(username + 'achievement', JSON.stringify(achievements));
    end_round();
  })()`);
  assert.equal(await evaluate('document.querySelector(".achievement_title").textContent'), '杀人如麻 以杀证道');
  await click('#achievement_confirm_button_mask');
  await page('game/battle/results/level-1/win.html');
  const saved = await evaluate(`({current: JSON.parse(localStorage.current), achievements: JSON.parse(localStorage.getItem(${JSON.stringify(achievementKey)}))})`);
  assert.equal(saved.current.level, 0);
  assert.equal(saved.current.perfect_level_complete[0], true);
  assert.equal(saved.achievements.ach8, 1);
  await click('[data-settings-open]');
  await click('[data-menu-leave]');
  await page('game/pages/menu.html');
  await click('#continue-game');
  await page('game/map/index.html');
  const resumed = await evaluate('GameProgress.readAuto()');
  assert.equal(resumed.progress.levels[0], 1);
  assert.equal(resumed.progress.current.user_level.exp, 17);
  assert.equal(resumed.progress.current.perfect_level_complete[0], true);
  assert.equal(resumed.achievements.ach8, 1);
  assert.ok(await evaluate('document.getElementById("level-2").offsetWidth > 0'));
  console.log('PASS  saving and leaving the victory screen retains experience, unlocks and achievements on Continue');

  async function failNextSave() {
    await evaluate(`(() => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function(key, value) {
        if (key === 'game.save') {
          Storage.prototype.setItem = original;
          throw new Error('Simulated storage failure');
        }
        return original.call(this, key, value);
      };
    })()`);
  }

  await startBattle(1);
  const beforeDefeat = await evaluate(`(() => {
    const current = JSON.parse(localStorage.current);
    current.yedai_level = {level: 4, exp: 13};
    localStorage.current = JSON.stringify(current);
    return GameProgress.saveAuto();
  })()`);
  await failNextSave();
  await evaluate(`(() => {
    battleRoster = new BattleRoster([new Protagonist(), new YuanLan(), new Goblin()]);
    for (const unit of battleRoster.all.values()) {
      Object.assign(unit, {x: 4, y: unit.uuid + 1});
      if (unit.commander_type === 'player') {
        Object.assign(unit, {level: 3, exp: 20 + unit.uuid, health: 0});
        battleRoster.recordDeath(unit);
      }
    }
    end_round();
  })()`);
  assert.equal(await evaluate('document.querySelector("#battle-save-error:modal button")?.textContent'), '重试保存');
  assert.deepEqual(await evaluate('GameProgress.readAuto()'), beforeDefeat, 'A failed defeat checkpoint leaves the autosave intact');
  assert.deepEqual(await evaluate('JSON.parse(localStorage.current)'), beforeDefeat.progress.current);
  await click('#battle-save-error button');
  await page('game/battle/results/level-2/lose.html');
  const defeated = await evaluate('GameProgress.readAuto()');
  assert.deepEqual(defeated.progress.current, {
    ...beforeDefeat.progress.current, user_level: {level: 3, exp: 20}, yuanlan_level: {level: 3, exp: 21},
  }, 'Defeat saves deceased players and preserves the absent player');
  assert.deepEqual(defeated.progress.levels, beforeDefeat.progress.levels);
  assert.deepEqual(defeated.achievements, beforeDefeat.achievements);
  await click('#confirm');
  await page('game/map/index.html');
  assert.deepEqual(await evaluate('GameProgress.capture().progress'), defeated.progress);
  console.log('PASS  a failed defeat save retries before navigation and retains experience without unlocking levels');

  for (const previous of [0, 114, 1]) {
    await startBattle(4);
    if (previous === 0) await failNextSave();
    await evaluate(`(() => {
      current_info.hidden_clue_god = current_info.hidden_clue_poison = true;
      localStorage.level6 = ${previous};
      spirit_count = 8;
      end_turn();
    })()`);
    if (previous === 0) {
      assert.ok(await evaluate('document.querySelector("#battle-save-error:modal") !== null'));
      assert.deepEqual(await evaluate('[localStorage.level5, localStorage.level6]'), ['0', '0']);
      await click('#battle-save-error button');
    }
    await page('game/battle/results/level-5/win.html');
    const expected = [1, previous === 0 ? 114 : previous];
    assert.deepEqual(await evaluate('GameProgress.readAuto().progress.levels.slice(4)'), expected);
    await click('#confirm');
    await page('game/story/chapter-5/plotb.html');
    assert.deepEqual(await evaluate('GameProgress.capture().progress.levels.slice(4)'), expected);
  }
  console.log('PASS  fifth-chapter victory retries atomically, unlocks the hidden chapter and preserves completion on replay');

  for (const replacement of ['new game', 'import']) {
    await startBattle(4);
    await evaluate(`(() => {
      const hero = read_battle_state().units.find(unit => unit.name === 'user');
      hero.level = 5;
      hero.exp = 23;
      current_info.hidden_clue_god = current_info.hidden_clue_poison = true;
      spirit_count = 8;
    })()`);
    await withTab('game/pages/menu.html', async other => {
      if (replacement === 'new game') {
        await other.evaluate(`document.querySelector('#start-game').click();
          const input = document.querySelector('#player-name');
          input.value = 'test';
          input.dispatchEvent(new Event('input'));
          document.querySelector('[data-name-confirm]').click();`);
        await other.page('game/story/chapter-0/background.html');
      } else {
        const fixture = require('./fixtures/progress.json');
        await other.evaluate(`document.querySelector('[data-settings-open]').click();
          const files = new DataTransfer();
          files.items.add(new File([${JSON.stringify(JSON.stringify(fixture))}], 'progress.json', {type: 'application/json'}));
          const input = document.querySelector('[data-save-file]');
          input.files = files.files;
          input.dispatchEvent(new Event('change'));`);
        await other.page('game/map/index.html');
      }
      const expected = await other.evaluate('GameProgress.readAuto()');
      const raw = await other.evaluate('({...localStorage})');
      await evaluate('end_turn()');
      assert.equal(await evaluate('document.querySelector("#battle-save-error:modal button")?.textContent'), '返回主菜单');
      assert.deepEqual(await other.evaluate('({...localStorage})'), raw, replacement + ': stale settlement wrote to storage');
      await click('#battle-save-error button');
      await page('game/pages/menu.html');
      assert.deepEqual(await other.evaluate('({...localStorage})'), raw, replacement + ': stale pagehide wrote to storage');
      await click('#continue-game');
      await page('game/map/index.html');
      const resumed = await evaluate('GameProgress.capture()');
      assert.deepEqual({...resumed, savedAt: expected.savedAt}, expected, replacement + ': Continue must restore the replacement');
    });
    console.log('PASS  second-tab ' + replacement + ' survives stale fifth-chapter settlement, leaving and Continue');
  }
}

withBrowser(smoke, {userGesture: false}).catch(error => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
