# 生活质量改进清单

更新日期：2026-12-04。

编号 01–36 来自体验检查，37–43 为代码审查发现的实现问题，44–46 为架构建议。完成并验证后再勾选。

优先修复操作结果不符合预期的问题，再减少重复点击、补足信息反馈。明确缺陷与可选体验建议分开记录；涉及技能规则、跳过范围等设计取舍时，先确定期望行为。当前仍为未发布的 dev 版本，不保留无用的兼容代码。

## 优先处理：已确认的问题

- [x] **01 · 修复强化技能留下永久属性加成**

  首次施放「昆仑护体」时攻击、速度各加 1。效果期间再次施放只刷新剩余回合，每轮结束减少 1 层，归零时撤销一次加成。

  相关位置：[技能执行](../game/battle/scripts/block-click.js)、[轮末效果](../game/battle/scripts/control.js)。

- [x] **02 · 统一技能说明、范围提示和实际效果**

  「向死则生」先清除目标当前护甲的一半（清除量向下取整），再结算伤害。「昆仑护体」可对最大攻击距离加 2 格内的友方施放，持续 3 回合。举盾时攻击和速度各减 1，取消举盾时恢复，并扣回举盾时增加的护甲上限。

  相关位置：[技能说明](../game/battle/scripts/class-commander.js)、[范围与操作](../game/battle/scripts/operation.js)、[技能执行](../game/battle/scripts/block-click.js)。

- [x] **03 · 弹层打开时统一阻止底层战斗操作**

  任务书、战场对白和成就弹窗打开时，鼠标和键盘只能操作最上层弹窗。已验证选好移动、普攻或昆仑护体后打开弹窗，关窗后可继续原操作。攻击中解锁成就、轮末触发线索对白时，关闭最后一个弹窗后回合继续推进一次。

  相关位置：[行动权限](../game/battle/scripts/turn-flow.js)、[战场对白](../game/battle/scripts/plot.js)、[成就弹窗](../game/battle/scripts/achievements-popup.js)、[任务书](../game/battle/scripts/mission-objective.js)。

- [x] **04 · 修复键盘选关可能进入错误战斗**

  地图上的关卡链接在跳转前写入战斗编号。已用 Tab 聚焦第二关并按 Enter，经过第二章剧情进入战斗，确认加载第二关地图。

  相关位置：[地图入口](../game/map/index.html)。

- [x] **05 · 修复小窗口下的裁切与布局溢出**

  棋盘、角色、行动栏和点击区域按窗口等比缩放。已在 1024×600 验证选格和移动，在 800×600 滚动查看最后一张成就卡片并返回主菜单，在 600px 和 320px 宽窗口验证剧情选项完整换行并可点击。

  相关位置：[战斗页面](../game/battle/index.html)、[成就页](../game/pages/achievements.html)、[剧情选项共用样式](../game/story/styles/player.css)、[小窗口交互测试](../scripts/smoke-small-window.cjs)。

- [x] **06 · 避免设置按钮遮住棋盘格子**

  战斗设置入口位于棋盘下方、回顾任务目标按钮右侧，随工具栏等比缩放。已在 1366×650、1280×720、1024×650 和 600×500 验证右上角格子的中心和边缘可点击，设置面板可正常打开和关闭。

  相关位置：[战斗工具栏样式](../game/battle/styles/ui.css)、[战斗页面](../game/battle/index.html)、[小窗口交互测试](../scripts/smoke-small-window.cjs)。

- [x] **07 · 修复首次真结局页刷新后重复解锁成就**

  首次达成真结局时立即保存成就，结局文字播完后弹出提示，确认后进入片尾。刷新或重新进入首通页会在文字播完后直接进入片尾。再次通关仍进入重玩结局页。

  相关位置：[首次真结局](../game/story/chapter-6/true-ending-first.html)、[结局分流](../game/battle/results/level-extra/win.html)、[结局导航回归](../scripts/smoke-navigation.cjs)。

## 战棋操作与反馈

- [x] **08 · 增加明确的取消选目标方式**

  选择移动、普攻或技能目标时，当前行动按钮保持高亮。按 Esc、点鼠标右键或再次点击同一行动按钮均可取消选格并清除范围提示。取消后可直接点击队友头像切换角色，移动次数和技能冷却均保留。

  相关位置：[操作选择](../game/battle/scripts/operation.js)、[战斗页面](../game/battle/index.html)。

