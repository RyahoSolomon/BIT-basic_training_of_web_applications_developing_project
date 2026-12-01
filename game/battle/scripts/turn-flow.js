// 行动按“玩家操作 / 电脑执行 → 确认 → 等待 → 下一单位”推进。
// 每次行动和等待任务都有标识，旧按钮与已取消的计时器不能推进新行动。
const battle_turn_flow = {
    id: 0, actor: null, phase: 'ready', timer: null, waitId: 0,
    waitUntil: 0, remainingWait: 0, pauseReasons: new Set(),
    get suspended() { return this.pauseReasons.size > 0; },
    completed: new Set(), moved: new Set(),
};
const TURN_DELAY_MS = 300;

function can_player_act() {
    return !battle_turn_flow.suspended && battle_turn_flow.phase === 'player' &&
        battle_turn_flow.actor === battleRoster.all.get(current_act_unit) && battle_turn_flow.actor.is_alive &&
        !has_unit_acted(battle_turn_flow.actor) && !document.querySelector('dialog:modal');
}

function has_unit_acted(unit) {
    return battle_turn_flow.completed.has(unit);
}

function can_select_player_unit(id) {
    const unit = battleRoster.all.get(id);
    return can_player_act() && !!unit && unit.is_alive && unit.commander_type === 'player' &&
        !has_unit_acted(unit);
}

function select_player_unit(id) {
    if (!can_select_player_unit(id) || id === current_act_unit) return false;
    current_act_unit = id;
    start_turn();
    return true;
}

function select_player_unit_at(x, y) {
    return select_player_unit(living_unit_at(x, y)?.uuid);
}

function clear_turn_controls() {
    selected_operation = '';
    reset_mask();
    render_operation_buttons([]);
    document.getElementById('selected_box').innerHTML = '';
    clear_operation_hover_mask();
}

function start_turn() {
    const flow = battle_turn_flow;
    if (flow.suspended || flow.phase === 'waiting' || flow.phase === 'ended') return;
    const actor = battleRoster.all.get(current_act_unit);
    if (!actor || !actor.is_alive || has_unit_acted(actor)) return;
    // 重复开始不能重置玩家移动次数，也不能让同一电脑单位再攻击一次。
    if (flow.phase !== 'ready' && flow.actor === actor) return;
    flow.id++;
    flow.actor = actor;
    flow.phase = actor.commander_type === 'player' ? 'player' : 'computer';
    clear_turn_controls();
    load_annoucement();
    units_display_update();
    load_items();
    if (flow.phase === 'player') {
        // 移动次数属于角色；切换头像不会恢复移动，也不会结束其他角色的行动。
        have_moved = flow.moved.has(actor);
        selected_box_update();
        actor.commander.initial_UI(current_act_unit);
    } else {
        computer_operate();
    }
}

function begin_computer_action() {
    const flow = battle_turn_flow;
    if (flow.suspended || flow.phase !== 'computer' || flow.actor !== battleRoster.all.get(current_act_unit)) return false;
    flow.phase = 'acting';
    return true;
}

function initial_confirm() {
    const flow = battle_turn_flow;
    if (flow.phase !== 'acting') return;
    flow.phase = 'confirmation';
    const turnId = flow.id;
    const button = create_operation_button(0, "enemy-action-confirm",
        "确认电脑角色行动\n确认电脑角色行动后，点击此按钮以继续。",
        () => confirm(turnId));
    render_operation_buttons([button]);
}

function confirm(turnId) {
    const flow = battle_turn_flow;
    if (flow.suspended || flow.phase !== 'confirmation' || flow.id !== turnId) return;
    finish_current_turn();
}

function end_turn() {
    if (battle_turn_flow.suspended || !['ready', 'player'].includes(battle_turn_flow.phase)) return;
    finish_current_turn();
}

function finish_current_turn() {
    // 已执行的攻击即使触发成就也要完成结算，弹层只推迟下一位行动。
    if (settle_battle()) return;
    battle_turn_flow.completed.add(battleRoster.all.get(current_act_unit));
    battle_turn_flow.phase = 'waiting';
    clear_turn_controls();
    units_display_update();
    load_items();
    load_annoucement();
    schedule_next_turn();
}

function cancel_turn_wait() {
    const flow = battle_turn_flow;
    flow.waitId++;
    if (flow.timer !== null) clearTimeout(flow.timer);
    flow.timer = null;
}

function schedule_next_turn(delay = TURN_DELAY_MS) {
    const flow = battle_turn_flow;
    cancel_turn_wait();
    if (flow.suspended) {
        flow.remainingWait = delay;
        return;
    }
    const waitId = flow.waitId;
    const turnId = flow.id;
    flow.waitUntil = performance.now() + delay;
    flow.timer = setTimeout(function () {
        if (flow.waitId !== waitId || flow.id !== turnId || flow.suspended || flow.phase !== 'waiting') return;
        flow.timer = null;
        if (settle_battle()) return;
        let next = next_pending_unit();
        if (next === -1) {
            if (end_round()) return;
            flow.completed.clear();
            flow.moved.clear();
            next = next_pending_unit();
        }
        if (next === -1) return;
        current_act_unit = next;
        flow.phase = 'ready';
        start_turn();
    }, delay);
}

function next_pending_unit() {
    for (const unit of battleRoster.field) {
        if (!has_unit_acted(unit)) return unit.uuid;
    }
    return -1;
}

function stop_turn_flow() {
    cancel_turn_wait();
    battle_turn_flow.id++;
    battle_turn_flow.phase = 'ended';
    clear_turn_controls();
}

function set_turn_paused(reason, paused) {
    const flow = battle_turn_flow;
    const wasSuspended = flow.suspended;
    if (paused) flow.pauseReasons.add(reason);
    else flow.pauseReasons.delete(reason);
    // 只在首次暂停和最后一次恢复时处理计时器。保留选格、行动角色和电脑确认按钮。
    if (flow.suspended === wasSuspended) return;
    if (!flow.suspended && flow.phase === 'ready') {
        // 轮末道具可能在确定下一位行动者之前打开剧情。
        start_turn();
        return;
    }
    if (flow.phase !== 'waiting') return;
    if (flow.suspended) {
        flow.remainingWait = Math.max(0, flow.waitUntil - performance.now());
        cancel_turn_wait();
    } else {
        schedule_next_turn(flow.remainingWait);
    }
}

function set_mission_turn_paused(paused) {
    set_turn_paused('mission', paused);
}

function open_battle_overlay(dialog) {
    dialog.oncancel = event => event.preventDefault();
    set_turn_paused(dialog.id, true);
    dialog.showModal();
}

function close_battle_overlay(dialog) {
    if (!dialog.open) return;
    dialog.close();
    dialog.replaceChildren();
    set_turn_paused(dialog.id, false);
    if (document.activeElement === document.body && !document.querySelector('dialog:modal')) {
        document.querySelector('#operation_hover_initial_mask button:enabled')?.focus();
    }
}

window.addEventListener('pagehide', () => set_turn_paused('page', true));
window.addEventListener('pageshow', () => set_turn_paused('page', false));
