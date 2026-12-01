// 每个参战单位关联一组显示节点。
const unit_display_views = new Map();
const unit_display_parts = [
  { name: 'unit', tag: 'img', x: 0, y: 0, className: 'unit' },
  { name: 'health', tag: 'img', x: 4, y: 4, source: 'assets/images/unit/heart.png' },
  { name: 'health_text', tag: 'a', x: 13, y: 4, smallText: true },
  { name: 'armor', tag: 'img', x: 32, y: 4, source: 'assets/images/unit/armor.png' },
  { name: 'armor_text', tag: 'a', x: 41, y: 4, smallText: true },
  { name: 'defending', tag: 'img', x: 0, y: 16, source: 'assets/images/state/defending.png' },
  { name: 'blooding', tag: 'img', x: 0, y: 32, source: 'assets/images/state/blooding.png' },
  { name: 'poison', tag: 'img', x: 48, y: 16, source: 'assets/images/state/poison.png' },
  { name: 'poison_info', tag: 'a', x: 54, y: 18, className: 'poison_info' },
  { name: 'reinforce', tag: 'img', x: 48, y: 32, source: 'assets/images/state/reinforce.png' },
  { name: 'reinforce_info', tag: 'a', x: 54, y: 34, className: 'reinforce_info' },
  { name: 'exp_icon', tag: 'img', x: 0, y: 48, source: 'assets/images/unit/exp.png' },
  { name: 'level_info', tag: 'a', x: 16, y: 48, className: 'level_info' },
  { name: 'exp_info', tag: 'a', x: 16, y: 56, className: 'level_info' },
];

function create_unit_display_view(container)
{
  const nodes = {};
  const fragment = document.createDocumentFragment();
  for(const part of unit_display_parts)
  {
    const node = document.createElement(part.tag);
    node.style.position = 'absolute';
    if(part.source) node.src = part.source;
    if(part.className) node.className = part.className;
    if(part.smallText)
    {
      node.style.fontSize = '8px';
      node.style.color = 'white';
    }
    nodes[part.name] = node;
    fragment.appendChild(node);
  }
  container.appendChild(fragment);
  return { nodes };
}

function set_unit_display_text(node, text)
{
  // 数值未变时也保留原有文字节点，不反复清空并创建它的子节点。
  if(node.textContent !== text) node.textContent = text;
}

function update_unit_display_view(view, unit, id)
{
  if(view.id !== id)
  {
    for(const part of unit_display_parts) view.nodes[part.name].id = part.name + '_' + id;
    view.id = id;
  }
  if(view.x !== unit.x || view.y !== unit.y)
  {
    for(const part of unit_display_parts)
    {
      const node = view.nodes[part.name];
      node.style.left = unit.y * 64 + part.x + 'px';
      node.style.top = unit.x * 64 - 720 + part.y + 'px';
    }
    view.x = unit.x;
    view.y = unit.y;
  }

  const nodes = view.nodes;
  if(nodes.unit.getAttribute('src') !== unit.icon) nodes.unit.src = unit.icon;
  set_unit_display_text(nodes.health_text, unit.health + '/' + unit.max_health);
  set_unit_display_text(nodes.armor_text, unit.armor + '/' + unit.max_armor);
  nodes.defending.hidden = !unit.defending;
  nodes.blooding.hidden = !unit.blooding;
  nodes.poison.hidden = nodes.poison_info.hidden = !(unit.poison > 0);
  nodes.reinforce.hidden = nodes.reinforce_info.hidden = !(unit.reinforce > 0);
  set_unit_display_text(nodes.poison_info, String(unit.poison));
  set_unit_display_text(nodes.reinforce_info, String(unit.reinforce));

  const player = unit.commander_type === 'player';
  nodes.unit.classList.toggle('unit-acted', player && has_unit_acted(unit));
  nodes.exp_icon.hidden = nodes.level_info.hidden = nodes.exp_info.hidden = !player;
  if(player)
  {
    set_unit_display_text(nodes.level_info, 'level:' + unit.level);
    const experience = unit.level === 6 ? '已满级' : unit.exp + '/' + exp_threshold[unit.level - 1];
    set_unit_display_text(nodes.exp_info, 'exp:' + experience);
  }
}

