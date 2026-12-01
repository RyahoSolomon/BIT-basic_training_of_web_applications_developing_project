function load_hover_mask(i, j)
{
  //console.log("鼠标移入(" + i + ',' + j + ')');
  document.getElementById("hover_mask").innerHTML = '<img src = "assets/images/mask/block-hover.png" id = "block_hover_mask">';
  document.getElementById("block_hover_mask").style.position = "absolute";
  document.getElementById("block_hover_mask").style.left = j * 64;
  document.getElementById("block_hover_mask").style.top = i * 64 - 720;
  show_enemy_range_preview(i, j);
}

function show_enemy_range_preview(x, y)
{
  const enemy = Array.from(battleRoster.field).find(unit => unit.side === 1 && unit.x === x && unit.y === y);
  if(!enemy) return;

  const destinations = MovementRules.findReachableCells(read_field_state(), enemy.uuid);
  const masks = map.map(row => Array(row.length).fill(null));
  for(const origin of [enemy, ...destinations])
  {
    for(const cell of basic_attack_cells(enemy, origin.x, origin.y))
      masks[cell.x][cell.y] = 'can-attack';
  }
  for(const cell of destinations) masks[cell.x][cell.y] = 'can-move-on';

  let html = '';
  for(const [row, columns] of masks.entries())
  {
    for(const [col, mask] of columns.entries())
    {
      if(!mask) continue;
      html += `<img src="assets/images/mask/${mask}.png" alt=""
        style="left:${col * 64}px; top:${row * 64 - 720}px">`;
    }
  }
  document.getElementById('hover_mask').insertAdjacentHTML('afterbegin',
    `<div id="enemy_range_preview" data-x="${x}" data-y="${y}" aria-hidden="true">${html}</div>`);
}

function delete_hover_mask(i, j)
{
  document.getElementById("hover_mask").innerHTML = '';
  //console.log("鼠标移出(" + i + ',' + j + ')');
}

function show_move_attack_preview(x, y)
{
  load_hover_mask(x, y);
  let html = '';
  for(const cell of basic_attack_cells(battleRoster.all.get(current_act_unit), x, y))
  {
    const mask = cell.occupied ? 'can-attack' : 'touchable';
    html += `<img src="assets/images/mask/${mask}.png" alt=""
      style="left:${cell.y * 64}px; top:${cell.x * 64 - 720}px">`;
  }
  document.getElementById('move_attack_preview').innerHTML = html;
}

function clear_move_attack_preview()
{
  delete_hover_mask();
  document.getElementById('move_attack_preview')?.replaceChildren();
}

function clear_operation_hover_mask()
{
  document.getElementById("hover_mask").innerHTML = '';
}

function load_magic_storm_hover_mask(cx, cy)
{
  let hover_mask_innerhtml = '';
  for(let i = cx - 2; i <= cx + 2; i++)
  {
    for(let j = cy - 2; j <= cy + 2; j++)
    {
      if(i >= 0 && i < height && j >= 0 && j < width)
      {
        if(is_unit_on(i, j))
        {
          hover_mask_innerhtml += '<img src = "assets/images/mask/can-attack.png" class = "magic_storm_mask" id = "' + i + '_' + j +'">';
        }
        else
        {
          hover_mask_innerhtml += '<img src = "assets/images/mask/magic-storm.png" class = "magic_storm_mask" id = "' + i + '_' + j +'">';
        }
      }
    }
  }
  document.getElementById("hover_mask").innerHTML = hover_mask_innerhtml;
  show_enemy_range_preview(cx, cy);
  let magic_storm_masks = document.getElementsByClassName("magic_storm_mask");
  for(let cur = 0; cur < magic_storm_masks.length; cur++)
  {
    let pos = magic_storm_masks[cur].id.split('_');
    magic_storm_masks[cur].style.position = "absolute";
    magic_storm_masks[cur].style.left = pos[1] * 64 + "px";
    magic_storm_masks[cur].style.top = pos[0] * 64 - 720 + "px";
  }
}

function load_poison_hover_mask(cx, cy)
{
  let hover_mask_innerhtml = '';
  for(let i = cx - 2; i <= cx + 2; i++)
  {
    for(let j = cy - 2; j <= cy + 2; j++)
    {
      if(manhattan_distance_cal(cx, cy, i, j) > 2)
      {
        continue;
      }
      if(i >= 0 && i < height && j >= 0 && j < width)
      {
        hover_mask_innerhtml += '<img src = "assets/images/mask/poison-range-mask.png" class = "poison_range_mask" id = "' + i + '_' + j +'">';
      }
    }
  }
  document.getElementById("hover_mask").innerHTML = hover_mask_innerhtml;
  show_enemy_range_preview(cx, cy);
  let magic_storm_masks = document.getElementsByClassName("poison_range_mask");
  for(let cur = 0; cur < magic_storm_masks.length; cur++)
  {
    let pos = magic_storm_masks[cur].id.split('_');
    magic_storm_masks[cur].style.position = "absolute";
    magic_storm_masks[cur].style.left = pos[1] * 64 + "px";
    magic_storm_masks[cur].style.top = pos[0] * 64 - 720 + "px";
  }
}
