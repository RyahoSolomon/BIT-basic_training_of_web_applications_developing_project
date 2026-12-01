function* basic_attack_cells(unit, fromX, fromY)
{
  for(let x = 0; x < height; x++)
  {
    for(let y = 0; y < width; y++)
    {
      const distance = manhattan_distance_cal(fromX, fromY, x, y);
      if(distance < unit.min_range || distance > unit.max_range) continue;
      // 移动预览时，行动角色按预定落点计算占位。
      const occupied = distance === 0 || Boolean(living_unit_at(x, y, unit));
      yield { x, y, occupied };
    }
  }
}

function set_target_operation(skill)
{
  selected_operation = skill;
  reset_mask();
  clear_operation_hover_mask();
  for(const button of document.querySelectorAll('#operation_hover_initial_mask [aria-pressed]'))
    button.setAttribute('aria-pressed', String(button.dataset.skill === skill));
}

function cancel_target_selection()
{
  if(!selected_operation || !can_player_act()) return false;
  set_target_operation('');
  return true;
}

document.addEventListener('keydown', event => {
  if(event.key === 'Escape' && !event.repeat && !event.isComposing && !event.defaultPrevented &&
     cancel_target_selection()) event.preventDefault();
});

function selected_attack(id)
{
  if(!can_player_act()) return;
  const unit = battleRoster.all.get(id);
  set_target_operation("attack");
  let mask_innerhtml = '';
  for(const {x, y, occupied} of basic_attack_cells(unit, unit.x, unit.y))
  {
    const action = occupied ? `class="mask_img clickable_mask" onclick="click_block(${x},${y})"` : 'class="mask_img"';
    mask_innerhtml += `<img src="assets/images/mask/${occupied ? 'can-attack' : 'touchable'}.png"
      id="${x}_${y}" ${action} onmouseenter="load_hover_mask(${x},${y})"
      onmouseleave="delete_hover_mask(${x},${y})"
      title="在攻击范围内\n${occupied ? '攻击此单位' : '无法发动攻击:此单元格上无单位'}">`;
  }
  document.getElementById("mask").innerHTML = mask_innerhtml;
  load_mask();
}

function selected_move(id)
{
  if(!can_player_act()) return;
  set_target_operation("move");
  const destinations = MovementRules.findReachableCells(read_field_state(), id);
  document.getElementById("mask").innerHTML = destinations.map(create_move_mask).join('') +
    '<div id="move_attack_preview" aria-hidden="true"></div>';
  load_mask();
}

function create_move_mask(cell)
{
  const { x, y } = cell;
  return `<img src="assets/images/mask/can-move-on.png" id="${x}_${y}"
    onclick="click_block(${x},${y})" class="mask_img clickable_mask"
    onmouseenter="show_move_attack_preview(${x},${y})" onmouseleave="clear_move_attack_preview()"
    title="移动到(${y + 1},${x + 1})">`;
}

function selected_defend()
{
  if(!can_player_act()) return;
  set_target_operation("");
  const unit = battleRoster.all.get(current_act_unit);
  if(unit.defending)
  {
    unit.defending = false;
    unit.max_armor -= unit.shieldArmorBonus;
    unit.shieldArmorBonus = 0;
    if(unit.armor > unit.max_armor)
    {
      unit.armor = unit.max_armor;
    }
    unit.speed += 1;
    unit.attack += 1;
    units_display_update();
    load_items();
    unit.commander.initial_UI(current_act_unit);
  }
  else
  {
    unit.defending = true;
    unit.shieldArmorBonus = unit.level >= 6 ? 6 : 4;
    unit.max_armor += unit.shieldArmorBonus;
    unit.armor = unit.max_armor;
    unit.speed -= 1;
    unit.attack -= 1;
    units_display_update();
    load_items();
    document.getElementById("selected_box").innerHTML = '';
    clear_operation_hover_mask();
    end_turn();
  }
}

function selected_trap()
{
  if(!can_player_act()) return;
  const unit = battleRoster.all.get(current_act_unit);
  set_target_operation("trap");
  let skill_attack = unit.attack;
  let mask_innerhtml = '';
  let skill_range = parseInt(unit.max_range);
  if(unit.level >= 6)
  {
    skill_range += 1;
    skill_attack += 2;
  }
  for(let i = 0; i < height; i++)
  {
    for(let j = 0; j < width; j++)
    {
      let distance = manhattan_distance_cal(i,j,unit.x,unit.y);
      if(distance <= skill_range)
      {
        if(is_unit_on(i,j))
        {
          continue;
        }
        if(is_item_on(i,j))
        {
          continue;
        }
        mask_innerhtml += '<img src = "assets/images/mask/can-place-item-on.png" id = "' + i + '_' + j + '" onclick = "place_trap_on(' + i + ',' + j + ',' + skill_attack + ')" class = "mask_img clickable_mask" onmouseenter = "load_hover_mask(' + i + ',' + j + ')" onmouseleave = "delete_hover_mask(' + i + ',' + j + ')" title = "在此处布置捕兽夹陷阱">';
      }
    }
  }
  document.getElementById("mask").innerHTML = mask_innerhtml;
  load_mask();
}