function get_unit_hover_info(unit)
{
  return '\n\n' + unit.name_cn + '\n阵营:' + (unit.side === 1 ? '敌方' : '友方') +
    '\n攻击力:' + unit.attack + ' 移动速度:' + unit.speed +
    '\n最大攻击距离:' + unit.max_range + ' 最小攻击距离:' + unit.min_range +
    '\n生命值' + unit.health + '/' + unit.max_health + ' 护甲值:' + unit.armor + '/' + unit.max_armor +
    '\n举盾:' + (unit.defending ? '是' : '否') + ' 流血:' + (unit.blooding ? '是' : '否') +
    '\n中毒层数:' + unit.poison + ' 昆仑护体仙术层数:' + unit.reinforce;
}

function update_unit_hover_cell(x, y, occupants)
{
  // 弹层关闭后再次悬浮时重读操作状态，避免沿用弹层打开时的提示与鼠标样式。
  if(!occupants)
  {
    occupants = [];
    for (const unit of battleRoster.field) {
      if (unit.x === x && unit.y === y) occupants.push(unit.uuid);
    }
  }
  let text = get_block_info(map[x][y]);
  let selectable = false;
  for(const id of occupants)
  {
    const unit = battleRoster.all.get(id);
    text += get_unit_hover_info(unit);
    if(unit.side === 1) text += '\n黄色为可移动落点，红色为移动范围外可普攻的格子';
    if(unit.commander_type === 'player')
    {
      const canSelect = can_select_player_unit(id);
      const current = id === current_act_unit && can_player_act();
      const status = has_unit_acted(unit) ? '本轮已行动' :
        current ? '当前行动' : canSelect ? '点击头像切换行动角色' : '等待行动';
      text += '\n' + status;
      selectable = canSelect && !current;
    }
  }
  const mask = document.getElementById('hover_initial_mask_' + x + '_' + y);
  if(mask.title !== text) mask.title = text;
  mask.classList.toggle('selectable-unit', selectable);
}

function units_display_update()
{
  const container = document.getElementById('units');
  for(const [unit, view] of unit_display_views)
  {
    if(!battleRoster.field.has(unit))
    {
      for(const node of Object.values(view.nodes)) node.remove();
      unit_display_views.delete(unit);
    }
  }

  const occupants = map.map(row => row.map(() => []));
  for (const unit of battleRoster.field) {
    const id = unit.uuid;
    let view = unit_display_views.get(unit);
    if(!view)
    {
      view = create_unit_display_view(container);
      unit_display_views.set(unit, view);
    }
    update_unit_display_view(view, unit, id);
    occupants[unit.x][unit.y].push(id);
  }
  for(let x = 0; x < height; x++)
  {
    for(let y = 0; y < width; y++)
    {
      update_unit_hover_cell(x, y, occupants[x][y]);
    }
  }
  const preview = document.getElementById('enemy_range_preview');
  if(preview)
  {
    preview.remove();
    show_enemy_range_preview(Number(preview.dataset.x), Number(preview.dataset.y));
  }
}

function place_battle_unit(unit, x, y)
{
  Object.assign(unit, {x, y});
  return battleRoster.add(unit);
}