- [ ] **09 · 增加伤害预览和友伤警示**

  悬浮目标时显示预计减少的护甲和生命；范围技能标出受影响的友军；自伤技能提示自身损血和可能死亡。保留友伤机制，同时让操作后果清楚可见。

  相关位置：[目标范围](../game/battle/scripts/operation.js)、[悬浮预览](../game/battle/scripts/hover-events.js)、[伤害规则](../game/battle/scripts/battle-rules.js)。

- [ ] **10 · 为敌方阶段增加自动继续或加速**

  当前每个电脑单位，包括原地等待者，都要单独确认，后期援军增多后点击量很大。保留逐个确认模式，同时提供自动播放或加速，重要事件再暂停。

  相关位置：[电脑行动](../game/battle/scripts/ai.js)、[行动确认](../game/battle/scripts/turn-flow.js)。

- [ ] **11 · 补足受击反馈与可回看的战斗记录**

  当前伤害主要表现为数字直接变化，公告仅保留最后五条。增加短暂的伤害数字、护盾变化提示，以及可展开的战斗记录，说明谁攻击了谁、损失多少、为何死亡；避免用冗长动画拖慢战斗。

  相关位置：[电脑行动显示](../game/battle/scripts/ai.js)、[战斗事件](../game/battle/scripts/battle-state.js)、[公告](../game/battle/scripts/announcement.js)。

- [ ] **12 · 细化角色行动状态提示**

  在现有头像置灰基础上补充“未移动／已移动、仍可攻击／已结束行动”，显示当前角色姓名。灰色之外增加小标记，让行动状态更容易辨认。

  相关位置：[单位显示](../game/battle/scripts/units-update.js)、[回合状态](../game/battle/scripts/turn-flow.js)。

- [ ] **13 · 增加易读的单位详情区**

  当前生命数字只有 8px，很多属性藏在浏览器悬浮提示里。在信息区展示角色属性、状态剩余回合和技能冷却；敌人也能查看详情，进一步可提供威胁范围。

  相关位置：[单位显示与提示](../game/battle/scripts/units-update.js)、[界面布局](../game/battle/styles/ui.css)。

- [ ] **14 · 常驻显示任务进度**

  显示“真灵 3/8”“守护 12/20 回合”“剩余敌人 4”等进度，以及关键 NPC 是否安全。避免只给静态胜利条件，让玩家反复打开任务书或自己记数。

  相关位置：[任务目标](../game/battle/scripts/mission-objective.js)、[胜负规则](../game/battle/scripts/battle-outcome-rules.js)。

- [ ] **15 · 失败后支持直接重试，胜利后展示简短结算**

  失败页提供“重新挑战／返回地图”，并说明失败原因；胜利页显示所用回合、角色升级和新增线索，再进入剧情。替换当前基本只有结果和“确定”的流程。

  相关位置：[战斗结果页](../game/battle/results/)、[胜负结算](../game/battle/scripts/battle-settlement.js)。

- [ ] **16 · 将直接胜利按钮收进开发入口**

  当前跳关按钮直接获得胜利，且与常用功能相邻，容易误触。保留开发功能，但与正常游玩按钮分开；普通移动、攻击不必因此增加确认步骤。

  相关位置：[战斗按钮](../game/battle/index.html)。

- [ ] **17 · 评估有限范围内的移动撤回**

  仅在尚未攻击、触发事件或结算时，允许撤回刚才那次移动。先定义撤销边界，避免回滚奖励或事件；投入高于取消选目标，排在第 08 项之后。

  相关位置：[移动执行](../game/battle/scripts/block-click.js)、[回合状态](../game/battle/scripts/turn-flow.js)、[机关与事件](../game/battle/scripts/class-items.js)。

## 剧情阅读与流程

- [x] **18 · 支持键盘推进对白**

  开场背景介绍、普通对白和节点剧情已支持 Space、Enter 单次推进。长按不会连续跳句，转场期间的输入不会积压；设置、姓名输入、输入法选字、分支选项和成就弹窗均避免误推进。继续提示暂不显示，待位置确定后再加入。

  相关位置：[共享键盘输入](../game/story/scripts/advance-input.js)、[普通播放器](../src/story/player.jsx)、[节点播放器](../src/story/graph-player.jsx)、[开场背景介绍](../game/story/chapter-0/plot.js)。验证：`npm run test:story-keyboard`。

