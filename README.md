# 温故

个人学习工具：卡片记忆与间隔复习、题目集（错题、练习题）、测验与学习游戏。网页版和 iPhone / iPad App 都能用，多台设备自动同步。免费，无需注册。名称取自「温故而知新」。

**在线使用：<https://aizhang453-hash.github.io/wengu/>**

支持电脑与手机，手机上可「添加到主屏幕」。打开过一次后可离线使用。

<p align="center">
  <img src="docs/screenshots/desktop.png" alt="首页「今日」：新词、复习、错题与卡片集" width="860">
</p>

<p align="center">
  <img src="docs/screenshots/home.png" alt="手机上的首页" width="200">
  <img src="docs/screenshots/cards.png" alt="单词卡" width="200">
  <img src="docs/screenshots/learn.png" alt="学习模式" width="200">
  <img src="docs/screenshots/dark.png" alt="深色模式" width="200">
</p>
<p align="center"><sub>手机首页 · 单词卡 · 学习 · 深色模式</sub></p>

## 功能

| | |
|---|---|
| **今日** | 汇总当日新词、到期复习与待重做错题，一键开始；显示连续学习天数 |
| **卡片集** | 单词卡、学习（选择、判断、拼写、听写）、测试、学习游戏、标注图；支持格式、图片、录音与在线词典 |
| **间隔复习** | FSRS-6 算法；设置了每日计划的卡片集参与每日复习，其他卡片集可随时学习；每日新词（可按考试日期计算）、每日复习上限、目标记忆率、按个人记录优化参数；难记卡片与暂停 |
| **题目集** | 题目按「题目集」存放（像卡片集，如「AP微积分」「SAT 阅读」）；记录错题与练习题：材料、题目、选项、答案与解析；拍照后由 AI 识别并批量录入；题型统计与专项练习；批量删除、移到其他题目集；连续答对 3 次即为掌握 |
| **SAT** | 自己的 SAT 题库：从官方题库导出 PDF，连同提示词发给 AI，再把回复粘贴回来；同一个 Question ID 不会重复加入；照官方题库的样子选科目、分类，按难度、技能筛，选好就刷题 |
| **书斋** | 古诗文原文免费读（以前叫「阅读」），书架分四层：诗词（唐诗三百首、宋词三百首、千家诗）、经典与古文（论语、古文观止）、启蒙读物（三字经、百家姓、千字文、弟子规、声律启蒙、增广贤文、朱子家训、幼学琼林）、古典小说（西游记，一回一回读）；每日一首、搜索、收藏、目录里的「接着读」、简体 / 繁体、朗读；《古文观止》里 33 篇名篇有注释、译文、出自这篇的成语和名句；搜索也能搜成语；一键做成「接下句」「字词」「成语」卡片集来背 |
| **国际象棋** | 跟电脑下（8 个对手，每人一个分，从 250 到最强，会说话）；跟教练下（5 个教练，边下边教，走错了能收回）；复盘：每一步标出好坏（妙着、好棋、开局谱、最佳……失误、大错）、准确率、棋局等级、开局 / 战术 / 战略 / 残局、局势曲线，教练按自己的性格一步一步讲还会念出来，「下一页」「解析」，15 个技巧；棋从 chess.com 拿（填用户名）或粘贴棋谱；引擎是干鳕鱼（Stockfish 19） |
| **公共卫生** | 学习用的数学模型（数字是假设的，不是真实预测）。传染病：选一种病或自己设，看每天新增、住院、四类人、各年龄；按年龄分 9 组、5 个地方的接触数据；口罩、封城、隔离、疫苗四种政策和「跟不用政策比」；让电脑找最好的办法；运气（同一个设置跑很多次）；模拟好几年。另外还有 1978 年学校流感（拿真实数据让电脑找最合适的数）、谣言、蚊子传的病、僵尸、糖尿病 |
| **广播** | 全世界的网络电台：搜（台名、种类、城市、国家）、正在播放的大面板、睡觉定时、收藏（同步）、附近的台、热门；换页面接着响 |
| **邸报** | 打开 Yahoo 新闻：中文是香港 Yahoo 新闻，English 是 Yahoo News |
| **财经** | 打开雅虎财经：中文是香港雅虎财经，English 是 Yahoo Finance |
| **导入与导出** | Quizlet（粘贴或书签）、Excel、CSV、Anki 卡组（含复习进度）、拍照生成卡片；导出 Excel、CSV、Anki，打印，分享链接 |
| **统计** | 复习预测、学习记录、记忆率、卡片状态、学习时段分析 |
| **同步与备份** | 通过个人 GitHub 私有仓库在多设备间同步；备份文件导出与恢复 |
| **更多** | 文件夹、搜索、考前清单、深色模式；学习游戏、游戏厅（3D 弹珠台、文字人生模拟「人生草稿」）、学习陪伴「温温」 |

## 使用说明

### 导航

- 左上角 ☰：今日、题目集、SAT、书斋、邸报、财经、广播、统计；「更多」中为学习游戏、游戏厅、温温；底部为设置。
- 右上角「新建」：新建卡片集、导入卡片、新建题目集、记录错题、拍照录入错题、新建文件夹。

