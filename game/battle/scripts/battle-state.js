// 名单保留整场战斗的参战者。在场集合按入场顺序遍历，阵亡仅退出此集合。
class BattleRoster {
    #nextId = 0;
    all = new Map();
    field = new Set();

    constructor(units = []) {
        for (const unit of units) this.add(unit);
    }

    add(unit) {
        Object.defineProperty(unit, 'uuid', {value: this.#nextId++, enumerable: true});
        this.all.set(unit.uuid, unit);
        if (unit.is_alive) this.field.add(unit);
        return unit;
    }

    recordDeath(unit) {
        unit.is_alive = false;
        this.field.delete(unit);
    }
}

function read_battle_state() {
    return {units: Array.from(battleRoster.all.values()), spiritCount: spirit_count, achievements};
}

function battle_player_progress() {
    return Array.from(battleRoster.all.values())
        .filter(unit => unit.commander_type === 'player')
        .map(({name, level, exp}) => ({name, level, exp}));
}

function read_field_state() {
    return {map, units: Array.from(battleRoster.field)};
}

function apply_battle_result(result) {
    for (const next of result.state.units) {
        const unit = battleRoster.all.get(next.uuid);
        if (unit === next) continue;
        const {uuid, ...changes} = next;
        Object.assign(unit, changes);
        if (!unit.is_alive) battleRoster.recordDeath(unit);
    }
    spirit_count = result.state.spiritCount;
    Object.assign(achievements, result.state.achievements);

    result.events.forEach(function (event) {
        if (event.type === 'unit-died') {
            var unit = battleRoster.all.get(event.unitId);
            if (unit.side === 0) {
                announcement_list.push('[第' + round + '回合]' + unit.name_cn + '在战场上陨落了');
                load_annoucement();
            }
        } else if (event.type === 'achievement-unlocked') {
            if (!battle_save_is_current()) return;
            achievement_popup(ACHIEVEMENT_IDS[event.key]);
            localStorage.setItem(username + 'achievement', JSON.stringify(achievements));
            if (event.key === 'ach7') {
                current_info = GameProgress.saveBattleExperience(current_info, battle_player_progress());
            }
        }
    });
}

function apply_battle_damage(target, amount, sourceId, options = {}) {
    var result = BattleRules.resolveDamage(read_battle_state(), {
        targetId: target.uuid, amount: amount, sourceId: sourceId,
        ignoreArmor: options.ignoreArmor === true,
    });
    apply_battle_result(result);
    return result.died;
}

function level_up(id, experience = 0) {
    apply_battle_result(BattleRules.gainExperience(read_battle_state(), id, experience));
}