- [x] **19 · 增加只读的对白回看记录**

  剧情页左上角的「历史记录」可回看本段已出现的台词、说话人和已选答复。窗口打开时定位到最新一句，向上滚动可阅读早先的对白，关闭后从原处继续。

  相关位置：[对白记录](../src/story/dialogue-history.jsx)、[普通播放器](../src/story/player.jsx)、[节点播放器](../src/story/graph-player.jsx)。验证：`npm run test:story-history`。

- [ ] **20 · 明确跳过剧情的范围与去向**

  悬停或用 Tab 聚焦跳过按钮时，提示说明会略过的内容和去向。第二关战后对白可跳至“是否放走妖族监国”的选择，玩家作出决定后才可跳回地图。第五关普通好结局明确提示会一并略过对白和结局尾声。已验证场景配置与第二关分支流程，待在浏览器中核对提示显示后勾选。

  相关位置：[跳过按钮](../src/story/skip-button.jsx)、[第二关选项](../game/story/chapter-2/plot-after.js)、[第五关配置](../game/story/chapter-5/plota.js)。浏览器验证：`npm run test:story-skip`。

- [ ] **21 · 将剩余连续剧情迁移到同一页面**

  已完成六段同页迁移：序章背景介绍接宫廷对白、第三关战前与战后两段、第四关战前、第六关战前，以及第五关普通好结局战后对白接文字尾声。序章最后一句史书旁白结束后，画面经约 2 秒黑场过渡至玄阳殿地点字幕；其余原换页处直接切换。待作者实机核对各处衔接效果后勾选。

  相关位置：[序章](../game/story/chapter-0/background.html)、[第三关战前](../game/story/chapter-3/plot.html)、[第三关战后](../game/story/chapter-3/plot-after.html)、[第四关战前](../game/story/chapter-4/plot1.html)、[第六关战前](../game/story/chapter-6/plot1.html)、[第五关普通好结局](../game/story/chapter-5/plota.html)。

- [ ] **22 · 统一结局的阅读节奏与出口**

  有些结局段落定时出现；首次真结局在固定时间弹成就，确认后很快隐藏正文。允许玩家主动继续，打开设置时暂停演出；结尾统一提供返回地图、主菜单、重看等明确出口，演职员视频也提供跳过或返回入口。

  相关位置：[结局演出](../game/story/scripts/ending.js)、[普通好结局](../game/story/chapter-5/plota.html)、[首次真结局](../game/story/chapter-6/true-ending-first.html)、[重复真结局](../game/story/chapter-6/true-ending.html)。

- [x] **23 · 为可重复询问的选项区分用途**

  序章向法海询问龙鳞森林时，选项显示「[询问]」。听完解释后回到选择，原选项显示「[已询问]」，可再次听取回答。选择「[继续]」后出发。历史记录保留玩家选择的台词原文。

  相关位置：[节点播放器](../src/story/graph-player.jsx)、[选项样式](../game/story/styles/player.css)。

## 菜单、地图、存档与教学

- [x] **24 · 继续按钮显示存档状态与摘要**

  无存档时「继续」置灰，悬停可查看原因。有存档时，悬停或用键盘聚焦「继续」会显示角色名、关卡或通关状态，以及本地时间显示的上次保存时间。

  相关位置：[主菜单](../game/pages/menu.html)、[存档接口](../game/shared/scripts/progress.js)。

- [ ] **25 · 新游戏和导入存档前显示覆盖对象**

  当前确认新名字就会覆盖唯一进度，导入选中文件后也会立即覆盖。提前展示角色、章节和保存时间，让玩家辨认是否选错；必要时保留上一份存档供恢复。取消操作应保持原档。

  相关位置：[新游戏确认](../game/shared/scripts/player-name-entry.js)、[存档导入](../game/shared/scripts/settings.js)、[存档读写](../game/shared/scripts/progress.js)。