### 卡片集

- 卡片集页提供单词卡、学习、测试、游戏（配对、打陨石、方块、宝石），以及设置了标注图时的识图练习。
- 统计、加入文件夹、分享、复制为文本、导出、打印、重置进度、删除位于标题旁的「更多」中。
- 编辑页支持加粗、斜体、下划线、高亮，以及图片和录音；学习过程中也可随时编辑卡片。

### 复习

- 设置了每日计划的卡片集（或所在文件夹设置了计划）出现在「今日」中：每天安排新词，自评「会 / 不会」的卡片按 FSRS 安排复习。
- 未设置计划的卡片集（如课堂笔记）可随时学习，不安排每日复习；全部学过的卡片集可在卡片集页「加入每日复习」。
- 每日新词计划：固定数量，或按考试日期与剩余数量自动计算；考前若干天仅复习。
- 每日复习上限、目标记忆率与复习参数优化在「设置 › 复习」中调整。
- 自定义学习：加学新词、提前复习、重练今日遗忘、练习难记或星标卡片。

### 题目集（错题、练习题）

- 题目集：题按题目集存放，像卡片集一样，如「AP微积分」「SAT 阅读」「Il Postino 电影题」。左上角 ☰ 的「题目集」页列出所有题目集（也显示在「今日」下方，点右边的「全部」进去），点开后是其中的题目、题型分布、今日待重做与专项练习；题目集可在标题旁的「更多」中重命名或删除（连同其中的题目）。
- 手动记录：选择题目集，填写材料、题目、图片、选项（或填空答案）、我的答案、解析、题型。SAT 题型可自动识别。
- 拍照录入：复制提示词，连同题目照片发给 Claude、ChatGPT 等 AI，再将回复粘贴回来；做错的题和未作答的练习题均可录入。信息不完整的题目会逐题打开以便补充。
- 重做按 FSRS 安排：做错的题次日开始，未作答的练习题当日即可练习；连续答对 3 次即为掌握；可按题型专项练习。
- 批量操作：点击「选择」后勾选题目，或先按题型筛选、搜索，再「全选」，可删除或移到其他题目集。
- v1.49 以前记录的题目会自动分组：题型写成「AP微积分·乘法法则」的归入「AP微积分」（题目集中只显示「乘法法则」），SAT 题型归入「SAT 阅读写作」「SAT 数学」，其余以题型为名；没有题型的归入「未分类」。v1.42 以前的旧题目集也会恢复为同名的题目集。

### SAT

- 在左上角 ☰ 的「SAT」。温故里不带任何官方的题，题库是自己导入、只存在自己的设备和同步数据里的。
- 导入：在 College Board 的题库里挑好题、导出 PDF；在温故点「导入题目」→「复制提示词」，跟 PDF 一起发给 AI（Claude、ChatGPT 等）；把 AI 的回复粘贴回来，点「加入」。每道题按 PDF 上的 Question ID 认，已经有的不会重复加入（同一批里重复的也跳过）。答案照 PDF 上的 Correct Answer；解析让 AI 用自己的话写中文，不照抄官方的。题多的可以让 AI 分几次写，每次粘贴一次。
- 有图的数学题：AI 会在题目后面写「(见图)」，导入时可以先放上截图，以后也可以在「编辑」里加。
- 刷题：照官方题库的样子，先选科目、勾分类，点「找题」；题目表里能按难度、技能筛，能勾选题、按难度 / 分类 / 技能排序。点「开始刷题」做勾了的题（没勾就做全部），选了答案马上出对错和解析，也可以勾「显示正确答案和解析」直接看；键盘 A–D 选，← → 换题。不排复习。没做完就退出的，下次点上面的「继续做题」接着做（做到哪跟着同步，换一台设备也能接着做）。
- SAT 的题不出现在「题目集」和「今日」里。

### 书斋（书库）

