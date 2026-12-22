# Christmas-lulu · 一封冬日来信

**For XSY · A Winter Letter**

> **当前分支 `experience/winter-interactive` 是体验 01–10F 的公开源码快照。** 以 24A 为起点，未合入 `main`，不代表正式版审核通过或网站已部署。桌信使用[示例文案](src/content/WinterNote.js)与系统字体。本页后面的阶段记录和历史画面以主线为准。

### 体验分支试玩

启动方式见[本地运行](#本地运行)。默认进入体验 10F（毕宿五光学四芒星尖、昴星团反射星云、金牛座星脉流光、鼻尖旋转六瓣雪晶、木屋台灯浮尘与树聚散双色流光，并完整承接 10E 八芒星冕与岸冰回光、10D 暮雪星息/冰溪/擦霜融冰金边、10C 银湖裂纹炊烟与 10B 22 关节自然陪伴金毛幼犬）。右上角菜单可切换暮夜、开启风雪声、查看阅读与保存操作。声音默认关闭。

- **拍照与回看**：保存树景，在回看中固定一面；再保存同尺寸雪晶近景即可翻看、分别保存或拼成双景图。只有满足条件的树景支持回到拍摄机位，时间与天色不会回退。
- **林间木屋**：等雪松聚合后点木屋，或在菜单选择「沿雪径去木屋」。拂开茶杯旁的霜，松手后点信封。可用 `?edition=08&visit=cabin&sky=night` 直达窗前。
- **星空与湖岸**：在树下菜单或读完桌信后选择「抬头看星」，触碰暖橙星，等星座显名后选择「去湖边」。在开阔水面划动可拨散倒光。用 `?edition=08&view=stars` 或 `?edition=08&view=lake` 直接对照。
- **雪岸寻踪与自然陪伴（10B）**：从 `?view=lake` 点右下方爪印、从爪印向左拖，或按右方向键入林。可用 `?view=shore` 直达小金毛、`?view=snow` 直达接雪、`?view=together` 直达共同观星。轻点额/颊为克制回应，从额头滑向耳边或按 `H` 进入眼→耳根→耳尖→头→胸分层慢抚并拂去头顶积雪；点鼻尖或按 `N` 接雪甩头；点毕宿五或按 `T` 共同观星；按 `G` 或双击轻点明确招呼；用「保存雪岸」拍照，按 `Esc` 逐层返回。`?view=shore&puppy=still` 可查看静止幼犬。

版本参数用于兼容体验，不负责切换动物：当前版本设置 `edition=09` 也会看到幼犬。小鹿版请在独立目录检出 [e3036a4](https://github.com/05T1925/Christmas-lulu/commit/e3036a4ea06b5161ac610ad6e24454774b3cb4a1) 后运行。精确追溯各版请使用[分批提交记录](ROADMAP.md#独立体验分支)。本分支不附带个人原件、手写字体子集或本地验收录屏。

远看是一棵落满星尘的树。点开树旁那片发亮的雪晶，再靠近一些，就能在六个晶尖上读到藏起来的名字。

[体验指南](#体验指南) · [本地运行](#本地运行) · [渲染架构](#渲染架构) · [验证与复现](#验证与复现) · [开发路线](ROADMAP.md)

[![银白雪原上的粒子圣诞树，树顶是一颗暖色星，下方是 XSY 与 Merry Christmas 落款](public/assets/og-xsy.jpg)](artifacts/deliverables/xsy-winter-letter.png)

这是一张用 **Three.js、GLSL 和原生 JavaScript** 制作的互动圣诞卡。浏览器实时绘制雪景，镜头可以从远山和树冠一直推到一片雪晶。选好视角后，还可以把这一刻保存为 PNG 明信片。作品不需要后端服务。

## 体验指南

第一次打开，可以先点 **Aa → 冬日信导览**。镜头会依次经过雪原全景、主树细粒、XSY 签名雪，最后回到聚字与祝福。想自己探索，随时可以接管镜头。

| ① 找到树旁的亮点 | ② 点开签名雪 | ③ 放大看晶尖 |
| :---: | :---: | :---: |
| ![折幕极光下，主树右侧有一片亮雪晶](artifacts/reviews/phase-21/mobile-390-tree.png) | ![上方起笔，顺时针点亮 X、S、Y](artifacts/reviews/phase-21/mobile-390-flake.png) | ![晶尖刻字、银色冰窗和晶脊](artifacts/reviews/phase-21/mobile-390-max-glyph.png) |

*第 21 阶段的浏览器竖屏截图，视口为 390 × 844。另见 [桌面全景](artifacts/reviews/phase-21/desktop-overview.png) 和 [刻字逐次显影](artifacts/reviews/phase-21/order-390.png)。*

在手机上自由探索时，等名字聚拢，留意树旁暖芯雪晶外的金色双弧。[第 23 阶段横屏实图](artifacts/reviews/phase-23-399e7fd/arc/540x298-C.png)中，双弧旁不再显示「轻点拆信」。直接点雪晶本体即可进入；原文字所在的空白处按树景背景处理。

靠近后，光会从上方的 X 走到右上方的 S、右下方的 Y。点一枚晶尖，亮起的字母稍作停留后会回到三个字；减动模式下保持单字，便于静读与保存。选择「对准」可把这枚字母移到阅读区，选择「雪晶归中」只清除平移，不改变倍率。

| 想做什么 | 鼠标 / 触屏 | 键盘 |
| --- | --- | --- |
| 让树散开或重新聚拢 | 树景下轻点空白处，途中再点可换向 | 画布获得焦点后按 `Enter` |
| 环绕树冠、平移看细节 | 拖动；靠近雪晶后切换为平移 | 画布获得焦点后按方向键 |
| 靠近或退远 | 滚轮、双指缩放或点 `+` / `−` | `+` / `-` |
| 聚焦签名雪，再回到原视角 | 点发亮的雪晶或雪花按钮，再点返回 | `F` 聚焦，再按一次返回 |
| 单读一枚刻字、重读整组署名 | 近景下点晶尖单读，点晶芯重读 | 画布获得焦点后按 `X`、`S`、`Y` 单读，`Enter` 重读 |
| 重置视角、暂停或继续 | 点重置或播放控件 | `0` 重置，`P` 暂停或继续 |

在 **Aa** 阅读卡中选择「保存明信片」，即可导出当前构图。放大后对准任意一枚晶尖，三行祝福会在照片里寻找留白，不会把雪晶挪回中央。字体加载失败时会改用可用字体；画幅实在太小时会提示调整后重试。[横屏对准 X 的导出对照](artifacts/reviews/phase-24/24a/print/compare-540-max-0.png) · [平板居中对照](artifacts/reviews/phase-24/24a/print/compare-768-max-center.png)

支持文件分享的浏览器还可将 PNG 交给系统分享面板。若系统开启了「减少动态效果」，可按章节查看导览；若 WebGL 无法启动，页面会保留静态作品和重试入口。

## 本地运行

建议使用 **Node.js 22.12+ 和 npm**，以及支持 WebGL 2 的浏览器。仓库保留了大量历史画面和审核数据。只想运行作品时，可以先按需检出源码和静态资源：

```bash
git clone --branch experience/winter-interactive --depth 1 --filter=blob:none --sparse https://github.com/05T1925/Christmas-lulu.git
cd Christmas-lulu
git sparse-checkout set src public
npm ci --registry=https://registry.npmjs.org --replace-registry-host=always --no-audit --no-fund
npm run dev
```

打开终端显示的本地地址（通常为 `http://127.0.0.1:5173/`）。不要直接双击 `index.html`。上面的安装命令仅对本次安装改用公共 npm 源，保留锁文件中的版本和完整性校验。已完整克隆的项目从 `npm ci` 开始即可。

```bash
npm run build    # 生成 dist/
npm run preview  # 本地预览刚构建的静态站点
```

[Vite 配置](vite.config.js) 使用相对资源路径。部署时使用整个 `dist/`，不要使用旧版的 `publish/`。如需补齐当前版本的审核脚本、图片和文档，在稀疏检出的仓库执行 `git sparse-checkout disable`；该操作不会补齐早期提交历史。

## 渲染架构

[首页](index.html) 先显示适配画幅的开场海报。[main.js](src/main.js) 等待字体与图片就绪，创建 [Experience](src/core/Experience.js)。它统一推进场景时间、镜头和聚散进度，场景模块共享这一帧的状态，最后由后处理管线合成画面。

```mermaid
flowchart TD
    A["拖动、点击与键盘"] --> B[Interaction]
    C["四章导览"] --> D[WinterTour]
    B --> E["Experience · 时间与镜头"]
    D --> E
    E --> F["树冠、雪原与极光"]
    E --> G["签名雪与粒子落款"]
    F --> H["场景渲染 → Bloom → 调色 → 输出"]
    G --> H
    H --> I["WebGL 画布"]
    I -->|用户选择保存| J["Postcard · PNG"]
```

| 要改的部分 | 从这里读起 |
| --- | --- |
| 画质与取景 | [config.js](src/config.js) 统一设置随机种子、镜头档位、粒子预算和像素倍率上限。 |
| 手势与导览 | [Interaction.js](src/core/Interaction.js) 区分点雪、背景点击和拖动；[WinterTour.js](src/core/WinterTour.js) 管理章节、暂停与用户接管。 |
| 树和雪原 | [Tree.js](src/scene/Tree.js) 组织粒子树与聚散；[Ground.js](src/scene/Ground.js)、[Snowfield.js](src/scene/Snowfield.js) 和 [Aurora.js](src/scene/Aurora.js) 负责近地细节、雪原与天空。 |
| 雪晶与落款 | [LetterReading.js](src/core/LetterReading.js) 管理初读、单读和重读；[SignatureSnow.js](src/scene/SignatureSnow.js) 共用刻字绘制与点击坐标；[NameReveal.js](src/scene/NameReveal.js) 将同一片雪晶的 24 个锚点映射到落款字形。 |
| 最终画面 | [PostProcessing.js](src/scene/PostProcessing.js) 控制辉光和调色；[Postcard.js](src/core/Postcard.js) 将渲染结果和祝福文字合成 PNG。 |

### 开发工具与网页的边界

- **仓库内**：[tools/](tools/) 包含分阶段的浏览器审核脚本，[artifacts/reviews/](artifacts/reviews/) 保存对照图、轨迹和检查结果。脚本依赖的基线和输出目录随阶段变化，运行前先确认目标阶段，避免覆盖历史记录。
- **可选的本地工具**：Aurora Lab 用于 A/B 调参、GPU 诊断、画面对比和逐帧录制。项目级 Skill 分为 11 个雪景与网页专项、6 个通用创作入口。通用创作能力在 [Melo Studio](https://github.com/05T1925/Melo-Studio) 独立维护。上述本地配置不随本仓库克隆，也不是网页的运行依赖。
- **早期版本**：[RULES.md](RULES.md)、[粉色粒子树](pink-particle-tree-3d.html) 和 [archive/](archive/) 记录了早期单文件实现。它们的 R 轮次与当前银白雪景的开发阶段分开编号。

## 验证与复现

改动画时，先在**无参数首页**完成一次「聚散换向 → 点雪 → 放大 → 返回 → 保存明信片」，再用相同视口和像素倍率对照固定画面。在本地地址后追加以下参数即可：

| 地址参数 | 检查重点 |
| --- | --- |
| `?zoom=overview&freeze=1` | 树尖是否完整，雪原和远山是否分层 |
| `?zoom=flake&freeze=1` | 雪晶是否完整入镜，控件是否遮挡晶臂 |
| `?zoom=max&freeze=1` | 晶尖字母、次枝与镂空细节是否清楚 |

固定画面只用于比较构图，不能代替正常播放、触控或性能测试。第 23 阶段以 `399e7fd` 为基线，[完整预检](artifacts/reviews/phase-23-399e7fd/attempts/preflight-02/delivery.json) 177 个场景、[正式审核](artifacts/reviews/phase-23-399e7fd/verification.json) 178 个场景，均无断言失败。[独立复检](artifacts/reviews/phase-23-independent/audit.json)核对了构建、原生帧、屏幕首图、命中与时间轴。另见[去字前后](artifacts/reviews/phase-23-399e7fd/arc/before-after.png)、[第 22 阶段记录](artifacts/reviews/phase-22/verification.json)和[显影顺序](artifacts/reviews/phase-21/letter-order.json)。

**24A 导出验证**：在 8 种画幅、3 档倍率、居中及六尖共 168 张近景样本中，文字进入雪晶保护圆的样本从 82 张降至 0 张；8 张树景 PNG 保持一致。四类字体阻断下的保存由 [0/4](artifacts/reviews/phase-24/24a/attempts/baseline-01/print/base-faults.json) 恢复至 [4/4](artifacts/reviews/phase-24/24a/print/current-faults.json)。[查看全部网页字体阻断时的实际下载](artifacts/reviews/phase-24/24a/print/current-all.png)。

[原正式审核](artifacts/reviews/phase-24/24a/delivery.json)因树景单像素差异中止，后续按相同构建完成[独立复测与补验放行](artifacts/reviews/phase-24a-independent/audit.json)。原差异原因未明。移动视口来自桌面浏览器模拟，真人首次发现、真机发热、真实系统分享和独立 GPU 耗时仍需另测。

## 开发进度

| 状态 | 内容 |
| --- | --- |
| 已合入 · 第 18–20 阶段 | 霜枝与银刻冰窗、点雪聚焦与返回、双雪流换向、近景晶枝和树脚积雪。 |
| 已合入 · 第 21 阶段「极光下拆信」 | 折幕极光、X → S → Y 顺序显影、晶尖单读、晶芯重读和对应画面的明信片。 |
| 已合入 · 第 22 阶段「从拆信到读清一枚晶尖」 | 聚字后邀请、条件补光、方向性平移保护、六尖对准、保倍率归中、镜头接管和移动中保存。 |
| 已推送 · 第 23 阶段「无字拆信」 | [79d132c](https://github.com/05T1925/Christmas-lulu/commit/79d132cc0cd53968eccf6a1f6ac9d71fc7f5424e) 移除提示文字及其专属点击区，保留金色双弧和原有交互。本轮未部署。 |
| 已推送 · 24A「保存自己的构图」 | [172a1d9](https://github.com/05T1925/Christmas-lulu/commit/172a1d9dd55a31799ee9dfc3e53a773a5bff0612) 近景落款避开雪晶，字体故障时恢复保存。未部署。 |
| 下一步 · 24B / 24C | 先验证读完三尖后显现的晶芯银刻，再单独比较二三级轻霜与蕨枝。两项尚未合入。 |
| 后续候选 | 观察首次探索与盲读，排查首次输入和长帧，补充移动真机与系统分享验证。 |

[开发路线与阶段记录](ROADMAP.md) 汇总每轮采用的方案、提交、实图和未解决的问题。功能合入与网站部署分开记录。

---

第三方许可：[Three.js](public/licenses/Three.js-MIT.txt) · [Cinzel](public/licenses/Cinzel-OFL.txt) · [Inter](public/licenses/Inter-OFL.txt) · [Pinyon Script](public/licenses/Pinyon-Script-OFL.txt)