function initial_units(level)
{
  switch(level)
  {
    case 0:
      {
        place_battle_unit(new Protagonist(), 4, 1);
        place_battle_unit(new YuanLan(), 3, 0);
        place_battle_unit(new YeDai(), 5, 0);
        place_battle_unit(new Goblin(), 4, 16);
        place_battle_unit(new Ghoul(), 4, 14);
        place_battle_unit(new Ghoul(), 3, 15);
        place_battle_unit(new Ghoul(), 7, 14);
        place_battle_unit(new Goblin(), 8, 16);
        place_battle_unit(new Ghoul(), 8, 13);
        place_battle_unit(new Goblin(), 1, 16);
        break;
      }
    case 1:
      {
        place_battle_unit(new Protagonist(), 5, 16);
        place_battle_unit(new YuanLan(), 6, 17);
        place_battle_unit(new YeDai(), 4, 18);
        place_battle_unit(new FaySupervision(), 3, 1);
        place_battle_unit(new Fay(), 4, 2);
        place_battle_unit(new Fay(), 1, 6);
        place_battle_unit(new Fay(), 4, 4);
        place_battle_unit(new Fay(), 6, 3);
        break;
      }
    case 2:
      {
        place_battle_unit(new Protagonist(), 4, 1);
        place_battle_unit(new YuanLan(), 3, 0);
        place_battle_unit(new YeDai(), 5, 0);
        place_battle_unit(new Ghoul(), 6, 3);
        place_battle_unit(new Alghoul(), 4, 6);
        place_battle_unit(new Alghoul(), 2, 15);
        place_battle_unit(new Ghoul(), 5, 12);
        place_battle_unit(new Ghoul(), 1, 3);
        place_battle_unit(new Goblin(), 1, 18);
        place_battle_unit(new Alghoul(), 7, 19);
        place_battle_unit(new GiantGoblin(), 1, 10);
        place_battle_unit(new Alghoul(), 8, 10);
        if(!current_info.hidden_clue_god)
        {
          let temp = new Diary();
          temp.x = 1;
          temp.y = 12;
          items.push(temp);
        }
        break;
      }
    case 3:
      {
        place_battle_unit(new Zijue(), 8, 8);
        place_battle_unit(new TaiShangLaoJun(), 0, 14);
        place_battle_unit(new Protagonist(), 4, 2);
        place_battle_unit(new YuanLan(), 3, 1);
        place_battle_unit(new YeDai(), 4, 1);
        place_battle_unit(new MysteryMan(), 3, 8);
        place_battle_unit(new MysteryMan(), 5, 4);
        place_battle_unit(new MysteryMan(), 7, 16);
        place_battle_unit(new MysteryMan(), 8, 12);
        place_battle_unit(new MysteryMan(), 6, 19);
        place_battle_unit(new MysteryWitcher(), 8, 14);
        place_battle_unit(new MysteryWitcher(), 8, 19);
        let temp = new Trigger();
        temp.x = 1;
        temp.y = 14;
        items.push(temp);
        break;
      }
    case 4:
      {
        load_fake_pangu_skill_pos();
        place_battle_unit(new Protagonist(), 4, 2);
        place_battle_unit(new YuanLan(), 3, 1);
        place_battle_unit(new YeDai(), 4, 1);
        place_battle_unit(new Alghoul(), 4, 19);
        place_battle_unit(new Alghoul(), 3, 16);
        place_battle_unit(new GiantGoblin(), 7, 17);
        break;
      }
    case 5:
      {
        place_battle_unit(new Protagonist(), 3, 9);
        place_battle_unit(new YuanLan(), 3, 10);
        place_battle_unit(new YeDai(), 4, 9);
        place_battle_unit(new Desperate(), 4, 10);
        place_battle_unit(new MysteryMan(), 3, 4);
        place_battle_unit(new MysteryMan(), 4, 15);
        break;
      }
  }
  units_display_update();
}

