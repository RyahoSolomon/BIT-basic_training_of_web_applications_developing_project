// 存储中的成就键与展示编号只在此对应，避免不同结算入口提示错位。
const ACHIEVEMENT_IDS = Object.freeze({
  ach1: 0, ach2: 1, ach3: 2, ach4: 3, ach6: 5, ach7: 6, ach8: 7,
});
const achievement_popup_queue = [];
const achievement_popup_waiters = [];

function achievement_popup(id, onConfirm)
{
  achievement_popup_queue.push({ id, onConfirm });
  if(achievement_popup_queue.length === 1) show_next_achievement_popup();
}

function after_achievement_popups(callback)
{
  if(achievement_popup_queue.length === 0) callback();
  else achievement_popup_waiters.push(callback);
}

function show_next_achievement_popup()
{
  const entry = achievement_popup_queue[0];
  const title = get_achievement_title(entry.id);
  const content = get_achievement_content(entry.id);
  document.getElementById("achievement_popup").innerHTML =
    '<div id="achievement_popup_board" role="dialog" aria-labelledby="battle-achievement-title" aria-describedby="battle-achievement-content">' +
      '<div class="achievement_display_container"><span class="achievement_display">成就解锁</span></div>' +
      '<div class="achievement_title_container"><span id="battle-achievement-title" class="achievement_title">' + title + '</span></div>' +
      '<div class="achievement_content_container"><span id="battle-achievement-content" class="achievement_content">' + content + '</span></div>' +
      '<button type="button" class="battle-control" id="achievement_confirm_button_mask">确认</button>' +
    '</div>';
  const button = document.getElementById("achievement_confirm_button_mask");
  let confirmed = false;
  button.onclick = function () {
    // 即使旧按钮或旧回调再次触发，也只能消费它自己的这一次确认。
    if(confirmed) return;
    confirmed = true;
    const hadFocus = document.activeElement === button;
    document.getElementById("achievement_popup").replaceChildren();
    achievement_popup_queue.shift();
    if(achievement_popup_queue.length > 0) show_next_achievement_popup();
    if(typeof entry.onConfirm === 'function') entry.onConfirm();
    while(achievement_popup_queue.length === 0 && achievement_popup_waiters.length > 0) {
      achievement_popup_waiters.shift()();
    }
    if (hadFocus && document.activeElement === document.body) {
      document.querySelector("#operation_hover_initial_mask button:enabled")?.focus();
    }
  };
  button.focus();
}

function initial_achievements()
{
  if(achievements == null)
  {
    achievements = Object.fromEntries(GameProfile.achievementKeys.map(key => [key, false]));
    localStorage.setItem("achievements",JSON.stringify(achievements));
  }
  else
  {
    achievements = JSON.parse(achievements);
  }
}

function get_achievement_title(id)
{
  switch(id)
  {
    case 0:
      {
        return "一个都不许少";//
      }
    case 1:
      {
        return "保护坚果";
      }
    case 2:
      {
        return "铲除神族";//
      }
    case 3:
      {
        return "向死则生";//
      }
    case 5:
      {
        return "神所创造的世界 并非完美";
      }
    case 6:
      {
        return "唯我独尊";
      }
    case 7:
      {
        return "杀人如麻 以杀证道";//
      }
  }
}

function get_achievement_content(id)
{
  switch(id)
  {
    case 0:
      {
        return "所有关卡都至少在没有己方角色阵亡的情况下通关.";
      }
    case 1:
      {
        return "在第二关胜利后,选择放掉妖族监国.";
      }
    case 2:
      {
        return "用主角或者鸢阑击杀叶岱.";
      }
    case 3:
      {
        return "在只剩一名角色的情况下,通过一道关卡.";
      }
    case 5:
      {
        return "达成真结局.";
      }
    case 6:
      {
        return "所有角色升至满级.";
      }
    case 7:
      {
        return "在第一关中,选择击杀全部敌方单位而非到达指定点.";
      }
  }
}