function selected_ice_storm()
{
  if(!can_player_act()) return;
  const unit = battleRoster.all.get(current_act_unit);
  set_target_operation("ice_storm");
  let mask_innerhtml = '';
  let skill_range = unit.max_range + 3;
  let skill_attack = unit.attack - 1;
  if(unit.level >= 6)
  {
    skill_range += 1;
    skill_attack += 1;
  }
  for(let i = 0; i < height; i++)
  {
    for(let j = 0; j < width; j++)
    {
      //console.log("当前搜寻:" + i + "," + j);
      let distance = manhattan_distance_cal(i,j,unit.x,unit.y);
      //console.log("当前位置:" + i + "," + j);
      if(distance <= skill_range)
      {
        //console.log("可行");
        mask_innerhtml += '<img src = "assets/images/mask/skill-range-mask.png" id = "' + i + '_' + j + '" onclick = "use_ice_storm(' + i + ',' + j + ',' + skill_attack + ')" class = "mask_img clickable_mask" onmouseenter = "load_magic_storm_hover_mask(' + i + ',' + j + ')" onmouseleave = "delete_hover_mask(' + i + ',' + j + ')" title = "以此单元格为中心释放魔法风暴">';
      }
    }
  }
  document.getElementById("mask").innerHTML = mask_innerhtml;
  load_mask();
}

function selected_whack()
{
  if(!can_player_act()) return;
  const unit = battleRoster.all.get(current_act_unit);
  set_target_operation("whack");
  let mask_innerhtml = '';
  for(let i = 0; i < height; i++)
  {
    for(let j = 0; j < width; j++)
    {
      let distance = manhattan_distance_cal(i,j,unit.x,unit.y);
      if(distance >= unit.min_range && distance <= unit.max_range)
      {
        const target = living_unit_at(i, j);
        if (target) {
          mask_innerhtml += '<img src = "assets/images/mask/can-attack.png" id = "' + i + '_' + j + '" onclick = "whack(' + i + ',' + j + ',' + (unit.attack + 2) + ')" class = "mask_img clickable_mask" onmouseenter = "load_hover_mask(' + i + ',' + j + ')" onmouseleave = "delete_hover_mask(' + i + ',' + j + ')" title = "在攻击范围内\n对此单位发动向死则生">';
        } else {
          mask_innerhtml += '<img src = "assets/images/mask/whack-range-mask.png" id ="' + i + '_' + j + '" class = "mask_img" onmouseenter = "load_hover_mask(' + i + ',' + j + ')" onmouseleave = "delete_hover_mask(' + i + ',' + j + ')" title = "在攻击范围内\n无法发动攻击:此单元格上无可攻击单位">';
        }
      }
    }
  }
  document.getElementById("mask").innerHTML = mask_innerhtml;
  load_mask();
}

function selected_poison()
{
  if(!can_player_act()) return;
  const unit = battleRoster.all.get(current_act_unit);
  set_target_operation("poison");
  let mask_innerhtml = '';
  let skill_range = unit.max_range;
  for(let i = 0; i < height; i++)
  {
    for(let j = 0; j < width; j++)
    {
      //console.log("当前搜寻:" + i + "," + j);
      let distance = manhattan_distance_cal(i,j,unit.x,unit.y);
      if(distance <= skill_range)
      {
        //console.log("可行");
        mask_innerhtml += '<img src = "assets/images/mask/touchable.png" id = "' + i + '_' + j + '" onclick = "poison_cloud(' + i + ',' + j + ',' + (unit.attack - 1) + ')" class = "mask_img clickable_mask" onmouseenter = "load_poison_hover_mask(' + i + ',' + j + ')" onmouseleave = "delete_hover_mask(' + i + ',' + j + ')" title = "以此单元格为中心释放秘法毒云">';
      }
    }
  }
  document.getElementById("mask").innerHTML = mask_innerhtml;
  load_mask();
}

function selected_buff()
{
  if(!can_player_act()) return;
  const unit = battleRoster.all.get(current_act_unit);
  set_target_operation("buff");
  let mask_innerhtml = '';
  for(let i = 0; i < height; i++)
  {
    for(let j = 0; j < width; j++)
    {
      let distance = manhattan_distance_cal(i, j, unit.x, unit.y);
      if(distance <= BattleRules.reinforceRange(unit))
      {
        const target = living_unit_at(i, j);
        if (target && target.side === unit.side) {
          mask_innerhtml += '<img src = "assets/images/mask/can-get-reinforce.png" id = "' + i + '_' + j + '" onclick = "reinforce(' + target.uuid + ')" class = "mask_img clickable_mask" onmouseenter = "load_hover_mask(' + i + ',' + j + ')" onmouseleave = "delete_hover_mask(' + i + ',' + j + ')" title = "在施法范围内\n对此单位释放昆仑护体仙术">';
        } else {
          mask_innerhtml += '<img src = "assets/images/mask/touchable.png" id ="' + i + '_' + j + '" class = "mask_img" onmouseenter = "load_hover_mask(' + i + ',' + j + ')" onmouseleave = "delete_hover_mask(' + i + ',' + j + ')" title = "在施法范围内\n无法释放昆仑护体仙术:此单元格上没有友方单位">';
        }
      }
    }
  }
  document.getElementById("mask").innerHTML = mask_innerhtml;
  load_mask();
}

function selected_skip()
{
  if(!can_player_act()) return;
  document.getElementById("selected_box").innerHTML = '';
  clear_operation_hover_mask();
  end_turn();
}