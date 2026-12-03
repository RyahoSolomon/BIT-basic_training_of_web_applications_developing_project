// 纯战斗规则：只读取传入状态，返回新状态和事件，不访问页面、全局战局或浏览器存储。
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory(require('../../shared/scripts/experience.js'));
    } else root.BattleRules = factory(root.GameExperience);
})(typeof window === 'undefined' ? globalThis : window, function (experience) {
    'use strict';

    const EXPERIENCE_THRESHOLDS = experience.thresholds;
    const REINFORCE_ROUNDS = 3;

    function reinforceRange(unit) {
        return unit.max_range + 2;
    }

    function reinforcementForRounds(unit, rounds) {
        const wasActive = unit.reinforce > 0;
        const isActive = rounds > 0;
        if (wasActive === isActive) return { reinforce: rounds };
        const change = isActive ? 1 : -1;
        return { reinforce: rounds, attack: unit.attack + change, speed: unit.speed + change };
    }

    function applyReinforcement(unit) {
        return {
            ...reinforcementForRounds(unit, REINFORCE_ROUNDS),
            armor: unit.max_armor,
            health: Math.min(unit.health + 2, unit.max_health),
            blooding: false,
            poison: false,
        };
    }

    function tickReinforcement(unit) {
        return reinforcementForRounds(unit, Math.max(0, unit.reinforce - 1));
    }

    function unitIndex(state, id) {
        const index = state.units.findIndex(unit => unit.uuid === id);
        if (index < 0) throw new RangeError('Unknown battle unit');
        return index;
    }

    function requireAmount(amount) {
        if (!Number.isFinite(amount) || amount < 0) throw new RangeError('Invalid battle amount');
    }

    function copyState(state) {
        return { ...state, units: state.units.slice(), achievements: { ...state.achievements } };
    }

    function unlock(state, key, events) {
        if (!state.achievements[key]) {
            state.achievements[key] = true;
            events.push({ type: 'achievement-unlocked', key });
        }
    }

    function addExperience(state, index, amount, events) {
        const unit = { ...state.units[index] };
        unit.exp += amount;
        // 保留原有数值规则：经验严格超过阈值时升一级，每次结算至多升一级。
        const threshold = EXPERIENCE_THRESHOLDS[unit.level - 1];
        if (threshold !== undefined && unit.exp > threshold) {
            unit.exp -= threshold;
            unit.level++;
        }
        state.units[index] = unit;
        const players = state.units.filter(candidate => candidate.commander_type === 'player');
        if (players.length > 0 && players.every(candidate => candidate.level >= 6)) {
            unlock(state, 'ach7', events);
        }
    }

    function gainExperience(state, unitId, amount) {
        const index = unitIndex(state, unitId);
        requireAmount(amount);
        const next = copyState(state);
        const events = [];
        addExperience(next, index, amount, events);
        return { state: next, events };
    }

    function resolveDamage(state, { targetId, amount, sourceId = null, ignoreArmor = false }) {
        const index = unitIndex(state, targetId);
        const target = state.units[index];
        requireAmount(amount);
        const sourceIndex = sourceId == null ? -1 : unitIndex(state, sourceId);
        const source = state.units[sourceIndex];
        // 已死亡单位不再结算伤害，也不重复发放经验、计数或死亡事件。
        if (!target.is_alive) return { state, events: [], died: false };

        const next = copyState(state);
        const events = [];
        const absorbed = ignoreArmor ? 0 : Math.min(target.armor, amount);
        const unit = {
            ...target,
            armor: target.armor - absorbed,
            health: Math.max(0, target.health - (amount - absorbed)),
        };
        next.units[index] = unit;
        if (unit.health > 0) return { state: next, events, died: false };

        unit.is_alive = false;
        events.push({ type: 'unit-died', unitId: targetId });
        if (unit.name === 'spirit') next.spiritCount++;

        if (source && unit.side === 1 && unit.side !== source.side && source.commander_type === 'player') {
            addExperience(next, sourceIndex, unit.exp, events);
            next.units.forEach((ally, allyIndex) => {
                if (allyIndex !== sourceIndex && ally.commander_type === 'player' && ally.is_alive) {
                    addExperience(next, allyIndex, Math.floor(unit.exp / 4), events);
                }
            });
        }

        if (unit.side === 0 && unit.commander_type === 'player' && unit.name === 'yedai' &&
            source && source.commander_type === 'player' && ['user', 'yuanlan'].includes(source.name)) {
            unlock(next, 'ach3', events);
        }
        return { state: next, events, died: true };
    }

    return {
        EXPERIENCE_THRESHOLDS, REINFORCE_ROUNDS, reinforceRange, applyReinforcement, tickReinforcement,
        resolveDamage, gainExperience,
    };
});
