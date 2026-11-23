// Exercise damage rules through real battle units, round effects, UI and storage.
const assert = require('node:assert/strict');
const { withBrowser } = require('./smoke-browser.cjs');

const battlePage = 'game/battle/index.html';

async function smoke({ evaluate, click, page, open }) {
  await open('game/pages/menu.html');

  async function startBattle(level = 4) {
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
    assert.equal(await evaluate('level'), level);
  }

  await startBattle();
  const spirits = await evaluate(`(() => {
    const heroId = read_battle_state().units.find(unit => unit.name === 'user').uuid;
    const firstSpirit = read_battle_state().units.find(unit => unit.name === 'spirit' && unit.is_alive);
    if (!firstSpirit) throw new Error('Missing summoned spirit');
    const registered = battleRoster.all.get(firstSpirit.uuid) === firstSpirit;
    firstSpirit.armor = firstSpirit.max_armor = 0;
    firstSpirit.health = 1;
    firstSpirit.blooding = true;
    firstSpirit.poison = 4;
    map[firstSpirit.x][firstSpirit.y] = 12;
    for (const unit of battleRoster.all.values()) {
      if (unit.commander_type === 'player') map[unit.x][unit.y] = 0;
    }
    const firstDeath = firstSpirit.get_hurt(1, heroId);
    const experienceAfterDeath = read_battle_state().units.filter(unit => unit.commander_type === 'player').map(unit => unit.exp);
    const repeated = [firstSpirit.get_hurt(2, heroId), firstSpirit.get_hurt(4, heroId)];
    const experienceAfterRepeated = read_battle_state().units.filter(unit => unit.commander_type === 'player').map(unit => unit.exp);
    const countAfterRepeated = spirit_count;

    // Keep actual end_round effects and spirit spawning, excluding unrelated random boss attacks.
    const bossSkill = fake_pangu_skill_execute;
    try {
      fake_pangu_skill_execute = () => {};
      for (let iteration = 0; iteration < 3; iteration++) {
        end_round();
        for (const unit of battleRoster.all.values()) {
          if (unit.name === 'spirit' && unit.is_alive) {
            unit.health = 100;
            unit.armor = unit.max_armor = 100;
          }
        }
      }
    } finally {
      fake_pangu_skill_execute = bossSkill;
    }
    const afterRounds = {count: spirit_count, result: check_game(), health: firstSpirit.health,
      poison: firstSpirit.poison, round};
    const deaths = [{count: spirit_count, result: check_game()}];
    for (let death = 2; death <= 8; death++) {
      summon_pangu_spirit();
      const next = read_battle_state().units.find(unit => unit.name === 'spirit' && unit.is_alive);
      if (!next) throw new Error('Missing next summoned spirit');
      next.get_hurt(next.health + next.armor);
      deaths.push({count: spirit_count, result: check_game()});
    }
    return {registered, firstDeath, repeated, experienceAfterDeath, experienceAfterRepeated,
      countAfterRepeated, afterRounds, deaths,
      preservesUnitMethods: read_battle_state().units.every(unit => unit instanceof Unit && typeof unit.get_hurt === 'function'),
      preservesCommander: battleRoster.all.get(heroId).commander instanceof Player};
  })()`);
  assert.ok(spirits.registered, 'Summoned spirits belong to the roster');
  assert.equal(spirits.firstDeath, true);
  assert.deepEqual(spirits.repeated, [false, false]);
  assert.deepEqual(spirits.experienceAfterDeath, [10, 2, 2]);
  assert.deepEqual(spirits.experienceAfterRepeated, spirits.experienceAfterDeath);
  assert.equal(spirits.countAfterRepeated, 1);
  assert.deepEqual(spirits.afterRounds, {count: 1, result: 0, health: 0, poison: 4, round: 3});
  assert.deepEqual(spirits.deaths.map(death => death.count), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(spirits.deaths.map(death => death.result), [0, 0, 0, 0, 0, 0, 0, 1]);
  assert.equal(spirits.preservesUnitMethods, true);
  assert.equal(spirits.preservesCommander, true);
  await page(battlePage);
  console.log('PASS  repeated damage and three real round endings cannot count one spirit more than once');

  await startBattle();
  for (const occupantIndex of [0, 2]) {
    const placement = await evaluate(`(() => {
      const origin = spirit_pos[0];
      const blockers = spirit_pos.map(pos => Object.assign(new Goblin(), pos));
      const occupant = blockers[0];
      const dead = Object.assign(new Goblin(), origin, {is_alive: false});
      battleRoster = new BattleRoster(${occupantIndex} === 0 ? [...blockers, dead] : [dead, blockers[1], occupant, ...blockers.slice(2)]);

      map = map.map(row => row.map(() => 4));
      for (const {x, y} of spirit_pos) map[x][y] = 7;
      // Only one legal destination, beyond the reinforcement search radius.
      map[0][0] = 7;
      const before = battleRoster.all.size;
      const skipped = summon_unit(origin.x, origin.y, 'ghoul') === null;
      const random = Math.random;
      try {
        Math.random = () => 0;
        summon_pangu_spirit();
        summon_pangu_spirit();
      } finally { Math.random = random; }
      const spirit = read_field_state().units.find(unit => unit instanceof PanguSpirit);
      return {skipped, added: battleRoster.all.size - before, length: battleRoster.all.size, spirit: spirit instanceof PanguSpirit,
        atOrigin: spirit?.x === origin.x && spirit?.y === origin.y,
        displaced: [occupant.x, occupant.y], deadStayed: dead.x === origin.x && dead.y === origin.y,
        othersStayed: blockers.slice(1).every((unit, i) =>
          unit.x === spirit_pos[i + 1].x && unit.y === spirit_pos[i + 1].y)};
    })()`);
    assert.deepEqual(placement, {skipped: true, added: 1, length: 6, spirit: true, atOrigin: true,
      displaced: [0, 0], deadStayed: true, othersStayed: true});
  }
  const lastCell = await evaluate(`(() => {
    battleRoster = new BattleRoster(spirit_pos.map(pos => Object.assign(new Goblin(), pos)));

    map = map.map(row => row.map(() => 4));
    for (const {x, y} of spirit_pos) map[x][y] = 7;
    const before = JSON.stringify(read_battle_state().units);
    const announcements = JSON.stringify(announcement_list);
    let errorMessage = '';
    try {
      summon_pangu_spirit();
    } catch (error) {
      errorMessage = error.message;
    }
    const fullBoardUnchanged = before === JSON.stringify(read_battle_state().units) &&
      announcements === JSON.stringify(announcement_list);
    battleRoster.recordDeath(battleRoster.all.get(2));
    summon_pangu_spirit();
    const spirit = read_field_state().units.find(unit => unit instanceof PanguSpirit);
    return {errorMessage, fullBoardUnchanged, count: battleRoster.all.size, usedVacancy: spirit instanceof PanguSpirit &&
      spirit.x === spirit_pos[2].x && spirit.y === spirit_pos[2].y};
  })()`);
  assert.match(lastCell.errorMessage, /强制生成 spirit.*没有.*合法空格/);
  assert.ok(lastCell.fullBoardUnchanged);
  assert.equal(lastCell.count, 5);
  assert.ok(lastCell.usedVacancy);
  console.log('PASS  occupied spirit origins displace only the live blocker and summon exactly once');

  await startBattle(5);
  const reinforcements = await evaluate(`(() => {
    const blocker = read_battle_state().units.find(unit => unit.name === 'user');
    Object.assign(blocker, {x: 4, y: 18});
    map[5][18] = 4;
    // The third spawn has no legal cell within two steps, but the board has room elsewhere.
    for (let x = 5; x <= 8; x++) {
      for (let y = 16; y < 20; y++) {
        if (Math.abs(x - 7) + Math.abs(y - 18) <= 2) map[x][y] = 4;
      }
    }
    map[7][18] = 7;
    const lastBlocker = read_battle_state().units.find(unit => unit.name === 'yedai');
    Object.assign(lastBlocker, {x: 7, y: 18});
    const before = battleRoster.all.size;
    const random = Math.random;
    try {
      Math.random = () => 0.99;
      end_round();
    } finally { Math.random = random; }
    return {positions: read_battle_state().units.slice(before).map(unit => [unit.x, unit.y, unit instanceof Goblin]),
      blockers: [blocker, lastBlocker].map(unit => [unit.x, unit.y]), added: battleRoster.all.size - before};
  })()`);
  assert.deepEqual(reinforcements, {positions: [[4, 19, true], [1, 18, true]],
    blockers: [[4, 18], [7, 18]], added: 2});
  console.log('PASS  sixth-chapter reinforcements use free origins or nearby walkable cells and skip a blocked area');

  await startBattle();
  const sameRoundDeath = await evaluate(`(() => {
    const spirit = read_battle_state().units.find(unit => unit.name === 'spirit' && unit.is_alive);
    spirit.health = 1;
    spirit.armor = spirit.max_armor = 0;
    spirit.blooding = true;
    spirit.poison = 4;
    map[spirit.x][spirit.y] = 12;
    const bossSkill = fake_pangu_skill_execute;
    try {
      fake_pangu_skill_execute = () => {};
      end_round();
      return {health: spirit.health, alive: spirit.is_alive, poison: spirit.poison,
        count: spirit_count, result: check_game(), round};
    } finally {
      fake_pangu_skill_execute = bossSkill;
    }
  })()`);
  assert.deepEqual(sameRoundDeath, {health: 0, alive: false, poison: 4, count: 1, result: 0, round: 1});
  await page(battlePage);
  console.log('PASS  fatal bleeding stops later poison and terrain damage within the same round');

  await startBattle();
  const friendlyDeath = await evaluate(`(() => {
    const heroId = read_battle_state().units.find(unit => unit.name === 'user').uuid;
    const targetId = read_battle_state().units.find(unit => unit.name === 'yedai').uuid;
    const target = battleRoster.all.get(targetId);
    const originalPopup = achievement_popup;
    const originalSetItem = Storage.prototype.setItem;
    const popups = [];
    const writes = [];
    try {
      achievement_popup = (id, callback) => { popups.push(id); return originalPopup(id, callback); };
      Storage.prototype.setItem = function(key, value) {
        writes.push(String(key));
        return originalSetItem.call(this, key, value);
      };
      const first = target.get_hurt(target.health + target.armor, heroId);
      const again = target.get_hurt(100, heroId);
      units_display_update();
      return {first, again, health: target.health, alive: target.is_alive, popups, writes,
        achievement: JSON.parse(localStorage.getItem(username + 'achievement')).ach3,
        announcements: announcement_list.filter(text => text.includes(target.name_cn + '在战场上陨落了')),
        visibleAnnouncement: document.getElementById('announcement').textContent,
        visibleAchievement: document.getElementById('achievement_popup').textContent,
        removedFromBoard: !document.getElementById('unit_' + targetId)};
    } finally {
      achievement_popup = originalPopup;
      Storage.prototype.setItem = originalSetItem;
    }
  })()`);
  assert.equal(friendlyDeath.first, true);
  assert.equal(friendlyDeath.again, false);
  assert.equal(friendlyDeath.health, 0);
  assert.equal(friendlyDeath.alive, false);
  assert.deepEqual(friendlyDeath.popups, [2]);
  assert.deepEqual(friendlyDeath.writes, ['testachievement']);
  assert.equal(friendlyDeath.achievement, true);
  assert.equal(friendlyDeath.announcements.length, 1);
  assert.match(friendlyDeath.visibleAnnouncement, /叶岱在战场上陨落了/);
  assert.match(friendlyDeath.visibleAchievement, /铲除神族/);
  assert.equal(friendlyDeath.removedFromBoard, true);
  console.log('PASS  friendly death announces, unlocks and persists its achievement exactly once');

  for (const deadFirst of [true, false]) {
    const hazards = await evaluate(`(() => {
      const hero = new Protagonist();
      const enemy = new Goblin();
      battleRoster = new BattleRoster(${deadFirst} ? [enemy, hero] : [hero, enemy]);
      Object.assign(enemy, {x: 2, y: 3});
      Object.assign(hero, {x: 1, y: 3, armor: 0, health: 5});
      enemy.get_hurt(999);
      const empty = !living_unit_at(2, 3);
      hero.x = 2;
      const thunder = new Thunder(2, 3);
      const swamp = new Swamp(2, 3);
      thunder.effect();
      swamp.effect();
      new Fire(2, 3).effect();
      const afterFire = hero.health;
      new Earthquake(2, 3).effect();
      return {empty, afterFire, thunder: thunder.triggered, swamp: swamp.triggered,
        afterQuake: hero.health, active: battleRoster.field.size, roster: battleRoster.all.size};
    })()`);
    assert.deepEqual(hazards, {empty: true, afterFire: 3, thunder: true, swamp: true,
      afterQuake: 0, active: 0, roster: 2});
  }
  console.log('PASS  fire, earthquake and both seals affect the live occupant in either roster order');

  await startBattle(0);
  const trapVictory = await evaluate(`(() => {
    const owner = battleRoster.all.get(current_act_unit);
    const enemies = Array.from(battleRoster.field).filter(unit => unit.side === 1);
    const origin = enemies[0];
    origin.get_hurt(999);
    place_trap_on(origin.x, origin.y, 10);
    const trap = items.find(item => item instanceof Trap);
    owner.get_hurt(999);
    const enemy = summon_unit(origin.x, origin.y, "goblin");
    enemy.exp = 12;
    for (const other of enemies.slice(1)) other.get_hurt(999);
    trap.effect();
    settle_battle();
    const saved = GameProgress.readAuto().progress;
    return {retained: battleRoster.all.get(trap.ownerId) === owner, ownerOnField: battleRoster.field.has(owner),
      uniqueIds: new Set([owner.uuid, origin.uuid, enemy.uuid]).size, victimOnField: battleRoster.field.has(enemy),
      ownerExp: saved.current.user_level.exp, allyExp: saved.current.yuanlan_level.exp,
      won: saved.levels[0], perfect: saved.current.perfect_level_complete[0]};
  })()`);
  assert.deepEqual(trapVictory, {retained: true, ownerOnField: false, uniqueIds: 3,
    victimOnField: false, ownerExp: 12, allyExp: 3, won: 1, perfect: false});
  console.log('PASS  a fallen trap owner earns saved kill experience and prevents a perfect victory');

  await startBattle();
  const maximumLevel = await evaluate(`(() => {
    const players = read_battle_state().units.filter(unit => unit.commander_type === 'player');
    for (const unit of players) { unit.level = 6; unit.exp = 0; }
    const heroId = read_battle_state().units.find(unit => unit.name === 'user').uuid;
    battleRoster.all.get(heroId).level = 5;
    battleRoster.all.get(heroId).exp = 216;
    const spirit = read_battle_state().units.find(unit => unit.name === 'spirit' && unit.is_alive);
    const originalPopup = achievement_popup;
    const originalSetItem = Storage.prototype.setItem;
    const popups = [];
    const writes = [];
    try {
      achievement_popup = (id, callback) => { popups.push(id); return originalPopup(id, callback); };
      Storage.prototype.setItem = function(key, value) {
        writes.push(String(key));
        return originalSetItem.call(this, key, value);
      };
      spirit.get_hurt(spirit.health + spirit.armor, heroId);
      spirit.get_hurt(100, heroId);
      level_up(heroId);
      return {popups, writes, players: players.map(unit => ({level: unit.level, exp: unit.exp})),
        current: JSON.parse(localStorage.current),
        achievement: JSON.parse(localStorage.getItem(username + 'achievement')).ach7};
    } finally {
      achievement_popup = originalPopup;
      Storage.prototype.setItem = originalSetItem;
    }
  })()`);
  assert.deepEqual(maximumLevel.players, [{level: 6, exp: 10}, {level: 6, exp: 2}, {level: 6, exp: 2}]);
  assert.deepEqual(maximumLevel.popups, [6]);
  assert.deepEqual(maximumLevel.writes, ['testachievement', 'current']);
  assert.equal(maximumLevel.achievement, true);
  for (const [index, key] of ['user_level', 'yuanlan_level', 'yedai_level'].entries()) {
    assert.deepEqual(maximumLevel.current[key], maximumLevel.players[index]);
  }
  console.log('PASS  experience and level results are applied before the achievement and progress are saved');

  await startBattle();
  const terrain = await evaluate(`(() => {
    const hero = read_battle_state().units.find(unit => unit.name === 'user');
    hero.health = 5;
    hero.armor = 7;
    map[hero.x][hero.y] = 12;
    apply_end_round_effects();
    const first = {health: hero.health, armor: hero.armor, alive: hero.is_alive};
    hero.health = 1;
    apply_end_round_effects();
    const fatal = {health: hero.health, armor: hero.armor, alive: hero.is_alive};
    apply_end_round_effects();
    return {first, fatal, repeated: {health: hero.health, armor: hero.armor, alive: hero.is_alive}};
  })()`);
  assert.deepEqual(terrain.first, {health: 3, armor: 7, alive: true});
  assert.deepEqual(terrain.fatal, {health: 0, armor: 7, alive: false});
  assert.deepEqual(terrain.repeated, terrain.fatal);

  await startBattle();
  const whackResult = await evaluate(`(() => {
    const heroId = read_battle_state().units.find(unit => unit.name === 'user').uuid;
    const hero = battleRoster.all.get(heroId);
    const target = read_battle_state().units.find(unit => unit.name === 'spirit' && unit.is_alive);
    hero.health = 2;
    hero.armor = 7;
    target.health = 5;
    target.armor = 5;
    current_act_unit = heroId;
    whack(target.x, target.y, 3);
    return {hero: {health: hero.health, armor: hero.armor, alive: hero.is_alive},
      target: {health: target.health, armor: target.armor, alive: target.is_alive, blooding: target.blooding},
      deaths: announcement_list.filter(text => text.includes(hero.name_cn + '在战场上陨落了')).length};
  })()`);
  assert.deepEqual(whackResult.hero, {health: 0, armor: 7, alive: false});
  assert.deepEqual(whackResult.target, {health: 5, armor: 0, alive: true, blooding: true});
  assert.equal(whackResult.deaths, 1);
  await page(battlePage);
  console.log('PASS  terrain and whack self-damage bypass armor and settle death once');
}

withBrowser(smoke).catch(error => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
