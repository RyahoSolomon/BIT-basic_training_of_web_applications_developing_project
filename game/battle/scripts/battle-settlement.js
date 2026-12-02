// 两种回合入口共用终局流程；一旦接管，等待提示确认，不再推进战斗。
let battle_settlement_started = false;

function read_battle_outcome_state() {
    return {
        level: level, round: round, units: Array.from(battleRoster.all.values()), spiritCount: spirit_count,
        achievements: achievements, perfectLevels: current_info.perfect_level_complete,
    };
}

function check_game() {
    const result = BattleOutcomeRules.evaluate(read_battle_outcome_state());
    return { ongoing: 0, win: 1, lose: 2 }[result.outcome];
}

function settle_battle() {
    if (battle_settlement_started) return true;
    const result = BattleOutcomeRules.evaluate(read_battle_outcome_state());
    if (result.outcome === 'ongoing') return false;
    finish_battle(result);
    return true;
}

function win() {
    finish_battle({ outcome: 'win' });
}

function lose() {
    finish_battle({ outcome: 'lose' });
}

function show_battle_result(outcome) {
    const chapter = level === 5 ? 'extra' : level + 1;
    location.href = `results/level-${chapter}/${outcome}.html`;
}

function show_battle_save_dialog(message, label, onConfirm) {
    const dialog = document.getElementById('battle-save-error');
    document.getElementById('battle-save-message').textContent = message;
    dialog.oncancel = event => event.preventDefault();
    const button = dialog.querySelector('button');
    button.textContent = label;
    button.onclick = () => {
        button.onclick = null;
        dialog.close();
        onConfirm();
    };
    dialog.showModal();
}

function battle_save_is_current() {
    if (GameProgress.isBattleCurrent()) return true;
    battle_settlement_started = true;
    stop_turn_flow();
    show_battle_save_dialog('当前存档已更换，本场战斗已结束。', '返回主菜单', () => {
        location.href = '../pages/menu.html';
    });
    return false;
}

function finish_battle(result) {
    if (battle_settlement_started) return;
    battle_settlement_started = true;
    // 取消尚未执行的回合推进，同时关闭战场操作入口。
    stop_turn_flow();

    units_display_update();
    load_items();

    const settlement = {
        outcome: result.outcome,
        current: {
            level,
            hidden_clue_god: current_info.hidden_clue_god,
            hidden_clue_poison: current_info.hidden_clue_poison,
            perfect_level_complete: result.perfectLevels ?? current_info.perfect_level_complete,
        },
        players: battle_player_progress(),
        achievementKeys: result.achievementKeys,
    };
    function saveResult() {
        let committed;
        try {
            committed = GameProgress.commitBattleResult(settlement);
        } catch (error) {
            if (error.code === 'BATTLE_REPLACED') battle_save_is_current();
            else show_battle_save_dialog('战斗进度保存失败。' + error.message, '重试保存', saveResult);
            return;
        }
        current_info = committed.save.progress.current;
        for (const key of committed.unlocked) {
            achievements[key] = true;
            achievement_popup(ACHIEVEMENT_IDS[key]);
        }
        after_achievement_popups(() => { if (battle_save_is_current()) show_battle_result(result.outcome); });
    }
    saveResult();
}
