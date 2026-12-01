function create_operation_button(index, icon, title, onActivate)
{
  const button = document.createElement("button");
  button.type = "button";
  button.id = "operation_hover_initial_mask_" + index;
  button.className = "battle-control operation-button";
  button.title = title;
  button.setAttribute("aria-label", title.split("\n")[0].replace(/:$/, ""));
  button.disabled = !onActivate;
  button.onclick = onActivate;
  const image = document.createElement("img");
  image.src = "assets/images/ui/" + icon + ".png";
  image.alt = "";
  button.append(image);
  return button;
}

class Commander
{
  //单位是由玩家还是AI操作
  constructor(){
  }
  get_command(id)
  {
    //传入game和被操作角色传出操作
    return this.command;
  }
}

class Player extends Commander
{
  //玩家类
  constructor(){
    super();
  }
  initial_UI(id)
  {
    //初始化用户操作界面
    //通过用户界面取得操作
    const unit = battleRoster.all.get(id);
    const buttons = [];
    for (let i = 0; i < unit.skill_count; i++)
      {
        let icon, title;
        let cooldown = 0;
        let onActivate = null;
        switch(unit.available_skills[i])
        {
          case "move":
            {
              icon = have_moved ? "after-move" : "move";
              title = "移动\n是否结束回合:否\n" + (have_moved
                ? "当前不可用 原因:本回合已移动过"
                : "移动到移动范围内可以落脚的格子上.");
              if (!have_moved) onActivate = () => selected_move(current_act_unit);
              break;
            }
          case "attack":
            {
              let hover_text = '普通攻击-';
              let additional_hover_text = '';
              switch(unit.name)
              {
                case "yuanlan":
                  {
                    icon = "range-attack";
                    hover_text += '弓矢';
                    additional_hover_text += '\n最小攻击距离:' + unit.min_range;
                    break;
                  }
                case "yedai":
                  {
                    icon = "magic-attack";
                    hover_text += '法术';
                    break;
                  }
                default:
                  {
                    icon = "attack";
                    hover_text += '近战'
                    break;
                  }
              }
              hover_text += ':\n是否结束回合:是\n最大攻击距离:' + unit.max_range + additional_hover_text + "\n对攻击范围内的指定敌人造成伤害."
              title = hover_text;
              onActivate = () => selected_attack(current_act_unit);
              break;
            }
          case "skip":
            {
              icon = "skip";
              title = "结束回合\n是否结束回合:是";
              onActivate = selected_skip;
              break;
            }
          case "defend":
            {
              let hover_text = "举盾\n是否结束回合:是\n冷却:无\n举盾以进入防御状态,立刻增加";
              if(unit.level >= 6)
              {
                hover_text += "6";
              }
              else
              {
                hover_text += "4";
              }
              hover_text += "点护甲上限并补满护甲,同时降低一点移动速度和一点攻击力";
              if(unit.defending)
              {
                hover_text = "取消举盾\n是否结束回合:否\n冷却:无\n举盾以取消防御状态,恢复基础的最大护甲值、攻击力和移动速度.注意:取消举盾并不会结束回合.";
              }
              icon = "defend";
              title = hover_text;
              onActivate = selected_defend;
              break;
            }
          case "trap":
            {
              let skill_attack = parseInt(unit.attack * 1.5)
              let skill_range = unit.max_range;
              if(unit.level >= 6)
              {
                skill_range += 1;
                skill_attack += 3;
              }
              title = '陷阱\n是否结束回合:是\n冷却:' + unit.cooldown[0] + '\n剩余冷却:' + unit.current_cooldown[0] + '\n最大施法范围:' + skill_range + '\n使用后在指定地点放置一个捕兽夹陷阱,回合结束时站在上面的角色会被强制清除护盾,受到' + skill_attack + '点伤害并陷入流血效果.(流血效果:每回合结束时受到2点伤害)';
              cooldown = unit.current_cooldown[0];
              icon = "trap";
              onActivate = selected_trap;
              break;
            }
          case "ice_storm":
            {
              let skill_range = unit.max_range + 3;
              let skill_attack = unit.attack - 1;
              if(unit.level >= 6)
              {
                skill_range += 1;
                skill_attack += 1;
              }
              title = '魔法风暴\n是否结束回合:是\n冷却:' + unit.cooldown[0] + '\n剩余冷却:' + unit.current_cooldown[0] + '\n最大施法范围:' + skill_range + '\n使用后以指定位置为中心生成一个5×5大小的魔法风暴,对区域内所有角色造成' + skill_attack + '点伤害.';
              cooldown = unit.current_cooldown[0];
              icon = "ice-storm";
              onActivate = selected_ice_storm;
              break;
            }
          case "whack":
            {
              title = '向死则生\n是否结束回合:是\n冷却:' + unit.cooldown[1] + '\n剩余冷却:' + unit.current_cooldown[1] + '\n最大施法范围:' + unit.max_range + '\n消耗自己2点生命,对目标发动强力攻击,清除对方当前一半的护甲值（清除量向下取整）后,造成' + (unit.attack + 2) + '点伤害,并使对方流血.(流血效果:每回合结束时受到2点伤害)';
              cooldown = unit.current_cooldown[1];
              icon = "whack";
              onActivate = selected_whack;
              break;
            }
          case "poison":
            {
              title = '秘法毒云\n是否结束回合:是\n冷却:' + unit.cooldown[1] + '\n剩余冷却:' + unit.current_cooldown[1] + '\n最大施法范围:' + unit.max_range + '\n向指定位置投放毒云,为以其为中心一定范围内的单位施加4层中毒效果.(中毒效果:每回合结束受到等同于层数的伤害,并减少一层层数)';
              cooldown = unit.current_cooldown[1];
              icon = "poison";
              onActivate = selected_poison;
              break;
            }
          case "buff":
            {
              title = '昆仑护体仙术\n是否结束回合:是\n冷却:' + unit.cooldown[1] + '\n剩余冷却:' + unit.current_cooldown[1] + '\n最大施法范围:' + BattleRules.reinforceRange(unit) + '\n修复队友全部护甲，恢复2点生命并净化负面效果。护体期间攻击和速度各加1，持续' + BattleRules.REINFORCE_ROUNDS + '回合。再次施放时刷新持续时间，属性加成不叠加。';
              cooldown = unit.current_cooldown[1];
              icon = "buff";
              onActivate = selected_buff;
              break;
            }
        }
        if (cooldown > 0) {
          icon += "-cooling";
          title += "\n当前不可用 原因:冷却中";
          onActivate = null;
        }
        const button = create_operation_button(i, icon, title, onActivate);
        const skill = unit.available_skills[i];
        button.dataset.skill = skill;
        if (skill !== 'defend' && skill !== 'skip') {
          button.setAttribute('aria-pressed', String(selected_operation === skill));
          if (onActivate) button.onclick = () => {
            if (selected_operation === skill) cancel_target_selection();
            else onActivate();
          };
        }
        buttons.push(button);
      }
    render_operation_buttons(buttons);
  }
  get_command(id)
  {

  }
}

class Computer extends Commander
{
  //玩家类
  constructor(){
    super();
  }
  get_command(id)
  {
  }
}