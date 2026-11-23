function click_block(i,j)
{
  if(!can_player_act()) return;
  //console.log("点击("+i+','+j+')');
  if(selected_operation == '')
  {
    return;
  }
  if(selected_operation == 'move')
  {
    move_selected_unit(i, j);
    return;
  }
  if(selected_operation == 'attack')
  {
    //console.log("lalala");
    const target = living_unit_at(i, j);
    if (target) {
      target.get_hurt(battleRoster.all.get(current_act_unit).attack, current_act_unit);
      selected_operation = "";
      units_display_update();
      load_items();
      reset_mask();
      document.getElementById("operation_hover_initial_mask").innerHTML = '';
      clear_operation_hover_mask();
      end_turn();
      return;
    }
  }
}

function move_selected_unit(x, y)
{
  if(!can_player_act()) return;
  if(have_moved) return;
  const destinations = MovementRules.findReachableCells(read_field_state(), current_act_unit);
  if(!destinations.some(cell => cell.x === x && cell.y === y)) return;

  const unit = battleRoster.all.get(current_act_unit);
  unit.x = x;
  unit.y = y;
  have_moved = true;
  battle_turn_flow.moved.add(unit);
  selected_operation = "";
  units_display_update();
  load_items();
  document.getElementById("operation_hover_initial_mask").innerHTML = '';
  clear_operation_hover_mask();
  unit.commander.initial_UI(current_act_unit);
  selected_box_update();
  reset_mask();
}

function place_trap_on(cx, cy, attack)
{
  if(!can_player_act()) return;
  const actor = battleRoster.all.get(current_act_unit);
  let temp = new Trap(attack, current_act_unit);
  temp.x = cx;
  temp.y = cy;
  items.push(temp);
  actor.current_cooldown[0] = actor.cooldown[0];
  units_display_update();
  reset_mask();
  load_items();
  clear_operation_hover_mask();
  end_turn();
}

function use_ice_storm(cx, cy, damage)
{
  if(!can_player_act()) return;
  const actor = battleRoster.all.get(current_act_unit);
  for (let x = cx - 2; x <= cx + 2; x++) {
    for (let y = cy - 2; y <= cy + 2; y++) {
      for (const target of battleRoster.field) {
        if (target.x === x && target.y === y) target.get_hurt(damage, current_act_unit);
      }
    }
  }
  actor.current_cooldown[0] = actor.cooldown[0];
  units_display_update();
  reset_mask();
  load_items();
  clear_operation_hover_mask();
  end_turn();
}

function whack(cx, cy, damage)
{
  if(!can_player_act()) return;
  const actor = battleRoster.all.get(current_act_unit);
  const target = living_unit_at(cx, cy);
  if (target) {
    actor.get_hurt(2, null, { ignoreArmor: true });
    target.armor -= Math.floor(target.armor / 2);
    target.blooding = true;
    target.get_hurt(damage, current_act_unit);
    selected_operation = "";
    actor.current_cooldown[1] = actor.cooldown[1];
    units_display_update();
    load_items();
    reset_mask();
    document.getElementById("operation_hover_initial_mask").innerHTML = '';
    clear_operation_hover_mask();
    end_turn();
    return;
  }
}

function poison_cloud(cx, cy, damage)
{
  if(!can_player_act()) return;
  const actor = battleRoster.all.get(current_act_unit);
  for (const target of battleRoster.field) {
    if (manhattan_distance_cal(cx, cy, target.x, target.y) <= 2) target.poison += 4;
  }
  actor.current_cooldown[1] = actor.cooldown[1];
  units_display_update();
  reset_mask();
  load_items();
  clear_operation_hover_mask();
  end_turn();
}

function reinforce(targetId)
{
  if(!can_player_act()) return;
  const actor = battleRoster.all.get(current_act_unit);
  const target = battleRoster.all.get(targetId);
  if (!battleRoster.field.has(target)) return;
  target.armor = target.max_armor;
  target.blooding = false;
  target.poison = false;
  target.health += 2;
  if(target.health > target.max_health)
  {
    target.health = target.max_health;
  }
  if(target.reinforce === 0)
  {
    target.attack += 1;
    target.speed += 1;
  }
  target.reinforce = BattleRules.REINFORCE_ROUNDS;
  selected_operation = "";
  actor.current_cooldown[1] = actor.cooldown[1];
  units_display_update();
  load_items();
  reset_mask();
  document.getElementById("operation_hover_initial_mask").innerHTML = '';
  clear_operation_hover_mask();
  end_turn();
}