- [ ] **26 · 准确说明保存范围，并评估断点续玩**

  当前不保存棋盘现场和对白句序，继续后回到地图。离开战斗时明确告知本场需要重打，并说明本场未结算内容的保留范围。真正的战斗中途存档、剧情断点恢复作为投入较大的后续步骤评估；恢复时不能重复发放选择奖励。

  相关位置：[保存并返回](../game/shared/scripts/settings.js)、[战斗返回入口](../game/battle/index.html)、[现有存档范围](save-format.md)、[剧情播放器](../src/story/player.jsx)。

- [ ] **27 · 自动保存成功改为短暂小提示**

  当前回到地图会静默保存，失败时在侧栏显示原因。后续可为成功保存增加短暂的游戏内提示。

  相关位置：[地图保存提示](../game/map/index.html)。

- [ ] **28 · 地图标明下一关、章节名与完美通关状态**

  当前主要靠图标区分通过与否。突出下一关，显示关卡名称，重打时明确标注“重新挑战”；展示已有的完美通关记录，保持隐藏关原有解锁要求。

  相关位置：[地图](../game/map/index.html)、[进度数据](../game/shared/scripts/progress.js)。

- [ ] **29 · 成就详情支持点击查看，并显示可公开进度**

  当前主要依赖悬浮翻牌。支持点击和键盘查看；例如“全关无人阵亡”显示完成几关、还差哪关。隐藏成就继续保持隐藏。

  相关位置：[成就页](../game/pages/achievements.html)、[完美通关记录](../game/shared/scripts/progress.js)。

- [ ] **30 · 将首次教学改为游戏内短引导**

  当前第一次战斗会打开 PDF，再弹浏览器提示，还可能被拦截。改为可跳过的三步提示，解释选角色、移动、攻击或结束行动；完整手册仍放在帮助入口。

  相关位置：[首次战斗引导](../game/battle/scripts/bootstrap.js)、[帮助入口](../game/battle/index.html)。

## 可顺手整理的细节

- [x] **31 · 为成就页增加直接返回按钮**

  成就页在右上角设置按钮正下方显示同款返回图标，悬停提示「返回主菜单」，支持鼠标点击和键盘 Enter。

  相关位置：[成就页](../game/pages/achievements.html)。

- [x] **32 · 游戏外的成就页设置也隐藏姓名行**

  成就页和主菜单的设置均隐藏姓名行和改名入口，有无存档都适用。

  相关位置：[成就页设置入口](../game/pages/achievements.html)、[设置上下文](../game/shared/scripts/settings.js)、[浏览器回归测试](../scripts/smoke-rename.cjs)。

- [x] **33 · 隐藏主菜单设置里的返回主菜单按钮**

  主菜单设置的存档操作为导入和导出。成就页和游戏内设置继续提供「保存并返回主菜单」。

  相关位置：[设置动作](../game/shared/scripts/settings.js)、[浏览器回归测试](../scripts/smoke-settings.cjs)。

- [ ] **34 · 明确音效滑块状态或接入基础音效**

  音效滑块目前尚未接入实际音效。可以先明确其状态，或者优先补充点击、移动、受击等基础反馈，避免玩家误以为声音功能失效。

  相关位置：[声音设置](../game/shared/scripts/settings.js)、[音量偏好](../game/shared/scripts/preferences.js)。