function load_fake_pangu_skill_pos()
{
  spirit_pos.push(new Pos(2, 7));
  spirit_pos.push(new Pos(6, 10));
  spirit_pos.push(new Pos(1, 16));
  spirit_pos.push(new Pos(6, 18));
  fire_pos.push(new Pos(1, 6));
  fire_pos.push(new Pos(2, 5));
  fire_pos.push(new Pos(3, 7));
  fire_pos.push(new Pos(5, 6));
  fire_pos.push(new Pos(6, 4));
  fire_pos.push(new Pos(7, 6));
  fire_pos.push(new Pos(4, 9));
  fire_pos.push(new Pos(0, 10));
  fire_pos.push(new Pos(8, 9));
  fire_pos.push(new Pos(4, 11));
  fire_pos.push(new Pos(1, 12));
  fire_pos.push(new Pos(0, 13));
  fire_pos.push(new Pos(3, 13));
  fire_pos.push(new Pos(2, 15));
  fire_pos.push(new Pos(4, 15));
  fire_pos.push(new Pos(6, 16));
  fire_pos.push(new Pos(8, 16));
  fire_pos.push(new Pos(2, 17));
  fire_pos.push(new Pos(5, 17));
  fire_pos.push(new Pos(0, 19));
  fire_pos.push(new Pos(3, 19));
  fire_pos.push(new Pos(7, 19));
  fire_pos.push(new Pos(0, 4));
  fire_pos.push(new Pos(7, 5));
  fire_pos.push(new Pos(5, 8));
  fire_pos.push(new Pos(8, 8));
  fire_pos.push(new Pos(0, 12));
  fire_pos.push(new Pos(2, 11));
  fire_pos.push(new Pos(2, 14));
  fire_pos.push(new Pos(5, 14));
  fire_pos.push(new Pos(8, 14));
  fire_pos.push(new Pos(4, 19));
  fire_pos.push(new Pos(1, 18));
  fire_pos.push(new Pos(2, 19));
  earthquake_pos.push(new Pos(2, 6));
  earthquake_pos.push(new Pos(4, 6));
  earthquake_pos.push(new Pos(2, 8));
  earthquake_pos.push(new Pos(7, 8));
  earthquake_pos.push(new Pos(3, 10));
  earthquake_pos.push(new Pos(5, 10));
  earthquake_pos.push(new Pos(7, 10));
  earthquake_pos.push(new Pos(6, 11));
  earthquake_pos.push(new Pos(2, 12));
  earthquake_pos.push(new Pos(1, 15));
  earthquake_pos.push(new Pos(2, 16));
  earthquake_pos.push(new Pos(1, 17));
  earthquake_pos.push(new Pos(6, 17));
  earthquake_pos.push(new Pos(0, 18));
  earthquake_pos.push(new Pos(4, 18));
  earthquake_pos.push(new Pos(7, 18));
  earthquake_pos.push(new Pos(6, 19));
  earthquake_pos.push(new Pos(0, 5));
  earthquake_pos.push(new Pos(4, 5));
  earthquake_pos.push(new Pos(6, 5));
  earthquake_pos.push(new Pos(8, 5));
  earthquake_pos.push(new Pos(0, 6));
  earthquake_pos.push(new Pos(3, 6));
  earthquake_pos.push(new Pos(6, 6));
  earthquake_pos.push(new Pos(4, 7));
  earthquake_pos.push(new Pos(6, 7));
  earthquake_pos.push(new Pos(3, 8));
  earthquake_pos.push(new Pos(4, 8));
  earthquake_pos.push(new Pos(5, 9));
  earthquake_pos.push(new Pos(7, 9));
  earthquake_pos.push(new Pos(4, 10));
  earthquake_pos.push(new Pos(3, 11));
  earthquake_pos.push(new Pos(5, 12));
  earthquake_pos.push(new Pos(2, 13));
  earthquake_pos.push(new Pos(4, 13));
  earthquake_pos.push(new Pos(0, 14));
  earthquake_pos.push(new Pos(3, 14));
  earthquake_pos.push(new Pos(3, 15));
  earthquake_pos.push(new Pos(8, 15));
  earthquake_pos.push(new Pos(3, 16));
  earthquake_pos.push(new Pos(5, 16));
  earthquake_pos.push(new Pos(3, 17));
  earthquake_pos.push(new Pos(8, 17));
  earthquake_pos.push(new Pos(2, 18));
  earthquake_pos.push(new Pos(8, 18));
  earthquake_pos.push(new Pos(4, 19));
  earthquake_pos.push(new Pos(5, 19));
  swamp_pos.push(new Pos(0, 7));
  swamp_pos.push(new Pos(1, 11));
  swamp_pos.push(new Pos(0, 17));
  swamp_pos.push(new Pos(8, 19));
  swamp_pos.push(new Pos(8, 6));
  thunder_pos.push(new Pos(1, 5));
  thunder_pos.push(new Pos(7, 7));
  thunder_pos.push(new Pos(3, 12));
  thunder_pos.push(new Pos(1, 19));
  thunder_pos.push(new Pos(7, 16));
}