- 书架：十四本书分四层——诗词、经典与古文、启蒙读物、古典小说，书竖着立在书架上，点书看简介和目录。原文来自开源项目 chinese-poetry，繁体的自动转成简体显示（宋词原本是简体，繁体是转回去的）；读一篇时可以切换，个别字可能转换有出入。整理时核对过资料：宋词丢掉的生僻字照《全宋词》补回，《千家诗》的错字照《唐诗三百首》改正（原来的写法记在注里），写错的作者对照维基文库改正，《宫词》两首被资料合成一篇的拆开了，版本注释放在正文下面。
- 古典小说：现在有《西游记》一百回，原文来自维基文库，对照古登堡计划（Project Gutenberg）的本子核对过（两份是同一个来源，一百回里连续四个字以上不一样的只有 10 处，都是维基文库对）。用的是清代流传的本子：第九回「陈光蕊赴任逢灾」讲唐僧的身世，是清代加进去的（现在常见的人民文学出版社版以明代世德堂本为底本，把这一回放在附录），书里写明了。小说很大，一回一个文件，读到哪回才下载哪回（离线时读过的回还能看）；App 里全部装好。小说先只放原文，不做卡片，搜索只搜回目。由 `tools/novel.mjs` 生成。
- 读：点书进目录，「接着读」回到上次读到的地方；按 ← → 换篇；可以调字号、朗读。
- 每日一首：每天从《千家诗》里选一首，显示在「今日」和书架上，每台设备上是同一首；节日那天换成节日的诗。
- 节日的诗：春节、元宵节、清明节、端午节、七夕、中秋节、重阳节、冬至、除夕当天，「每日一首」换成这个节日的诗（如中秋是苏轼《水调歌头·明月几时有》）。清单在 `js/library/festivals.js`，手写的；每年哪天照香港天文台的「公历与农历日期对照表」（2000–2100 年，`tools/festival-days.mjs` 生成 `js/library/festival-days.js`），不用浏览器自带的农历（有几年差一天，如 2027 年春节）。
- 搜索：在书架上按题目、作者、句子或成语找。
- 收藏：读一篇时点「收藏」，在书架下方找到。收藏和读到哪会跟着多设备同步、备份。
- 读音：通假字、古文多音字、姓的特别读音在字上方标拼音（照现在的语文课本），朗读也按这个念；清单在 `js/library/readings.js`，手写的。
- 注释和译文：《古文观止》里 33 篇名篇（语文课本里的《出师表》《桃花源记》《岳阳楼记》《师说》《赤壁赋》《过秦论》等，和成语多的《进学解》《冯谖客孟尝君》等），要注释的词下面画虚线、标号，点一下在页面底下看解释，正文下面列出全部注释；「译文」打开后每段下面跟着白话译文。注释照课本的讲法，有两种讲法的写「一说」；注释和译文都是温故自己写的，不抄别人的，对照维基文库、古诗文网核对过。在 `js/library/yizhu/guwen.js`，手写的。「注释」「译文」开关记在这台设备上。
- 唐诗宋词的注释和译文：《唐诗三百首》《宋词三百首》《千家诗》里语文课本要背的诗（照教育部课程标准的「古诗文背诵推荐篇目」，书库有的小学、初中、高中一共 66 首，如《静夜思》《登鹳雀楼》《春望》《水调歌头·明月几时有》《琵琶行》《蜀道难》《声声慢》），跟《古文观止》一样有注释和一行对一行的译文。两本书都收的（《静夜思》《枫桥夜泊》等）注释共用。《千家诗》220 首全部做完了（v1.61）。有的诗还有「创作背景」：什么时候、为什么写的，没有可靠说法的不写。在 `js/library/yizhu/tangshi.js`、`songci.js`、`qianjiashi.js`，手写的。
- 成语和名句：这 20 篇正文下面列出出自这篇的成语、名句和词语（只收出自这篇的，化用别的书的写明「语本……」），点「看原文」跳到那一段并标出那几个字；还有「知道吗」，写相关的常识，有的能点过去读书库里相关的那篇。在书架上也能搜成语，找到出处。
- 做成卡片背：「接下句」是正面一句、背面下一句（诗的第一张是「题目第一句」），「整首 / 整段」是正面题目、背面全文，有注释的篇还能做「字词」（正面是注释的词和它在的那一小句，背面是解释）和「成语」（正面成语，背面意思和出处原句）；可以只做这一篇，也可以整本做成一个卡片集。

### 邸报

- 在左上角 ☰ 的「邸报」，点了选「中文」（香港 Yahoo 新闻；Yahoo 没有简体中文版）或「English」（Yahoo News），在新的网页里打开。
- v1.92 以前是温故自己的新闻页（快讯、报道、每日猜词……）；天气栏、今日一图、历史上的今天搬到了首页，每日猜词和报道里点词查意思去掉了。

### 首页的天气、今日一图、历史上的今天

- 在首页「今日」的最下面。
- 天气栏照报纸的天气版：今天的详细情况（体感、降水概率、风、湿度、紫外线、空气质量、日出日落、月相、昨天的气温）、生活提示（穿衣、带伞、防晒）、以后 7 天、世界大城市的天气。没填过地方时点「填城市看天气」，可以填城市，也可以用现在的位置；以后点「换城市」换（天气来自免费的 Open-Meteo；城市名来自 BigDataCloud；位置只留到两位小数，存在这台设备上）。
- 「今日一图」是维基共享资源每天选的一张照片，写着作者和许可，中文说明来自中文维基百科的「每日图片」；「历史上的今天」是维基百科编者挑的几件事。

### 新闻自动更新

- 首页的今日一图和历史上的今天由 `tools/news.mjs` 拿：GitHub Actions 每 15 分钟跑一次（`.github/workflows/news.yml`），放到仓库的 `news` 分支（`latest.json`，每次整个覆盖）。温故从 GitHub 拿（拿不到再试 jsDelivr），存在这台设备上，断网也能看上次的。在 GitHub 的 Actions › 新闻 › Run workflow 可以马上更新一次。
- `tools/news.mjs` 还在拿以前邸报的快讯和报道（`latest.json` 的 `items` 和一篇一个的全文 `a/`）、以前财经页的财经新闻（`fin`），旧版的温故还在用。来源是逐家核对过条款选的（见 `tools/news.mjs` 开头）。
- GitHub 的定时靠不住，所以每次拿完新闻自己排下一次（「接力」：先在仓库 Settings › Environments 的 `news-wait` 环境里等 14 分钟）。要停就在 Actions › 新闻 里 Disable workflow；接力断了，手动 Run workflow 一次就又接上。新闻一个小时没更新时，首页最下面会提醒网站的主人（同步设置用的是放网站的那个 GitHub 账号的设备才看得到），点提醒里的链接直接到那一页。
- 卫报的 API 要密钥：在卫报开放平台免费申请，放进仓库 Settings › Secrets and variables › Actions，名字是 `GUARDIAN_API_KEY`。没有密钥就不拿卫报，别的照常。