- [ ] **35 · 核对离线和慢网下的字体加载**

  华文行楷已改用项目内的字体文件。第五关三个剧情页已移除重复的字体预连接，第六关真结局页已移除重复的字体样式表引用。

  系统字体方面，Windows 7 随附楷体、仿宋和黑体，Windows 10/11 将这三种字体列入可选的简体中文补充包。macOS 上的 `STKaiti` 和 `STFangsong` 也可能需要下载。主菜单和胜负标题使用的隶书，以及旧章节样式中的华文新魏，都不能作为两端默认具备的字体。简体中文正文可用 Windows 的宋体、微软雅黑和 macOS 的宋体、黑体作离线回退。[Windows 7 字体清单](https://learn.microsoft.com/en-us/typography/fonts/windows_7_font_list)、[Windows 10/11 补充字体](https://learn.microsoft.com/zh-cn/windows/deployment/windows-missing-fonts)、[Apple 字体目录](https://developer.apple.com/fonts/system-fonts/)。

  在 macOS 15.7.9 的 Chrome 中阻断外网后，主菜单「开始」实际由宋体绘制，第一章地点字幕和对白分别使用本机已安装的华文楷体、华文仿宋，成就和任务标题使用项目的 `STXingkai.ttf`。另一个随仓库保存的 `IPix.ttf` 未被运行页面引用。结局页基础样式还声明了 Arial，设置标题声明了 Georgia。在本机用 Georgia 测试中英混排样文时，英数命中 Georgia，汉字由宋体绘制。

  17 个页面共有 24 条 Google Fonts 样式表链接，涉及 ZCOOL KuaiLe、Zhi Mang Xing、Rochester 和 Spectral SC。第一章普通对白使用共用仿宋样式，但页头仍请求字体样式表。用本地响应模拟该样式表延迟 1.8 秒时，首次内容绘制从约 40 毫秒推迟到 1.81 秒。下一步是在 Windows 实机核对回退后的字形和断行，并确定哪些标题需要保留指定字体。

  相关位置：[字体用途与离线打包体积评估](offline-fonts.md)、[本地行楷样式](../game/shared/styles/xingkai.css)、[战斗页](../game/battle/index.html)、[第五关剧情页](../game/story/chapter-5/plota.html)、[第六关真结局页](../game/story/chapter-6/true-ending.html)。

- [x] **36 · 统一按钮点击区域与键盘焦点**

  主菜单「开始」、战斗工具栏、技能、战斗对白、成就确认和全部 12 个胜负结果页均使用原生按钮。文字、图标和边框都可点击，Tab 显示焦点，Enter 和空格可激活。技能重绘和回合交接会保留行动区焦点，Tab 会跳过不可用的技能和对白遮住的按钮。

  相关位置：[战斗按钮](../game/battle/index.html)、[结果页](../game/battle/results/)、[共用焦点样式](../game/shared/styles/button-feedback.css)。浏览器回归覆盖[战斗操作](../scripts/smoke-unit-selection.cjs)、[回合交接](../scripts/smoke-turn-flow.cjs)和[六关胜负跳转](../scripts/smoke-navigation.cjs)。

## 代码审查发现的实现问题

- [x] **37 · 修复开战前回顾任务导致首回合无法启动**

  进场时启动一次首回合，随后显示原生模态任务书。开场和回顾共用同一个窗口，“确认”和 Esc 都只关闭窗口。阅读期间背景变暗，鼠标及键盘操作限于任务书。遇到待执行的回合交接，关窗后按剩余时间继续。

  浏览器已验证背景点击和焦点隔离、关窗保留移动选格和已用的移动次数、第四关首次电脑行动只执行一次，以及快速重开和页面恢复后只交接一次。[任务书与回合回归测试](../scripts/smoke-turn-flow.cjs)

  相关位置：[任务书确认](../game/battle/scripts/mission-objective.js)、[开场与回顾入口](../game/battle/index.html)、[回合控制](../game/battle/scripts/turn-flow.js)。

- [x] **38 · 在显示胜利页前保存通关结果**

  判胜时统一保存角色经验、完美通关、成就和地图解锁状态，再显示成就提示和胜利页。浏览器已验证第一关胜利后直接从设置返回主菜单，再点“继续”可进入第二关，经验和成就均已保留。

  相关位置：[战斗结算](../game/battle/scripts/battle-settlement.js)、[胜利页](../game/battle/results/level-1/win.html)、[保存并返回](../game/shared/scripts/settings.js)。

- [x] **39 · 重打第五关时保留隐藏关的通关记录**

  第五关判胜时，集齐两条线索会把隐藏关从未解锁提升到已解锁。浏览器已验证首次解锁和已通关后重打两条路径。从胜利页进入剧情后，隐藏关仍保留各自的状态。

  相关位置：[第五关胜利页](../game/battle/results/level-5/win.html)、[地图关卡状态](../game/map/index.html)。

- [x] **40 · 第五关真灵出生格全部被占时只召唤一只**

  第五关优先从空出生格中随机选一格。四格全被占用时，随机选一格，将该格上的存活单位移到曼哈顿距离最近的可站立空格，再生成一只真灵。全图没有合法空位可供移位时，强制生成直接抛错，错误信息包含单位类型和出生格坐标。第六关增援沿用原有顺序，在目标格及周围两步内寻找落点。

  浏览器回归覆盖占位者在名单首位和第三位、阵亡单位与占位者同格、全图无空位，以及第六关实际回合增援。[召唤逻辑](../game/battle/scripts/control.js)、[出生格配置](../game/battle/scripts/units-update.js)、[战斗回归测试](../scripts/smoke-battle.cjs)。

- [x] **41 · 地形与阵眼效果应作用于格内的存活单位**

  战场按稳定 ID 保留完整参战名单，单位阵亡时立即退出在场集合。火焰、地裂、震雷和兑泽通过在场集合查找格内单位。浏览器已分别验证死者在参战名单中排在活人之前和之后时，火焰造成伤害，地裂致死，友军可以解除两种阵眼。

  相关位置：[参战名单与在场集合](../game/battle/scripts/battle-state.js)、[地形与阵眼](../game/battle/scripts/class-items.js)、[战斗回归测试](../scripts/smoke-battle.cjs)。

- [x] **42 · 浏览器后退恢复剧情页后可以继续阅读和跳过**

  浏览器从前进后退缓存恢复剧情页时，播放器保留已显示的对白并重新接受输入。已通过 HTTP 实测序章跳到地图、第一章跳到战斗后分别后退，两页均命中缓存，返回后可从原句继续点击、按空格推进或再次跳过。

  相关位置：[节点播放器](../src/story/graph-player.jsx)、[线性播放器](../src/story/player.jsx)、[浏览器后退回归测试](../scripts/smoke-story-bfcache.cjs)。

- [x] **43 · 防止旧战斗结算覆盖另一标签页的新存档**

  新开游戏和导入存档时生成新的存档标识。战场在进入时记住标识，写回进度时进行核对。存档已更换时，旧战场结束本场战斗并提供返回主菜单的入口，离开时保留新档。

  已用 Chrome 双标签页分别验证同名新游戏和导入存档。旧标签页结算第五关并离开后，从主菜单继续，角色等级、经验、隐藏线索、关卡和成就均与新档一致。[存档逻辑](../game/shared/scripts/progress.js)、[战斗结算](../game/battle/scripts/battle-settlement.js)、[双标签页回归测试](../scripts/smoke-settlement.cjs)。

## 架构改进建议

- [x] **44 · 由进度模块统一提交关卡结算**

  胜利、败北和跳过战斗均由 `GameProgress.commitBattleResult` 在进入结果页前保存。胜负都保留参战角色经验，胜利时一并提交通关记录、成就及隐藏关解锁。结算回归覆盖重复提交、写入失败重试、重打已通关关卡及战斗期间替换存档。

  相关位置：[进度模块](../game/shared/scripts/progress.js)、[战斗结算](../game/battle/scripts/battle-settlement.js)、[各关结果页](../game/battle/results/)。

- [x] **45 · 共用战场占位查询，集中处理持续效果的施加和到期**

  移动、召唤和地形效果共用格内存活单位查询。已验证阵亡与存活单位同格时，移动按存活单位的阵营判定通行，强制召唤真灵只移走存活的占位者，地形也作用于存活单位。「昆仑护体」的施加、刷新和到期已集中到战斗规则中。浏览器已验证剩 1 回合时重施会刷新至 3 回合，攻击和速度各只加 1，到期后均恢复原值。

  相关位置：[占位查询](../game/battle/scripts/movement-rules.js)、[强化规则](../game/battle/scripts/battle-rules.js)、[召唤与地形回归](../scripts/smoke-battle.cjs)、[重复施法回归](../scripts/smoke-unit-selection.cjs)。

- [x] **46 · 检查剧情源码与随游戏分发的播放器是否一致**

  `npm run check:story` 与正式构建共用入口和参数，在内存中生成播放器，与分发文件逐字节比较。已在独立副本中修改剧情组件和共用输入脚本，验证漏构建会报错，重新构建后通过。普通注释改动仍通过，产物缺失或被手动改动时也能检出。

  相关位置：[构建与检查脚本](../scripts/story-bundle.cjs)、[开发命令](../package.json)、[播放器源码](../src/story/player.jsx)、[分发产物](../game/generated/story-player.js)。
