# 游戏字体的离线显示与打包体积

**第 35 项建议保留系统字体绘制正文，将结局中实际使用的两款装饰字体按标题用字打包。** 按现有标题实测，两份 WOFF2 合计 **7,896 字节（7.7 KiB）**，即可保留结局题字并移除页面中的 Google Fonts 链接。如果还希望统一不同系统上的正文外观，单独加入覆盖当前文案的思源宋体约需 **316 KiB**。本文记录 2026-12-03 的测量，方案待选。[改进清单第 35 项](TODO.md#可顺手整理的细节)

## 联网字体画了哪些文字

35 个游戏 HTML 中，17 页共有 24 条 Google Fonts 样式表链接。下表按字体统计引入页数，一页可引入多种字体。实际用途通过页面样式和联网 Chrome 使用的字形核对。

| 字体 | 引入页数 | 可见文字与位置 |
| --- | ---: | --- |
| ZCOOL KuaiLe | 13 | 战斗页和 12 个剧情页引入。旧剧情样式为地点字幕指定此字体，共用播放器样式已覆盖它。战斗页也没有文字匹配它。[旧字幕样式](../game/story/styles/dialogue.css) · [播放器样式](../game/story/styles/player.css) |
| Zhi Mang Xing | 7 | 首次真结局播放视频前的「神所创造的世界，并非完美」和独立片尾页的同一句。11 个汉字和全角逗号均由该字体绘制。[首次真结局](../game/story/chapter-6/true-ending-first.html) · [独立片尾](../game/story/chapter-6/cast.html) |
| Rochester | 4 | 第五章普通好结局的 `HAPPY ENDING ——` 和重复真结局的 `TRUE ENDING ——`。英文、空格和破折号使用 Rochester，同一行的中文由系统字体补齐。[普通好结局](../game/story/chapter-5/plota.html) · [重复真结局](../game/story/chapter-6/true-ending.html) |
| Spectral SC（700 字重） | 3 | 第六章首次真结局、重复真结局和独立片尾页与 Rochester 一起引入，现有页面没有文字选用它。 |

按两段英文标题和一句中文题字请求字符子集，Rochester 为 **3,692 字节**，Zhi Mang Xing 为 **4,204 字节**。如果希望以后自由改写英文标题，保留 Rochester 的完整拉丁 WOFF2（19,624 字节）并搭配中文题字子集，两者合计 **23.3 KiB**。这些数值只计字体文件，分发时还需 CSS 和许可证。[Google Fonts 字符子集说明](https://developers.google.com/fonts/docs/css2#optimizing_your_font_requests)

## 正文字体随包分发要增加多少体积

从游戏页面、界面和剧情源码提取字符，再补齐可打印 ASCII，得到 **1,317 个码位**，含 **1,203 个汉字**。下表每行均为一个常规字重，按同一字集用 FontTools 4.69.1 和 Brotli 1.2.1 压缩。完整字库指所选字体文件的全部字符，思源两款使用官方简中版。

| 字体样本 | 原始 OTF | 完整 WOFF2 | 当前用字 WOFF2 | 覆盖码位 |
| --- | ---: | ---: | ---: | ---: |
| 思源宋体 CN 2.003R | 11.09 MiB | 8.05 MiB | **315.7 KiB** | 1,317 / 1,317 |
| 思源黑体 CN 2.005R | 8.04 MiB | 5.91 MiB | **233.6 KiB** | 1,317 / 1,317 |
| Fandol 楷体 | 7.43 MiB | 4.24 MiB | **575.1 KiB** | 1,315 / 1,317 |
| Fandol 仿宋 | 6.64 MiB | 4.31 MiB | **537.3 KiB** | 1,315 / 1,317 |

思源宋体和黑体的子集合计 **549.3 KiB**，约为当前 `game/` 已跟踪文件总大小（253.45 MiB）的 **0.21%**。若要保留楷体和仿宋的风格，Fandol 两款子集合计 **1.09 MiB**，原字库均缺怪物名「窫窳」的「窫」和「封豨」的「豨」。新增台词时需要更新子集，玩家自取姓名仍需系统字体回退。[思源宋体样本](https://github.com/adobe-fonts/source-han-serif/blob/2.003R/SubsetOTF/CN/SourceHanSerifCN-Regular.otf) · [思源黑体样本](https://github.com/adobe-fonts/source-han-sans/blob/2.005R/SubsetOTF/CN/SourceHanSansCN-Regular.otf) · [Fandol 字库及许可](https://ctan.org/pkg/fandol)

系统原文件通常更大。例如 Windows 11 22H2 的 `simsun.ttc` 为 **17.17 MiB**，本次测量的 macOS 15.7.9 `Songti.ttc` 为 **63.83 MiB**，后者含简繁体与多个字重，共 8 个字体面。微软允许网页按名称调用本机字体，复制 Windows 字体随游戏分发或转为 WOFF2 则需要相应授权。思源字体按 SIL OFL 分发，制作子集时也要遵守版权声明和保留字体名条款。[微软文件清单](https://download.microsoft.com/download/a/5/7/a57128e3-12d2-4a3f-a24f-ff601ab9904f/5027303.csv) · [微软字体分发说明](https://learn.microsoft.com/en-us/typography/fonts/font-faq) · [思源字体许可](https://github.com/adobe-fonts/source-han-serif/blob/2.003R/LICENSE.txt)

## 系统回退与慢网实测

- **Windows** 随 Windows 7 提供的楷体、仿宋、黑体在 Windows 10/11 属于可选的简体中文补充字体。可在这些首选字体之后，为书面正文加入宋体 `SimSun`，为界面文字加入微软雅黑 `Microsoft YaHei`。Windows 侧已核对系统清单，实机字形和断行仍待验证。[Windows 7 字体清单](https://learn.microsoft.com/en-us/typography/fonts/windows_7_font_list) · [Windows 10/11 补充字体](https://learn.microsoft.com/zh-cn/windows/deployment/windows-missing-fonts)
- **macOS** 的华文楷体和华文仿宋可能需要下载，可用 `Songti SC` 和 `Heiti SC` 作中文回退。在 macOS 15.7.9 的 Chrome 中阻断外网后，主菜单「开始」从隶书回退到宋体，第一章地点字幕和对白分别命中本机的华文楷体和华文仿宋。[Apple 字体目录](https://developer.apple.com/fonts/system-fonts/) · [剧情字体设置](../game/shared/styles/story-fonts.css)
- **仓库已有字体** 合计 **6.58 MiB**。成就和任务标题离线时实际使用 `STXingkai.ttf`（3.83 MiB），`IPix.ttf`（2.75 MiB）未被运行页面引用。上面的新增体积均以此为基线。[本地行楷样式](../game/shared/styles/xingkai.css)
- **慢网** 下，即使正文最终选用系统字体，页头的远程样式表仍会推迟首屏。用本地端点模拟第一章的 Google Fonts 样式表，依次设置 0、1,800、0 毫秒响应延迟，首次内容绘制分别为 **40、1,812、36 毫秒**。这也是优先清理无效字体链接的原因。[第一章页面](../game/story/chapter-1/plot.html)
