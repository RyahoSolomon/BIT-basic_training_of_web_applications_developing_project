// Verify that delayed turn handoffs remain responsive, ordered and safe to repeat.
const assert = require('node:assert/strict');
const { withBrowser } = require('./smoke-browser.cjs');

const battlePage = 'game/battle/index.html';

async function smoke({ evaluate, pointerClick, pressKey, page, open, until, cdp }) {
  async function click(selector) {
    await until('loaded control ' + selector, () => evaluate(`(() => {
      const element = document.querySelector(${JSON.stringify(selector)});
      return element && (!(element instanceof HTMLImageElement) || (element.complete && element.naturalWidth > 0));
    })()`));
    await pointerClick(selector);
  }

  async function openBattle(level) {
    await open('game/pages/menu.html');
    await evaluate(`(() => {
      localStorage.clear();
      GameProgress.newGame('test');
      localStorage.setItem('testachievement', JSON.stringify({
        ach1: true, ach2: true, ach3: true, ach4: true,
        ach6: true, ach7: true, ach8: true,
      }));
      const current = JSON.parse(localStorage.current);
      current.level = ${level};
      GamePreferences.setVolume('music', 0);
      localStorage.setItem('current', JSON.stringify(current));
      localStorage.setItem('IsFirstPlay', 'false');
    })()`);
    await open(battlePage);
  }

  async function startBattle(extra = '', level = 1) {
    await openBattle(level);
    await click('#mission_confirm_button');
    await until('playable board', () => evaluate('can_player_act()'));
    await evaluate(`(() => {
      map = Array.from({length: height}, () => Array(width).fill(7));
      battleRoster = new BattleRoster([new Protagonist(), new Goblin()]);
      Object.assign(battleRoster.all.get(0), {x: 4, y: 1, health: 30, max_health: 30, armor: 0, max_armor: 0});
      Object.assign(battleRoster.all.get(1), {x: 4, y: 8, health: 30, max_health: 30, armor: 0, max_armor: 0, AI_type: 'wait'});
      items = [];
      round = 3;
      ${extra}

      current_act_unit = 0;
      initial_board();
      Math.random = () => 0;
      start_turn();
    })()`);
  }

  async function state() {
    return evaluate(`({
      current: current_act_unit, round, phase: battle_turn_flow.phase,
      units: read_battle_state().units.map(unit => ({x: unit.x, y: unit.y, health: unit.health, armor: unit.armor,
        alive: unit.is_alive, poison: unit.poison, blooding: unit.blooding,
        reinforce: unit.reinforce, attack: unit.attack, speed: unit.speed, cooldown: unit.current_cooldown})),
      items: items.map(item => ({type: item.type, x: item.x, y: item.y})),
    })`);
  }

  async function afterDelay() {
    await evaluate('window.delayProbeFinished = false; setTimeout(() => { delayProbeFinished = true; }, 450);');
    await until('past the normal handoff interval', () => evaluate('delayProbeFinished'));
  }

  await openBattle(3);
  assert.deepEqual(await evaluate(`[document.querySelector('dialog#task_book:modal') !== null,
    document.activeElement.id, battle_turn_flow.actor.name, battle_turn_flow.phase, battle_turn_flow.id]`),
  [true, 'mission_confirm_button', 'zijue', 'confirmation', 1]);
  await evaluate("window.firstConfirmation = document.querySelector('#operation_hover_initial_mask_0')");
  await click('#mission_confirm_button');
  assert.ok(await evaluate(`!document.querySelector('#task_book:modal') && battle_turn_flow.id === 1
    && firstConfirmation === document.querySelector('#operation_hover_initial_mask_0')`),
    'Closing the opening book must preserve the existing AI confirmation');
  await click('#operation_hover_initial_mask_0');
  await until('following ally awaiting confirmation', () => evaluate(
    'current_act_unit === 1 && battle_turn_flow.phase === "confirmation"'));
  console.log('PASS  chapter four starts once and preserves its first AI action through the opening book');

  await startBattle();
  await click('#operation_hover_initial_mask_0');
  const destination = '#mask img[id="4_2"]';
  await click('#check_mission_info_mask');
  const point = await evaluate(`(() => {
    const cell = document.querySelector(${JSON.stringify(destination)}).getBoundingClientRect();
    const x = cell.x + cell.width / 2, y = cell.y + cell.height / 2;
    const book = document.querySelector('#task_book:modal').getBoundingClientRect();
    return {x, y, outside: x < book.left || x > book.right || y < book.top || y > book.bottom};
  })()`);
  assert.ok(point.outside, 'The selected cell must be behind the backdrop');
  for (const type of ['mousePressed', 'mouseReleased']) {
    await cdp.send('Input.dispatchMouseEvent', {type, x: point.x, y: point.y, button: 'left', clickCount: 1});
  }
  assert.deepEqual(await evaluate(`[battleRoster.all.get(0).x, battleRoster.all.get(0).y, have_moved, selected_operation,
    document.querySelector('#task_book').open]`), [4, 1, false, 'move', true]);
  await evaluate("document.querySelector('[data-settings-open]').focus()");
  assert.ok(await evaluate("document.querySelector('#task_book').contains(document.activeElement)"),
    'Background controls must not take focus while reading');
  for (const type of ['rawKeyDown', 'keyUp']) {
    await cdp.send('Input.dispatchKeyEvent', {type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27});
  }
  await until('Escape returns control to the board', () => evaluate('can_player_act()'));
  await click(destination);
  assert.deepEqual(await evaluate('[current_act_unit, battleRoster.all.get(0).x, battleRoster.all.get(0).y, have_moved]'), [0, 4, 2, true]);
  await click('#check_mission_info_mask');
  await click('#mission_confirm_button');
  assert.equal(await evaluate('have_moved'), true);
  console.log('PASS  the modal shields the selected cell and board focus; closing preserves the move allowance');

  await startBattle();
  const immediate = await evaluate(`(() => {
    window.responsiveness = {};
    const record = () => ({phase: battle_turn_flow.phase, current: current_act_unit});
    setTimeout(() => { responsiveness.timer = record(); }, 0);
    requestAnimationFrame(() => { responsiveness.frame = record(); });
    document.getElementById('check_mission_info_mask').addEventListener('click', () => {
      responsiveness.click = record();
    }, {once: true});
    selected_skip();
    return {phase: battle_turn_flow.phase, current: current_act_unit,
      selected: selected_operation, masks: document.getElementById('mask').children.length,
      operations: document.getElementById('operation_hover_initial_mask').children.length};
  })()`);
  assert.deepEqual(immediate, {phase: 'waiting', current: 0, selected: '', masks: 0, operations: 0});
  await click('#check_mission_info_mask');
  await until('timer, drawing and mouse input during the handoff', () => evaluate(
    'responsiveness.timer && responsiveness.frame && responsiveness.click'));
  assert.deepEqual(await evaluate('responsiveness'), {
    timer: {phase: 'waiting', current: 0},
    frame: {phase: 'waiting', current: 0},
    click: {phase: 'waiting', current: 0},
  });
  await evaluate(`
    const missionReview = document.getElementById('check_mission_info_mask');
    document.getElementById('mission_confirm_button').click();
    missionReview.click();
    window.dispatchEvent(new PageTransitionEvent('pagehide', {persisted: true}));
    window.dispatchEvent(new PageTransitionEvent('pageshow', {persisted: true}));
  `);
  await afterDelay();
  assert.deepEqual(await evaluate(`[document.querySelector('#task_book').open,
    current_act_unit, battle_turn_flow.phase, battle_turn_flow.timer]`), [true, 0, 'waiting', null],
    'Restoring the page or handling an earlier close must keep the handoff paused while the book is open');
  await click('#mission_confirm_button');
  await until('next unit after the responsive wait', () => evaluate('current_act_unit === 1 && battle_turn_flow.phase === "confirmation"'));
  const resumed = await state();
  await afterDelay();
  assert.deepEqual(await state(), resumed, 'Resume must hand off only once');
  console.log('PASS  the waiting turn resumes once after both the mission book and page suspension have cleared');

  await startBattle(`
    achievements.ach3 = false;
    Object.assign(battleRoster.add(new YeDai()), {x: 4, y: 2, health: 1, armor: 0});
  `);
  await click('#operation_hover_initial_mask button[data-skill="attack"]');
  await click('#mask img[id="4_2"]');
  assert.ok(await evaluate('achievements.ach3 && !battleRoster.all.get(2).is_alive'));
  await afterDelay();
  assert.deepEqual(await evaluate(`[!!document.querySelector('#achievement_confirm_button_mask'),
    current_act_unit, can_player_act()]`), [true, 0, false],
    'An achievement earned by the attack must hold the handoff until acknowledged');
  await click('#achievement_confirm_button_mask');
  await until('enemy confirmation after the achievement', () => evaluate(
    'current_act_unit === 1 && battle_turn_flow.phase === "confirmation"'));
  const enemyTurn = await state();
  await afterDelay();
  assert.deepEqual(await state(), enemyTurn, 'Acknowledging the achievement cannot also confirm the AI action');
  console.log('PASS  an attack that unlocks an achievement finishes and hands off exactly once');

  await startBattle();
  await evaluate('selected_move(0); click_block(4, 2); start_turn();');
  assert.equal(await evaluate('have_moved'), true, 'Repeated start cannot restore the movement allowance');
  assert.deepEqual(await evaluate('[battleRoster.all.get(0).x, battleRoster.all.get(0).y]'), [4, 2]);
  await evaluate('place_trap_on(4, 3, 3);');
  const firstCast = await state();
  assert.equal(firstCast.phase, 'waiting');
  assert.equal(firstCast.items.length, 1);
  await evaluate(`
    place_trap_on(4, 3, 3); use_ice_storm(4, 8, 3); whack(4, 8, 3);
    poison_cloud(4, 8, 3); reinforce(0); move_selected_unit(4, 3);
    selected_defend(); selected_attack(0); selected_move(0); selected_trap();
    selected_ice_storm(); selected_whack(); selected_poison(); selected_buff();
    click_block(4, 8); selected_skip(); end_turn(); start_turn(); computer_operate();
  `);
  assert.deepEqual(await state(), firstCast, 'Action handlers must reject calls before damage or cooldown changes');
  await until('single handoff after rejected repeated skills', () => evaluate('current_act_unit === 1 && battle_turn_flow.phase === "confirmation"'));
  assert.equal((await state()).items.length, 1);
  console.log('PASS  repeated start preserves movement and all player action handlers reject the waiting interval');

  await startBattle(`
    battleRoster = new BattleRoster([new Goblin(), new Goblin(), new Protagonist()]);
    Object.assign(battleRoster.all.get(0), {x: 4, y: 1, speed: 2, attack: 3, min_range: 1, max_range: 1});
    Object.assign(battleRoster.all.get(1), {x: 4, y: 7, speed: 2, attack: 3, min_range: 1, max_range: 1});
    Object.assign(battleRoster.all.get(2), {x: 4, y: 4, health: 30, max_health: 30, armor: 0, max_armor: 0});
  `);
  const firstAI = await state();
  assert.equal(firstAI.phase, 'confirmation');
  assert.equal(firstAI.current, 0);
  assert.equal(firstAI.units[2].health, 27);
  await evaluate(`
    window.firstAIButton = document.getElementById('operation_hover_initial_mask_0');
    window.firstAICallback = firstAIButton.onclick;
    start_turn(); computer_operate(); initial_confirm(); end_turn(); confirm();
  `);
  assert.deepEqual(await state(), firstAI);
  await afterDelay();
  assert.deepEqual(await state(), firstAI, 'AI must remain at its confirmation until the player clicks');
  await evaluate('firstAIButton.focus()');
  await pressKey('Space');
  await evaluate('firstAIButton.click(); firstAICallback(); end_turn(); computer_operate();');
  await until('second AI awaiting its own confirmation', () => evaluate('current_act_unit === 1 && battle_turn_flow.phase === "confirmation"'));
  const secondAI = await state();
  assert.equal(secondAI.units[2].health, 24);
  await evaluate(`
    window.secondAIButton = document.getElementById('operation_hover_initial_mask_0');
    firstAIButton.click(); firstAICallback(); start_turn(); computer_operate(); end_turn();
  `);
  await afterDelay();
  assert.deepEqual(await state(), secondAI, 'The first AI button cannot consume the next AI confirmation');
  assert.ok(await evaluate('document.activeElement === secondAIButton'), 'Focus follows the next AI confirmation');
  await pressKey('Enter');
  await until('player after both AI confirmations', () => evaluate('current_act_unit === 2 && battle_turn_flow.phase === "player"'));
  assert.equal(await evaluate('document.activeElement.dataset.skill'), 'move', 'The next player can act from the keyboard');
  const playerTurn = await state();
  await evaluate('firstAIButton.click(); firstAICallback(); secondAIButton.click();');
  assert.deepEqual(await state(), playerTurn);
  console.log('PASS  consecutive AI attacks apply damage once and each requires its own current confirmation');

  await startBattle(`
    battleRoster = new BattleRoster([new Protagonist(), new YuanLan(), new YeDai(), new Goblin()]);
    read_battle_state().units.forEach((unit, id) => Object.assign(unit, {x: 4, y: id + 1, health: 10, armor: 0, max_armor: 0}));
    battleRoster.all.get(0).blooding = true;
    battleRoster.recordDeath(battleRoster.all.get(1));
    battleRoster.all.get(1).health = 0;
    battleRoster.all.get(3).AI_type = 'wait';
    items.push(Object.assign(new Diary(), {x: 4, y: 1}));
    window.roundCalls = 0;
    const originalEndRound = end_round;
    end_round = () => { roundCalls++; return originalEndRound(); };
  `, 2);
  await evaluate('selected_skip(); end_turn();');
  await until('skip deceased player', () => evaluate('current_act_unit === 2 && battle_turn_flow.phase === "player"'));
  assert.equal(await evaluate('roundCalls'), 0);
  await evaluate('selected_skip();');
  await until('last AI in the round', () => evaluate('current_act_unit === 3 && battle_turn_flow.phase === "confirmation"'));
  await evaluate('window.roundConfirmation = document.getElementById("operation_hover_initial_mask_0");');
  await click('#operation_hover_initial_mask_0');
  await evaluate('roundConfirmation.click();');
  await until('diary found at the round boundary', () => evaluate('current_info.hidden_clue_god && !!document.querySelector("#plot .plot_container")'));
  await afterDelay();
  assert.deepEqual(await evaluate('[can_player_act(), round, roundCalls, battleRoster.all.get(0).health]'),
    [false, 4, 1, 8], 'Round effects run once while the diary holds the next turn');
  for (let i = 0; i < 10; i++) await click('#plot .plot_container');
  await until('first unit of the next round', () => evaluate('current_act_unit === 0 && battle_turn_flow.phase === "player"'));
  assert.ok(await evaluate('can_player_act() && !document.querySelector("#plot .plot_container")'));
  assert.deepEqual(await evaluate('({round, calls: roundCalls, health: battleRoster.all.get(0).health})'), {round: 4, calls: 1, health: 8});
  await evaluate('roundConfirmation.click();');
  assert.deepEqual(await evaluate('({round, calls: roundCalls, health: battleRoster.all.get(0).health})'), {round: 4, calls: 1, health: 8});
  console.log('PASS  the diary pauses the new round; closing it restores play without repeating round effects');

  await startBattle(`
    battleRoster = new BattleRoster([new Goblin(), new Protagonist()]);
    Object.assign(battleRoster.all.get(0), {x: 4, y: 1, speed: 2, attack: 3, min_range: 1, max_range: 1});
    Object.assign(battleRoster.all.get(1), {x: 4, y: 4, health: 1, armor: 0});
    window.lossCalls = 0;
    show_battle_result = outcome => { if (outcome === 'lose') lossCalls++; };
  `);
  assert.deepEqual(await evaluate('({result: check_game(), calls: lossCalls, phase: battle_turn_flow.phase})'),
    {result: 2, calls: 0, phase: 'confirmation'});
  await evaluate('end_turn(); computer_operate();');
  assert.equal(await evaluate('lossCalls'), 0, 'A fatal AI action still needs its confirmation');
  await click('#operation_hover_initial_mask_0');
  assert.deepEqual(await evaluate('({calls: lossCalls, phase: battle_turn_flow.phase, timer: battle_turn_flow.timer})'),
    {calls: 1, phase: 'ended', timer: null});
  console.log('PASS  a fatal AI attack waits for player confirmation before settlement');

  await startBattle();
  await evaluate(`
    window.winCalls = 0;
    show_battle_result = outcome => { if (outcome === 'win') winCalls++; };
    end_turn();
    battleRoster.recordDeath(battleRoster.all.get(1));
    settle_battle();
  `);
  await afterDelay();
  assert.deepEqual(await evaluate('({current: current_act_unit, calls: winCalls, phase: battle_turn_flow.phase, timer: battle_turn_flow.timer})'),
    {current: 0, calls: 1, phase: 'ended', timer: null});
  console.log('PASS  terminal settlement cancels an already scheduled handoff');

  await startBattle();
  await evaluate(`
    end_turn();
    document.getElementById('check_mission_info_mask').click();
    window.dispatchEvent(new PageTransitionEvent('pagehide', {persisted: true}));
    document.getElementById('mission_confirm_button').click();
  `);
  await afterDelay();
  assert.deepEqual(await evaluate('({current: current_act_unit, phase: battle_turn_flow.phase, timer: battle_turn_flow.timer})'),
    {current: 0, phase: 'waiting', timer: null}, 'Closing the book must respect a suspended page');
  await evaluate('window.dispatchEvent(new PageTransitionEvent("pageshow", {persisted: true})); window.dispatchEvent(new PageTransitionEvent("pageshow", {persisted: true}));');
  await until('one handoff after restoring a cached page', () => evaluate('current_act_unit === 1 && battle_turn_flow.phase === "confirmation"'));
  const restored = await state();
  await evaluate('window.dispatchEvent(new PageTransitionEvent("pagehide", {persisted: true})); window.dispatchEvent(new PageTransitionEvent("pageshow", {persisted: true}));');
  await afterDelay();
  assert.deepEqual(await state(), restored, 'Restoring a displayed AI action cannot execute it again');
  console.log('PASS  page suspension cancels the wait and restoration resumes it once without replaying AI');

  for (const outcome of ['win', 'lose']) {
    await startBattle();
    const stopped = await evaluate(`(() => {
      end_turn();
      ${outcome}();
      return {phase: battle_turn_flow.phase, timer: battle_turn_flow.timer};
    })()`);
    assert.deepEqual(stopped, {phase: 'ended', timer: null});
    await page('game/battle/results/level-2/' + outcome + '.html');
  }
  console.log('PASS  direct victory and defeat navigation also cancel pending turn work');
}

withBrowser(smoke, {userGesture: false}).catch(error => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
