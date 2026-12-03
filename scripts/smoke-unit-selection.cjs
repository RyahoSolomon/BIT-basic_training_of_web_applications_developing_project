// Exercise avatar selection, independent move allowances and round completion with real pointer input.
const assert = require('node:assert/strict');
const { withBrowser } = require('./smoke-browser.cjs');

const battlePage = 'game/battle/index.html';

async function smoke({ evaluate, pointerClick, pressKey, open, until, cdp }) {
  async function click(selector) {
    await until('loaded control ' + selector, () => evaluate(`(() => {
      const element = document.querySelector(${JSON.stringify(selector)});
      return element && (!(element instanceof HTMLImageElement) || (element.complete && element.naturalWidth > 0));
    })()`));
    await pointerClick(selector);
  }
  async function portrait(id) {
    const selector = await evaluate(`'#hover_initial_mask_' + battleRoster.all.get(${id}).x + '_' + battleRoster.all.get(${id}).y`);
    await click(selector);
  }
  async function clickBehindModal(selector) {
    const {x, y, blocked} = await evaluate(`(() => {
      const element = document.querySelector(${JSON.stringify(selector)});
      const rect = element.getBoundingClientRect();
      const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
      const hit = document.elementFromPoint(x, y);
      return {x, y, blocked: !!hit && !element.contains(hit)};
    })()`);
    assert.ok(blocked, selector + ' must be shielded from pointer input');
    for (const type of ['mousePressed', 'mouseReleased']) {
      await cdp.send('Input.dispatchMouseEvent', {type, x, y, button: 'left', clickCount: 1});
    }
  }
  async function active(id, phase = 'player') {
    await until('unit ' + id + ' in ' + phase, () => evaluate(
      `current_act_unit === ${id} && battle_turn_flow.phase === ${JSON.stringify(phase)}`));
  }
  async function startBattle(level = 1, fixture = false) {
    await open('game/pages/menu.html');
    await evaluate(`(() => {
      localStorage.clear();
      GameProgress.newGame('旅人');
      localStorage.testachievement = JSON.stringify(Object.fromEntries(GameProfile.achievementKeys.map(key => [key, true])));
      const current = JSON.parse(localStorage.current);
      current.level = ${level};
      localStorage.current = JSON.stringify(current);
      localStorage.IsFirstPlay = 'false';
      GamePreferences.setVolume('music', 0);
    })()`);
    await open(battlePage);
    await click('#mission_confirm_button');
    if (!fixture) return;
    await evaluate(`(() => {
      map = Array.from({length: height}, () => Array(width).fill(7));
      yedai_level = {level: 4, exp: 0};
      battleRoster = new BattleRoster([new Protagonist(), new YuanLan(), new YeDai(), new Goblin(), new Goblin()]);
      const positions = [[4,2], [3,2], [5,2], [4,5], [7,14]];
      read_battle_state().units.forEach((unit, id) => Object.assign(unit, {
        x: positions[id][0], y: positions[id][1], health: 30, max_health: 30,
        armor: 0, max_armor: 0, attack: 3, AI_type: 'wait',
      }));
      battleRoster.all.get(2).max_range = 3;

      items = [];
      current_act_unit = 0;
      round = 3;
      initial_board();
      start_turn();
    })()`);
  }
  async function skip() {
    await click('#operation_hover_initial_mask button[data-skill="skip"]');
  }
  async function gray(id, expected) {
    assert.equal(await evaluate(`getComputedStyle(document.getElementById('unit_${id}')).filter`),
      expected ? 'grayscale(1)' : 'none');
    assert.equal(await evaluate(`getComputedStyle(document.getElementById('health_text_${id}')).filter`), 'none',
      'Action status must not gray the health labels');
  }

  await startBattle();
  for (const id of [2, 1, 0]) {
    await portrait(id);
    await active(id);
  }
  assert.equal(await evaluate('round'), 0);
  console.log('PASS  actual second map allows selecting all three portraits without advancing the round');

  await startBattle(1, true);
  await portrait(2);
  await click('#operation_hover_initial_mask_0');
  await click('#mask img[id="5_3"]');
  assert.deepEqual(await evaluate('[current_act_unit, battleRoster.all.get(2).x, battleRoster.all.get(2).y, have_moved]'), [2,5,3,true]);
  await gray(2, false);
  await portrait(1);
  assert.equal(await evaluate('have_moved'), false);
  await portrait(2);
  assert.equal(await evaluate('have_moved'), true);
  await click('#operation_hover_initial_mask_0');
  assert.equal(await evaluate('selected_operation'), '', 'The moved actor must not regain the move button');
  await evaluate('move_selected_unit(5, 4)');
  assert.deepEqual(await evaluate('[battleRoster.all.get(2).x, battleRoster.all.get(2).y]'), [5,3]);
  await portrait(0);
  await click('#operation_hover_initial_mask_0');
  assert.ok(await evaluate('document.getElementById("mask").children.length > 0'));
  await portrait(1);
  assert.deepEqual(await evaluate('({current:current_act_unit, operation:selected_operation, masks:document.getElementById("mask").children.length})'),
    {current:1, operation:'', masks:0}, 'Changing the actor must remove the old move range');
  await portrait(2);
  await click('#operation_hover_initial_mask_1');
  await click('#mask img[id="4_5"]');
  assert.deepEqual(await evaluate('[current_act_unit, battleRoster.all.get(3).health, battle_turn_flow.phase]'), [2,27,'waiting']);
  assert.equal(await evaluate('select_player_unit(1)'), false, 'Waiting must not accept another actor');
  await gray(2, true);
  await active(0);
  await portrait(2);
  assert.equal(await evaluate('current_act_unit'), 0, 'A finished actor cannot be selected again');
  assert.equal(await evaluate('battleRoster.all.get(3).health'), 27);
  await portrait(1);
  await skip();
  await active(0);
  await gray(1, true);
  await skip();
  await active(3, 'confirmation');
  for (const id of [0,1,2]) await gray(id, true);
  await portrait(0);
  assert.equal(await evaluate('current_act_unit'), 3, 'A player portrait cannot interrupt AI confirmation');
  await click('#operation_hover_initial_mask_0');
  await active(4, 'confirmation');
  await click('#operation_hover_initial_mask_0');
  await active(0);
  assert.equal(await evaluate('round'), 4, 'The full round must advance exactly once');
  for (const id of [2,1,0]) {
    await gray(id, false);
    await portrait(id);
    assert.equal(await evaluate('have_moved'), false, 'Each player regains movement next round');
  }
  await portrait(2);
  await click('#operation_hover_initial_mask_0');
  await click('#mask img[id="5_4"]');
  assert.deepEqual(await evaluate('[battleRoster.all.get(2).x, battleRoster.all.get(2).y, have_moved]'), [5,4,true]);
  console.log('PASS  moved actors can return to attack, finish in reverse order, gray once and reset next round');

  await startBattle(1, true);
  await evaluate('battleRoster.all.get(0).health = 20; battleRoster.all.get(2).cooldown[1] = 2; battleRoster.all.get(2).y = 6; units_display_update()');
  const [baseAttack, baseSpeed] = await evaluate('[battleRoster.all.get(0).attack, battleRoster.all.get(0).speed]');
  await portrait(2);
  await click('#operation_hover_initial_mask button[data-skill="buff"]');
  assert.equal(await evaluate('document.querySelector(\'#mask img[id="3_2"]\')'), null, 'An ally six cells away is out of range');
  await click('#mask img[id="4_2"]');
  assert.deepEqual(await evaluate('[current_act_unit, battleRoster.all.get(0).health, battleRoster.all.get(0).reinforce, has_unit_acted(battleRoster.all.get(2)), has_unit_acted(battleRoster.all.get(0))]'),
    [2,22,3,true,false], 'A friendly target at max_range + 2 receives three rounds of protection');
  await active(0);
  await click('#operation_hover_initial_mask_1');
  await click('#mask img[id="3_2"]');
  assert.deepEqual(await evaluate('[current_act_unit, battleRoster.all.get(1).health, has_unit_acted(battleRoster.all.get(0)), has_unit_acted(battleRoster.all.get(1))]'),
    [0,26,true,false], 'An attack target keeps priority over avatar selection, including friendly fire');
  console.log('PASS  friendly skill and attack targets retain priority over portrait switching');

  await active(1);
  await skip();
  for (const enemy of [3, 4]) {
    await active(enemy, 'confirmation');
    await click('#operation_hover_initial_mask_0');
  }
  await active(0);
  const protection = () => evaluate('[battleRoster.all.get(0).reinforce, battleRoster.all.get(0).attack, battleRoster.all.get(0).speed]');
  assert.deepEqual(await protection(), [2, baseAttack + 1, baseSpeed + 1]);
  await evaluate('apply_end_round_effects()');
  assert.deepEqual(await protection(), [1, baseAttack + 1, baseSpeed + 1]);
  await portrait(2);
  await click('#operation_hover_initial_mask button[data-skill="buff"]');
  await click('#mask img[id="4_2"]');
  assert.deepEqual(await protection(), [3, baseAttack + 1, baseSpeed + 1]);
  for (let remaining = 2; remaining >= 0; remaining--) {
    await evaluate('apply_end_round_effects()');
    const bonus = remaining > 0 ? 1 : 0;
    assert.deepEqual(await protection(), [remaining, baseAttack + bonus, baseSpeed + bonus]);
  }
  await evaluate('apply_end_round_effects()');
  assert.deepEqual(await protection(), [0, baseAttack, baseSpeed]);
  console.log('PASS  recasting protection with one round left refreshes three rounds and its single stat bonus expires exactly once');

  await active(0);
  const shield = '#operation_hover_initial_mask button[data-skill="defend"]';
  const shieldStats = () => evaluate('[battleRoster.all.get(0).attack, battleRoster.all.get(0).speed, battleRoster.all.get(0).max_armor, battleRoster.all.get(0).armor]');
  await evaluate('battleRoster.all.get(0).level = 5');
  await click(shield);
  assert.deepEqual(await shieldStats(), [baseAttack - 1, baseSpeed - 1, 4, 4]);
  await active(1);
  await skip();
  for (const enemy of [3, 4]) {
    await active(enemy, 'confirmation');
    await click('#operation_hover_initial_mask_0');
  }
  await active(0);
  await evaluate('battleRoster.all.get(0).level = 6');
  await click(shield);
  assert.deepEqual(await shieldStats(), [baseAttack, baseSpeed, 0, 0]);
  await active(0);
  assert.equal(await evaluate('document.activeElement.dataset.skill'), 'defend', 'Lowering the shield retains focus on the redrawn control');
  await pressKey('Enter');
  assert.deepEqual(await shieldStats(), [baseAttack - 1, baseSpeed - 1, 6, 6]);

  await startBattle(3);
  await active(0, 'confirmation');
  await portrait(4);
  assert.equal(await evaluate('current_act_unit'), 0);
  await click('#operation_hover_initial_mask_0');
  await active(1, 'confirmation');
  await portrait(3);
  assert.equal(await evaluate('current_act_unit'), 1);
  await click('#operation_hover_initial_mask_0');
  await active(2);
  await portrait(4);
  await active(4);
  assert.equal(await evaluate('can_select_player_unit(0)'), false);
  console.log('PASS  fourth-map NPCs keep their opening actions and confirmations before player selection');

  await evaluate('loadPlots()');
  assert.equal(await evaluate('document.activeElement.id'), 'dialogue_option_1');
  await evaluate('document.querySelector("#skip_game_hover_initial_mask").focus()');
  assert.equal(await evaluate('document.activeElement.id'), 'dialogue_option_1', 'Covered battle buttons cannot take focus');
  await pointerClick('#dialogue_option_1', { xFraction: 0.99 });
  assert.ok(await evaluate('!document.getElementById("plot").open && !current_info.hidden_clue_poison'));
  await evaluate('loadPlots()');
  await pressKey('Tab');
  assert.equal(await evaluate('document.querySelector(":focus-visible")?.id'), 'dialogue_option_2');
  await pressKey('Enter');
  assert.ok(await evaluate('current_info.hidden_clue_poison && document.activeElement.matches("#plot .plot_container")'));
  assert.equal(await evaluate('currentTextIndex'), 1);
  await pointerClick('#plot_text_content');
  await pressKey('Space');
  assert.equal(await evaluate('currentTextIndex'), 3);
  console.log('PASS  battle dialogue choices respond to edge clicks and keyboard input, then focus the dialogue');

  await startBattle(1, true);
  await click('#check_mission_info_mask');
  await evaluate('units_display_update()');
  assert.equal(await evaluate('select_player_unit(1)'), false);
  assert.equal(await evaluate('current_act_unit'), 0);
  await click('#mission_confirm_button');
  const hoverPoint = await evaluate(`(() => {
    const rect = document.getElementById('hover_initial_mask_3_2').getBoundingClientRect();
    return {x: rect.x + rect.width / 2, y: rect.y + rect.height / 2};
  })()`);
  await cdp.send('Input.dispatchMouseEvent', {type: 'mouseMoved', x: 0, y: 0});
  await cdp.send('Input.dispatchMouseEvent', {type: 'mouseMoved', ...hoverPoint});
  assert.deepEqual(await evaluate(`(() => {
    const mask = document.getElementById('hover_initial_mask_3_2');
    return {cursor: getComputedStyle(mask).cursor, selectable: mask.title.includes('点击头像切换行动角色')};
  })()`), {cursor: 'pointer', selectable: true}, 'Hover feedback must recover after closing an overlay');
  await evaluate('loadPlots()');
  await clickBehindModal('#hover_initial_mask_3_2');
  assert.equal(await evaluate('current_act_unit'), 0);
  await evaluate('leave_dialogue(); achievement_popup(6)');
  assert.equal(await evaluate('document.activeElement.id'), 'achievement_confirm_button_mask');
  await clickBehindModal('#hover_initial_mask_3_2');
  assert.equal(await evaluate('current_act_unit'), 0);
  await evaluate('document.getElementById("check_mission_info_mask").focus()');
  assert.notEqual(await evaluate('document.activeElement.id'), 'check_mission_info_mask');
  if (!await evaluate('document.activeElement.id === "achievement_confirm_button_mask"')) await pressKey('Tab');
  assert.equal(await evaluate('document.activeElement.id'), 'achievement_confirm_button_mask');
  await pressKey('Space');
  assert.ok(await evaluate('!document.getElementById("achievement_popup").open'));
  await click('[data-settings-open]');
  assert.equal(await evaluate('select_player_unit(1)'), false);
  await click('[data-settings-close]');
  await evaluate('window.dispatchEvent(new PageTransitionEvent("pagehide", {persisted:true}))');
  assert.equal(await evaluate('select_player_unit(1)'), false);
  await evaluate('window.dispatchEvent(new PageTransitionEvent("pageshow", {persisted:true}))');
  await portrait(1);
  await active(1);
  await portrait(0);
  await evaluate('battleRoster.recordDeath(battleRoster.all.get(1)); battleRoster.all.get(1).health=0; units_display_update()');
  await portrait(1);
  assert.equal(await evaluate('current_act_unit'), 0);
  assert.equal(await evaluate('document.getElementById("unit_1")'), null);
  await skip();
  await active(2);
  await evaluate('stop_turn_flow()');
  await portrait(0);
  assert.equal(await evaluate('current_act_unit'), 2);
  assert.equal(await evaluate('can_select_player_unit(0)'), false);
  console.log('PASS  overlays, suspension, dead actors and ended battles reject switching without disturbing the turn');

  const boardState = () => evaluate(`({
    actor: current_act_unit, operation: selected_operation, moved: have_moved, round,
    phase: battle_turn_flow.phase, turn: battle_turn_flow.id,
    units: read_battle_state().units.map(unit => [unit.x, unit.y, unit.health, unit.reinforce, unit.current_cooldown]),
  })`);
  for (const [action, tile] of [['move', '4_3'], ['attack', '3_2'], ['buff', '4_2']]) {
    await startBattle(2, true);
    const actor = action === 'buff' ? 2 : 0;
    if (actor !== 0) await portrait(actor);
    const button = '#operation_hover_initial_mask button[data-skill="' + action + '"]';
    const mask = '#mask img[id="' + tile + '"]';
    const before = await boardState();
    await click(button);
    assert.equal(await evaluate(`document.querySelector('${button}').getAttribute('aria-pressed')`), 'true');
    await until('loaded target mask', () => evaluate(`document.querySelector('${mask}')?.naturalWidth > 0`));
    const point = await evaluate(`(() => {
      const box = document.querySelector('${mask}').getBoundingClientRect();
      return {x: box.left + box.width / 2, y: box.top + box.height / 2};
    })()`);
    await cdp.send('Input.dispatchMouseEvent', {type: 'mouseMoved', ...point});
    assert.ok(await evaluate('document.querySelector("#hover_mask img") !== null'));
    if (action === 'move') {
      assert.ok(await evaluate('document.querySelector("#move_attack_preview img") !== null'));
      await pressKey('Escape');
    } else if (action === 'attack') {
      // Right-click the ally directly under an active friendly-fire target.
      for (const type of ['mousePressed', 'mouseReleased']) {
        await cdp.send('Input.dispatchMouseEvent', {type, button: 'right', clickCount: 1, ...point});
      }
    } else {
      await click(button);
    }
    assert.deepEqual(await boardState(), before, 'Cancelling ' + action + ' must not spend the action or its cooldown');
    assert.equal(await evaluate(`document.querySelector('${button}').getAttribute('aria-pressed')`), 'false');
    assert.equal(await evaluate('document.querySelector("#mask > *, #hover_mask > :not(#block_hover_mask)") !== null'), false);
    // Once the target mask is gone, the underlying cell may show its normal hover border.
    await cdp.send('Input.dispatchMouseEvent', {type: 'mouseMoved', x: 0, y: 0});
    assert.equal(await evaluate('document.querySelector("#hover_mask > *") !== null'), false);
    await portrait(1);
    await active(1);
    await portrait(actor);
    await click(button);
    const selected = await boardState();
    assert.equal(selected.operation, action);

    async function checkBlocked(dialog) {
      assert.ok(await evaluate(`!!document.querySelector('${dialog}:modal')`));
      await clickBehindModal(mask);
      // A click handler queued before the dialog opened must also recheck permission.
      await evaluate(`document.querySelector(${JSON.stringify(mask)}).click()`);
      assert.deepEqual(await boardState(), selected, dialog + ' must preserve the selected ' + action);
    }

    await click('#check_mission_info_mask');
    await checkBlocked('#task_book');
    await click('#mission_confirm_button');
    await evaluate('loadPlots()');
    await pressKey('Escape');
    await checkBlocked('#plot');
    await evaluate('document.querySelector("#plot .plot_container").focus(); achievement_popup(6)');
    await pressKey('Escape');
    await checkBlocked('#achievement_popup');
    await click('#achievement_confirm_button_mask');
    assert.ok(await evaluate('document.getElementById("plot").contains(document.activeElement)'),
      'Dismissing the achievement returns keyboard control to the underlying dialogue');
    await checkBlocked('#plot');
    // Use the final line of the chapter-three clue to close through its normal control.
    await evaluate('currentTextIndex = 9');
    await click('#plot_text_content');
    assert.ok(await evaluate('!document.querySelector("dialog:modal") && can_player_act()'));
    await click(mask);
    if (action === 'move') assert.deepEqual(await evaluate('[battleRoster.all.get(0).x, battleRoster.all.get(0).y, have_moved]'), [4, 3, true]);
    if (action === 'attack') assert.equal(await evaluate('battleRoster.all.get(1).health'), 27);
    if (action === 'buff') assert.equal(await evaluate('battleRoster.all.get(0).reinforce'), 3);
  }
  console.log('PASS  mission, story and achievement dialogs shield pending moves, attacks and skills and restore them on close');
  console.log('PASS  Escape, right-click and selecting the same skill cancel targeting and allow switching allies');
}

withBrowser(smoke).catch(error => { console.error(error.stack || error.message); process.exitCode = 1; });