### 财经

- 在左上角 ☰ 的「财经」，点了选「中文」（香港雅虎财经）或「English」（Yahoo Finance），在新的网页里打开。
- v1.93 以前是温故自己的财经页（金价、汇率、财经新闻）。

### 广播

- 在左上角 ☰ 的「广播」。上面搜电台（台名、种类，比如 BBC、中国之声、jazz；也能搜地方：城市名列出附近的台，国家名列出那个国家的台），没搜的时候列「收藏」「附近的台」（按首页天气定的地方，方圆 80 公里）和「热门」（一个列表：听的人最多的中文台在前，后面接全世界的）。点一个台就放，再点暂停；☆ 收藏。收藏跟着卡片同步。
- 放着的台在广播页最上面有大面板：播放 / 暂停、收藏、「定时停」（15 / 30 / 60 分钟后自己停）、音量（电脑上）、关掉。
- 电台目录来自 [Radio Browser](https://www.radio-browser.info/)（免费、大家一起维护）；放的是电台自己的直播，只列 https 的。
- 换到别的页面广播接着响，屏幕最下面浮着播放条（全屏的游戏页上不显示）。锁屏、耳机的按钮也能暂停。iPad App 锁屏时也接着响。

### 国际象棋

- 在左上角 ☰ 的「国际象棋」。
- 「跟电脑下」：8 个对手，每人一个分（相当于 chess.com 快棋的分）：小豆 250、托马斯爵士 500、小雨 800、周大爷 1100、卢卡斯 1400、哈桑 1800、娜塔莎奶奶 2200、西萨最强。每人有自己的性格、下法（爱吃子、爱用马、爱弃兵……）和爱走的开局，下棋时会说话、会变表情。能拖着走，也能先点子再点格子；悔棋、提示、翻转棋盘、认输。没下完离开了，下次接着下（跟着同步）。
- 「跟教练下」：5 个教练（伊莎贝拉夫人、普丽娅、皮埃尔、程老师、凯；复盘完一盘以后还有彩蛋温温），难度分休闲、均势、挑战（按你的分 −200、±0、+200）。教练边下边教：对方要吃你的子、要将死你会先提醒；你走错了马上说为什么，可以「收回重走」。
- 你的分：填了 chess.com 用户名的，先用你在 chess.com 快棋的分，以后每下完一盘按 Elo 算法涨落（没填的从 800 分开始）。
- 对手的分是校准过的：1400 分照 Lichess 公开的真人棋局，调成在局面还接近时犯错的比例跟同水平的真人差不多（Lichess 的分照 ChessGoals 的对照表换成 chess.com 的分）；别的分数让相邻的对手互相下几百盘，调到强的那个赢的比例跟分差对得上。低分的几个比同分的真人随手走得多一些。
- 「复盘」：电脑把每一步都看一遍（一盘四五十步大约半分钟，等的时候教练讲国际象棋小知识），然后给每一步标好坏，每种一个图标：!! 妙着（弃子还是最好的一步）、! 好棋（只有这一步好）、开局谱（开局谱上的标准走法，常见的开局有中文名）、★ 最佳、很好、还行、?! 不太好、? 失误、✕ 错失良机、?? 大错。
  - 总结：双方准确率、每种好坏几步、棋局等级（这盘下得像多少分的人）、开局 / 战术 / 战略 / 残局各下得怎样，教练一两句话总结。
  - 「开始回顾」以后按「下一页」只看关键的步（离开开局谱的那步、好棋、走错的步、能领技巧分的步、终局）；◀ ▶ 或键盘左右键一步一步看。
  - 教练按自己的性格讲每一步（伊莎贝拉夫人温柔、普丽娅简短、皮埃尔爱开玩笑、程老师严格、凯像主播），还会念出来（气泡右上角能关）；认得出梯子杀、底线杀、闷杀这些将死。
  - 「正着」把更好的走法走出来；「解析」把电脑想的几步一步步走出来，每步讲一句。也能在棋盘上自己试别的走法，电脑当场说好不好。棋盘上下有吃掉的子和多几分，右边有局势曲线（点了跳到那一步）。
  - 技巧：复盘自己的棋时，下出好习惯的一步（吃回来、占中心、将军、捉双、兵升变……一共 15 个，分五类）就领 1 分，攒够了就学会，同一类的下一个打开；复盘页右上角「技巧」看全部，每个配一张小棋盘示意图。
- 棋从哪来：填上 chess.com 的用户名，列出最近两个月下的棋（用 chess.com 公开的接口，不用登录）；或者「粘贴棋谱」（PGN，Lichess 等网站都能导出）；跟电脑下完的也能复盘。下过、复盘过的棋留最近 60 盘，跟着同步。
- 「分析」：自己在棋盘上随便走。右边「浏览」是开局浏览器：这个局面大家都怎么走、每步走过几盘、白赢和棋黑赢各几成，能选大师或几个分数段的人；「分析」是电脑想的几条走法。
- 复盘时讲解的教练在首页「换教练」里换。人物都是编的，没有用真人。
- 引擎是 [Stockfish 19](https://stockfishchess.org/)（「干鳕鱼」）的网页版：默认轻量版（1.8 MB）；设置里能换成完整版（99 MB，更强，点了才下载，只存在那台设备上）。走法写成中文棋书的样子：王、后、车、象、马、兵（马f3、象×c4）。

### 公共卫生

- 在左上角 ☰ 的「公共卫生」，六页：传染病、1978 年学校流感、谣言、蚊子传的病、僵尸、糖尿病。每页都是左边结果和图、右边能收起来的设置。
- 「传染病」：上面选一种病（新冠早期、季节性流感、1918 年大流感、麻疹）或「自己设」；左边是结果和图（每天新增、住院、四类人、各年龄、运气），图上手指或鼠标指着看那天的数；右边是设置（病、住院和去世、人口、防控政策、运气、好几年）。
- 模型：人按年龄分 9 组（0–9 岁……80 岁以上），分成没得过、潜伏、生病、隔离、住院、好了、去世、打了疫苗几类；床位不够时，没床的重病人更容易去世。
- 选病时：R0 和「一代传一代几天」照那种病，「一代传一代」的天数潜伏、生病各算一半；「比新冠早期严重几倍」调到被传染的人里去世的比例跟那种病差不多。非典、埃博拉、天花去世的比例太高，这个模型做不出来。
- 「运气」：同一个设置跑很多次，每一小段时间里谁被传染、谁好了都像掷骰子；在后台算，不卡网页。
- 「让电脑找最好的办法」（在防控政策里）：封城哪天开始最好、看住院人数开开关关、疫苗先给谁打。
- 「1978 年学校流感」：英国一所寄宿学校 763 个男生、14 天每天卧床几人的真实数据。拖滑块让模型的线贴近黑点，或者点「让电脑找最合适的数字」（误差平方和最小，Nelder–Mead）。简单模型：卧床的人会传染别人；细模型：卧床以前传染别人、卧床以后被隔开，每段拆成 5 道门，同时对上卧床和恢复期两组数。
- 「谣言」：没听过、在传、听过不传了、先看到辟谣四类人（Maki–Thompson 模型）；能加「慢慢没兴趣」和辟谣。
- 「蚊子传的病」：登革热、疟疾或自己设；人和蚊子各分几类（Ross–Macdonald 模型加潜伏期）；三种灭蚊办法：清积水、喷药、蚊帐和驱蚊水。
- 「僵尸」：照 Munz 等 2009 的论文；能加复活、解药、每隔几天集中消灭。
- 「糖尿病」：中国的人按一岁一组，分血糖正常、糖尿病前期、糖尿病，一年一年往后算到 2100 年；用全国调查倒推每个年龄每年变病的机会；能加前期的人少吃多动、全民预防。
- 模型照作者自己用 R 写的传染病模型改写成 JavaScript；`tools/health-data.R`、`tools/health-more.R` 从 R 版导出资料（`js/health/data.js`、`places-prem.js`、`school-data.js`、`ncd-data.js`）和用来核对的结果（`tests/fixtures/health-r.json`、`health-more-r.json`），`tests/health-model.test.js`、`tests/health-more.test.js` 拿 JavaScript 版算的跟 R 版比。

### 导入

- 粘贴 Quizlet 导出的文本，或使用 Quizlet 一键导入书签（设置 › 其他）。
- 选择 Excel、CSV、Anki 卡组（.apkg / .colpkg）文件；Anki 卡组可保留复习进度，含进度的卡组自动开启每日计划。
- 拍照生成：复制提示词，连同单词表或笔记的照片发给 AI，再将回复粘贴到「导入」中。也支持 AI 返回的表格。

### 同步与备份

- 多设备同步：在「设置 › 同步与备份」中按步骤连接个人 GitHub 私有仓库；其他设备可扫码接入。修改会自动合并，不会互相覆盖。
- 备份：导出包含图片与录音的备份文件；恢复时与现有数据合并。

## iPhone / iPad App

温故也可以装成 iPhone / iPad 上的 App（`ios/` 文件夹；同一个 App 支持 iPhone 和 iPad）。目前没有上架 App Store，需要用 Mac 上的 Xcode 装到自己的设备上：

1. 在 Mac 上打开 `ios/Wengu.xcodeproj`。
2. Xcode 菜单 › Settings › Accounts 中登录自己的 Apple ID。
3. 左侧选中项目 Wengu › Signing & Capabilities，Team 选择自己的账号（Personal Team）。如提示 Bundle Identifier 不可用，在末尾加几个字母即可。
4. 用数据线连接 iPhone / iPad，在设备的「设置 › 隐私与安全性 › 开发者模式」中打开并重启。
5. Xcode 顶部选择自己的设备，点击 ▶ 运行。首次运行需在设备的「设置 › 通用 › VPN 与设备管理」中信任该开发者。

注意：

- **App 与浏览器中的卡片分开保存。** 要在 App 中使用已有卡片，请在电脑的「设置 › 同步与备份」中显示二维码，用 iPhone / iPad 的相机扫描，在打开的网页中点击「在 App 中连接」；也可以用备份文件恢复。
- 删除 App 会同时删除 App 中的卡片，请开启多设备同步或定期备份。
- 使用免费 Apple ID 安装的 App 7 天后无法打开，用 Xcode 重新运行一次即可（卡片不会丢失）。加入付费的 Apple 开发者计划后为一年。
- 网站更新后，App 需要用 Xcode 重新运行一次才会更新。
- 别人发来的分享链接会在浏览器中打开，点击「在 App 中导入」即可导入到 App。

## 常见问题

**数据保存在哪里？**
保存在当前设备的浏览器中，不会上传。更换设备或清除浏览器数据前，请导出备份或开启多设备同步。

**iPhone 上朗读没有声音？**
请关闭手机侧边的静音开关；如仍无声，可在「设置 › 辅助功能 › 朗读内容 › 声音」中下载语音。自行录制的音频不受影响。

**如何更新到新版本？**
联网时打开即为最新版本。已添加到主屏幕的，完全关闭后重新打开即可。

## 更新记录

当前版本 **v1.87.4**，详见 [CHANGELOG.md](CHANGELOG.md)。

## 开发

需要 [Node.js](https://nodejs.org/)：

```sh
npm start        # 本地运行：http://localhost:8000
npm test         # 运行测试
npm run sw       # 新增 js 文件后，更新离线缓存清单
node tools/library.mjs <原文文件夹> <opencc-js 的 full.js>   # 重新生成书库（一般不用；要先下载 chinese-poetry 和 opencc-js，放哪些文件见脚本开头）
node tools/news.mjs   # 拿新闻，写成 news/（自己电脑上的新闻页先用这个；平常是 GitHub Actions 跑）；有 GUARDIAN_API_KEY 才拿卫报；繁转简要 opencc-js（npm install --no-save opencc-js@1.4.2）
```

直接打开 `index.html` 无法运行（浏览器不允许从本地文件加载 JavaScript 模块），请使用上述本地服务器。

<details>
<summary><b>代码结构</b></summary>

- `index.html`、`css/style.css`：页面与样式（颜色等定义为变量，深色模式另有一套）
- `js/app.js`：入口与路由；`js/dom.js`：元素、提示、对话框、菜单等基础组件
- `js/views/`：各页面
  - `home.js` 今日、`set.js` 卡片集、`folder.js` 文件夹、`settings.js` 设置、`menu.js` 菜单与新建菜单、`search.js` 搜索
  - `edit.js` 编辑卡片集、`fileimport.js` 文件导入、`export.js` 导出、`cardedit.js` 卡片快速编辑、`aiprompt.js` 提示词按钮
  - `cards.js` 单词卡、`learn.js` 学习、`exam.js` 测试、`review.js` 今日复习、`plan.js` 计划与复习设置对话框、`optimize.js` 参数优化、`stats.js` 统计、`diagram.js` 标注图
  - `mistakes.js` 题目集（v1.63 以前叫错题集；所有题目集、一个题目集）、`mistakeedit.js` 记录与编辑、`mistakereview.js` 重做、`mistakeimport.js` 拍照录入、`sat.js` SAT（选题、题目表、一道题、导入）
  - `gamehub.js`、`gameshell.js`、`match.js`、`blast.js`、`blocks.js`、`gems.js`、`gamequiz.js`：学习游戏；`arcade.js`、`pinball.js`、`draft.js`：游戏厅
  - `share.js` 分享、`quizlet.js` Quizlet 书签、`sync.js` 同步设置、`pet.js` 温温、`examlist.js` 考前清单、`read.js` 阅读（书架、目录、读一篇、每日一首）、`homedaily.js` 首页的天气、今日一图、历史上的今天
- 数据与逻辑
  - `js/store.js` 存储；`js/merge.js` 合并；`js/sync.js` GitHub 同步；`js/backup.js` 备份；`js/media.js` 图片与录音（IndexedDB）
  - `js/srs.js` 间隔复习（`js/vendor/fsrs.js`：ts-fsrs，MIT）；`js/plan.js` 每日计划；`js/revlog.js` 复习记录；`js/optimize.js`、`js/optimize-worker.js` 参数优化（改写自 fsrs-rs，BSD-3-Clause）
  - `js/questions.js` 出题；`js/learn.js` 学习模式；`js/exam.js` 测试；`js/grade.js` 判分；`js/scope.js` 学习范围；`js/custom.js` 自定义学习；`js/stats.js` 统计
  - `js/reading.js` 阅读：拿书、搜索、做卡片、每日一首、收藏和读到哪；`js/library/` 书的原文（`books.js` 书目，简体在 `js/library/`、繁体在 `js/library/hant/`，由 `tools/library.mjs` 从 chinese-poetry 生成，宋词的缺字照《全宋词》补；`readings.js` 读音、`yizhu/` 注释和译文是手写的）
  - `js/chess.js` 国际象棋：打分、每一步的好坏、准确率（规则用 `js/vendor/chess.js`：chess.js，BSD-2-Clause）；`js/chessdata.js` 分数、存的棋局怎么清理和合并；`js/chessengine.js` 干鳕鱼引擎（`js/vendor/stockfish/`：Stockfish 19，GPL-3.0）；`js/chesscom.js` 从 chess.com 拿棋和分数；`js/chesscoach.js` 讲解的话（跟教练下时）；`js/chessvoice.js` 复盘时每个教练的说法；`js/chessbook.js` 开局谱（`js/chessbook-data.js` 由 `tools/chess-book.mjs` 生成）；`js/chessskills.js` 技巧；`js/chessexplorer.js` 开局浏览器（资料在 `js/explorer/`）；`js/chesspeople.js` 对手和教练（性格、说的话）；`js/chessbot.js` 对手按分数怎么走（校准过的参数、爱好、开局）；`js/views/chess.js` 页面，`js/views/chessboard.js` 棋盘，`js/views/chessface.js` 人物头像，`js/views/chessicons.js` 好坏和技巧的图标；`img/chess/` 棋子图
  - `js/radio.js` 广播：Radio Browser 搜电台、热门、收藏；`js/views/radio.js` 广播页，`js/views/radiobar.js` 底下的播放条（换页面接着响）
  - `js/weather.js` 首页的天气（Open-Meteo）
  - `js/news.js` 从 news 分支拿 `latest.json`、存在 IndexedDB；`tools/news.mjs` 从各家的 RSS、央视的新闻列表、卫报的 API 和维基百科拿（GitHub Actions 每 15 分钟跑一次：`.github/workflows/news.yml`）
  - `js/mistakes.js` 错题与题目集（含旧题目的自动分组）；`js/sat.js` SAT 题库（导入、按 Question ID 去重、官方的分类和技能、题目表的筛选和排序）；`js/mistakeimport.js` 错题的 AI 识别；`js/cardimport.js` 卡片的 AI 识别；`js/aitext.js` 从 AI 回复中提取 JSON、转换 LaTeX；`js/quiz.js` 旧题目集转换
  - `js/parse.js` 粘贴文本；`js/cardfile.js` 文件导入导出（`js/xlsx.js`、`js/csv.js`、`js/anki.js`、`js/zip.js`、`js/sqlite.js`、`js/vendor/fzstd.js`：MIT）
  - `js/games.js`、`js/blocks.js`、`js/gems.js` 游戏规则；`js/pinball.js`、`js/pinball3d.js`（`js/vendor/three.js`：MIT）、`js/pinart.js`、`js/pindmd.js`、`js/pinsound.js` 弹珠台；`js/draft.js`（规则）、`js/draftdata.js`（出身、事件、路口、结局）人生草稿；`js/arcade.js` 游戏厅的成绩与进度
  - `js/speech.js` 朗读；`js/recorder.js` 录音；`js/sound.js`、`js/unlock.js` 音效；`js/dict.js` 词典；`js/rich.js` 文字格式；`js/cardview.js` 卡片显示；`js/diagram.js` 标注图；`js/search.js` 搜索；`js/print.js` 打印；`js/share.js` 分享链接；`js/quizlet.js` 书签；`js/qr.js`（`js/vendor/qrcode.js`：MIT）二维码；`js/scan.js` 认二维码（`js/vendor/jsqr.js`：jsQR，Apache-2.0）；`js/pet.js` 温温；`js/examlist.js` 考前清单
- `sw.js`、`manifest.webmanifest`：离线使用与添加到主屏幕
- `ios/`：iPhone / iPad App。App 本身只是一个网页框（`WebViewController.swift`），编译时 `copy-web.sh` 按 `sw.js` 的清单把网页文件复制进 App；网页通过 `js/platform.js` 判断是否在 App 中。`make-icon.swift` 生成 App 图标
- `tests/`：测试；`docs/screenshots/`：说明中的截图

</details>

## 许可证

[PolyForm Strict 1.0.0](LICENSE)：可查看代码、个人使用，不可修改后再发布或商用。
城市名找地方用 [OpenStreetMap](https://www.openstreetmap.org/copyright) 的 Nominatim（地名 © OpenStreetMap 的贡献者）和 Open-Meteo 的地名搜索（`js/places.js`）。
首页的「今日一图」「历史上的今天」来自[维基百科](https://www.wikipedia.org/)和[维基共享资源](https://commons.wikimedia.org/)：文字是 CC BY-SA 4.0，每张图按它自己的许可（页面上写着作者和许可）。
新闻（仓库的 `news` 分支）的版权归各家：美国之音、NASA 的是美国政府的作品；自由亚洲电台的按它的条款转载（Copyright © 1998-2023, RFA. Used with the permission of Radio Free Asia）；卫报的来自卫报开放平台（Powered by The Guardian，仅供个人、非商业阅读）；快讯和财经新闻的各家只有标题和链接。
书库原文（`js/library/`）来自 [chinese-poetry](https://github.com/chinese-poetry/chinese-poetry)（MIT，许可原文见 `js/library/LICENSE-chinese-poetry.txt`），简体由 OpenCC 转换。
国际象棋的引擎是 [Stockfish](https://github.com/official-stockfish/Stockfish) 19 的网页版（[Stockfish.js](https://github.com/nmrugg/stockfish.js)，`js/vendor/stockfish/`），按 GPL-3.0 发布（许可原文见 `js/vendor/stockfish/COPYING.txt`，来源和源代码见同一文件夹的 `README.txt`），是单独的程序，温故只是跟它传话；棋子图是 Cburnett 画的那一套（维基共享资源，BSD 许可，见 `img/chess/LICENSE.txt`）；规则库 chess.js（BSD-2-Clause，许可原文在 `js/vendor/chess.js` 开头）；开局谱来自 Lichess 整理的 [chess-openings](https://github.com/lichess-org/chess-openings)（公有领域 / CC0），中文开局名是温故自己翻的。开局浏览器的统计（`js/explorer/`，只有数字，没有放棋局）是用这些棋算的：[Lichess 开放棋局库](https://database.lichess.org/)的网上计分棋（CC0）和比赛直播棋局（[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)，所以 `js/explorer/master/` 也按 CC BY-SA 4.0 给别人用）、KingBase Lite 2019（[archive.org](https://archive.org/details/KingBaseLite2019)）、[PGN Mentor](https://www.pgnmentor.com/files.html) 的名人棋局；`tools/chess-explorer.mjs` 算。
公共卫生的资料：人口来自联合国《世界人口展望 2019》（CC BY 3.0 IGO）；接触数据是上海的接触调查（Zhang 等，[Zenodo 10.5281/zenodo.3878754](https://doi.org/10.5281/zenodo.3878754)，CC BY 4.0）、英国的 POLYMOD 调查（Mossong 等，[Zenodo 10.5281/zenodo.3874557](https://doi.org/10.5281/zenodo.3874557)，CC BY-NC 4.0），三个「推算」的地方来自 Prem 等 2021（[synthetic-contact-matrices](https://github.com/kieshaprem/synthetic-contact-matrices)，GPL-3.0，单独放在 `js/health/places-prem.js`，也按 GPL-3.0 给别人用）；各年龄住院、去世的比例来自 [Verity 等 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7158570/)；几种病的 R0、代间隔、去世比例来自 [Biggerstaff 等 2014](https://pmc.ncbi.nlm.nih.gov/articles/PMC4169819/)、[Vink 等 2014](https://academic.oup.com/aje/article/180/9/865/2739204)、[美国疾控中心](https://www.cdc.gov/flu/about/burden/index.html)、[Taubenberger 和 Morens 2006](https://pmc.ncbi.nlm.nih.gov/articles/PMC3291398/)、[Li 等 2020](https://pubmed.ncbi.nlm.nih.gov/31995857/)、[Lipsitch 等 2003](https://pmc.ncbi.nlm.nih.gov/articles/PMC2760158/)、世界卫生组织等。1978 年学校流感的数据来自《英国医学杂志》1978 年 3 月 4 日的报告「Influenza in a boarding school」（[PMC1603269](https://pmc.ncbi.nlm.nih.gov/articles/PMC1603269/)），原文只有图，每天的数字是 De Vries 等 2006《A Course in Mathematical Biology》从图上读的（R 的 [outbreaks](https://github.com/reconverse/outbreaks) 扩展包，MIT）。谣言模型照 Daley 和 Kendall 1964（[doi:10.1038/2041118a0](https://doi.org/10.1038/2041118a0)）、Maki 和 Thompson 1973、[Sudbury 1985](https://www.cambridge.org/core/journals/journal-of-applied-probability/article/abs/proportion-of-the-population-never-hearing-a-rumour/F9EE12882FFF0F34E0F5E743D3E4177B)；蚊子传的病照 [Smith 等 2012](https://pmc.ncbi.nlm.nih.gov/articles/PMC3320609/) 的 Ross–Macdonald 模型，登革热的潜伏期和在蚊子身体里的天数来自 [Chan 和 Johansson 2012](https://pmc.ncbi.nlm.nih.gov/articles/PMC3511440/)，别的数是假设的；僵尸照 Munz 等 2009「When Zombies Attack!」。糖尿病：人口、去世比例、出生来自联合国《世界人口展望 2024》（CC BY 3.0 IGO），各年龄有糖尿病和前期的比例来自 [Li 等 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7186854/)（BMJ，表 3），糖尿病人去世风险的倍数来自 [Bragg 等 2017](https://doi.org/10.1001/jama.2016.19720)，前期回到正常的速度照 [Tabák 等 2012](https://pubmed.ncbi.nlm.nih.gov/22683128/)，少吃多动的效果来自大庆研究（[Li 等 2008](https://pubmed.ncbi.nlm.nih.gov/18502303/)）。
第三方代码按其各自许可：`js/vendor/` 中的 ts-fsrs、fzstd、qrcode-generator、three.js（均为 MIT）；`js/optimize.js` 改写自 fsrs-rs（BSD-3-Clause，许可原文见文件末尾）。
