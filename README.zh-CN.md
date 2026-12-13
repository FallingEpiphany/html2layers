# html2layers

[English](README.md) · [Agent Skill](skills/html2layers/SKILL.md) · [API](skills/html2layers/references/api.md) · [数据格式](docs/data-format.md)

把当前网页组件捕获为**原生 PNG 图层 + DOM/CSS 结构化数据**。库临时接入原 DOM，取得 HTML-in-Canvas 快照后恢复捕获自身的改动；ZIP 中包含 `layers.json` 和 `layers/*.png`。

![导出的 UI 图层在 Blender 中排列为正交等轴视图](docs/assets/isometric.webp)

导出的 UI 图层，在 Blender 中排列并渲染为正交等轴分层预览。

## 浏览器中直接调用

这是主流程：Agent 在目标页面的 CDP 求值环境或浏览器控制台中，加载固定版本 URL，再调用交付函数。把 `#card` 换成从当前页面选出的组件：

```js
const h =
  await import("https://cdn.jsdelivr.net/gh/FallingEpiphany/html2layers@browser-v0.4.1/browser.js");
await h.captureAndDownload("#card", { blender: true });
```

浏览器直接下载原生 PNG、JSON 和 Blender 快捷导入脚本组成的 ZIP。返回给 Agent 的只是版本、层数、字节数、恢复状态和下载请求状态，不会搬运整批 base64 图像。模块在文档中缓存，后续可直接复用 `h.captureAndDownload()`。

这条路径不需要本机源码，也不需要先在 Node 读取源码再转交页面。固定版本浏览器 bundle 通过 GitHub 标签和 jsDelivr 分发，发布 npm registry 不是前置条件。目标页面仍须允许该模块 URL 的网络/CORS/CSP 访问，并支持原生 API；库不会修改页面安全策略。

npm 是另一条分发渠道。发布包名不会让普通浏览器自动解析 `@scope/name` 或提供 `require`；浏览器仍需模块 URL 或 import map。见 [MDN 模块解析](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/import#module_specifier_resolution)。

## 职责边界

| 执行方                       | 负责的工作                                                                                        |
| ---------------------------- | ------------------------------------------------------------------------------------------------- |
| **Agent，通过 CDP 控制页面** | 检查当前标签页、选择组件、隐藏或移除 UI、翻译或替换内容、等待新布局，并决定保留还是撤销这些修改。 |
| **注入的 html2layers 库**    | 读取修改后的 DOM 几何/CSS、执行原生捕获、恢复捕获自身的临时干预，返回或导出 PNG 图层与 JSON。     |
| **消费端**                   | 合成图层、导入 Blender、制作正交等轴视图或动画，以及独立开展画面保真验证。                        |

例如“隐藏一个按钮、把正文翻译为中文、去掉下方评论”，由 Agent 在当前 CDP 调试页面中完成，再调用 `capture()`。包内不存放网站选择器、翻译服务、页面修改预设、CDP 连接器或浏览器自动化后端。Playwright 只用于开发测试。

捕获恢复到的是**调用开始时已经修改好的页面状态**，不会撤销 Agent 之前做的改版。页面修改是否保留、何时恢复，由 Agent 按本次任务管理。修改本地浏览器展示，与向远端网站提交或发布修改，是不同操作。详细说明见[架构](docs/architecture.md)和 [Agent 操作流程](skills/html2layers/references/workflow.md)。

## 运行要求与安装

- 目标浏览器需要暴露原生 HTML-in-Canvas 快照、OffscreenCanvas 绘制及保持状态的 `Element.moveBefore()`。
- 捕获根必须是 `body` 下已连接的组件，位于现有 Canvas 之外，且父级支持保持状态的移动。
- 图片和媒体需要允许页面 JavaScript 读取；不支持的资源和检测到的上下文变化会明确报错。
- 可选 Node 输出入口及仓库工具需要 Node.js 22+；实际渲染在浏览器中完成。

浏览器 API 仍属实验能力。本地测试用 `--enable-blink-features=CanvasDrawElement` 启动 Edge，应在**实际目标标签页**中检查 `capabilities()`。库不提供截图、DOM 克隆、SVG foreignObject 或其他渲染器降级路径。

从 [GitHub Releases](https://github.com/FallingEpiphany/html2layers/releases) 下载 `.tgz` 后本地安装：

```sh
npm install ./fallingepiphany-html2layers-0.4.1.tgz
```

也可以从源码执行 `npm ci`、`npm run build`、`npm pack`。GitHub Release 与 npm registry 发布相互独立；Release 附件可本地安装，不代表已经发布到 registry。

## 高级捕获用法

下面的 ESM 示例面向已配置包解析的构建或 import map 集成。普通浏览器控制台使用前面的完整 URL 示例。

Agent 完成页面修改、等待布局稳定后，通过适用的页面模块或浏览器集成执行：

```js
import { capabilities, capture, download } from "@fallingepiphany/html2layers";

const support = capabilities();
if (!support.native || !support.statePreservingMove) {
  throw new Error("目标标签页未暴露所需原生 API");
}

const result = await capture(document.querySelector("#card"), {
  mode: "independent",
  scale: devicePixelRatio,
  padding: 8,
  layers: [
    { selector: ".avatar", name: "包含圆形裁剪的头像组件" },
    { selector: ".title", name: "标题" },
    { selector: ".media", name: "媒体组件" },
  ],
});

download(result, "layers.zip");
```

示例选择器属于调用方页面，不是包内置的网站规则。省略 `layers` 可自动选择组件。圆形头像应选择拥有裁剪边界的外层组件；只选里面的 `<img>` 时，祖先裁剪会单独记录。

`capture()` 返回内存中的 `{ manifest, assets }`；`archive()`、`download()` 是后续独立操作。捕获不以合成器、参考图、像素分析或 Blender 成功为前提。`mode: "composite"` 只保留外层效果组的完整子树，调整拆层边界，不执行合成。

## 可选：逐字与 SVG 导出

保留原有整块图层，并列增加按文字流排列的细分数据，可用于打字机动效：

```js
await h.captureAndDownload("#card", {
  fragments: { text: "grapheme", svg: true, raster: true },
  blender: true,
});
```

`fragments: true` 只增加 SVG，不增加细分 PNG；`raster: true` 才额外从原生快照裁出 PNG，供 Blender 消费端使用。`manifest.fragments.items[]` 按逻辑 DOM 文字流排列，每个 Unicode 字素和 SVG 图标都有独立 ID、所属图层、DOM Range 几何与动画目标。原有 `layers[]` 与它并列保存。文字 SVG 保留字体引用和整行塑形上下文，通过裁剪窗口分字，不冒充字体转曲；详见[细分数据与限制](docs/fragments.md)。

![原始原生图层，每个字素与 SVG 图标都有同色细蓝矩形边界框](docs/assets/isometric-id.webp)

沿用参考图的场景，直接展示原始整块 PNG 图层，为 254 个可见文字字素和 8 个 SVG 图标标注矩形边界框。方框复用组件边界的蓝色材质，宽度为 0.75 个渲染像素。完整数组含空白，共 292 项。预览使用无损 WebP；逐字对象和打字机动画保留在另一个 Blender 视图层。

可选 Blender 消费端使用 `representation: "fragments"`、`typewriter: { startFrame: 1, framesPerFragment: 2 }`，创建真实父子对象和常量可见性关键帧，默认使用原色。矩形提示框属于消费端展示；可选的 ID 叠色参数见[细分指南](docs/fragments.md)，这些操作仍独立于浏览器捕获。

## 可选：本地安装、import 和 require

只有需要本地文件输出、离线脚本传输或启动已安装 Blender 时，才需要 Node 这条路径。包同时提供 ESM 和 CommonJS：

```js
const { browserSource, saveCapture } = require("@fallingepiphany/html2layers/node");
const { saveBlenderBundle, exportBlender } = require("@fallingepiphany/html2layers/blender");
```

上面的浏览器 URL 主流程不需要这些步骤。以下本地源码注入作为可选集成保留：

全局 bundle 暴露 `globalThis.HTML2Layers`。Agent 将脚本送入选定文档，再在同一文档中调用 `HTML2Layers.capabilities()`、`inspect()` 和 `capture()`。库本身不开标签页，也不连接 CDP。

Node 入口只提供待注入源码，并保存已经在浏览器中取得的结果：

```js
import { browserSource, saveCapture } from "@fallingepiphany/html2layers/node";

const source = await browserSource();
// Agent 通过自己的 CDP 求值工具注入 source，再从该文档的
// HTML2Layers.capture(...) 调用中取回 result。
```

```js
await saveCapture(result, "./capture-output");
```

每次捕获使用新的输出目录。`saveCapture()` 负责写文件，不负责清理旧产物。页面准备、布局等待、状态核对、结果传输与交付步骤见[操作流程](skills/html2layers/references/workflow.md)。

## 图层是 JSON 树关系，Blender 保留对象层级

PNG 文件平铺存放。JSON 的 `layers[]` 是扁平数组，通过 `id` / `parentId` 表达树关系，不重复保存嵌套 `children`。它描述所选图层，不是完整 DOM。例如根组件、所选容器和其内部图层可以是：

```json
[
  { "id": "layer-000", "parentId": null },
  { "id": "layer-001", "parentId": "layer-000" },
  { "id": "layer-002", "parentId": "layer-001" }
]
```

调用中的 `blender: true` 会让浏览器把 `import_blender.py`、`BLENDER.md` 和 `LICENSE.html2layers` 一同放入交付 ZIP。解压后，在 Blender 文本编辑器打开脚本运行，它默认读取同目录的 `layers.json`。浏览器生成交付包时不需要安装或启动 Blender。

当前 schema 2 导入器把 `parentId` 转成 Blender 对象大纲中真实的父子关系，并把贴图打包进 `.blend`，不是给平铺对象加缩进名称。需要更深分组时，Agent 可把页面现有容器也选为中间图层。

如果 Agent 已有本地 Node 和 Blender，也可直接导出场景：

```js
// 在 Agent 的异步 Node 执行环境中：
const { exportBlender } = require("@fallingepiphany/html2layers/blender");
await exportBlender("./capture-output", {
  blenderPath: "blender", // 或已安装程序的绝对路径
  output: "./capture-output/scene.blend",
  view: "isometric",
});
```

输入可为目录、`layers.json` 或 ZIP。覆盖已有场景需要显式 `overwrite: true`。生成 `.blend` 和预览属于消费端，不成为原生捕获的前提。见 [Blender 快捷导入说明](blender/README.md)。

## 正确理解数据

| 数据                                      | 含义                                                                                   |
| ----------------------------------------- | -------------------------------------------------------------------------------------- |
| `geometry.viewportRect`                   | 调用时页面的原始 `getBoundingClientRect()`：变换后的视口轴对齐包围盒，捕获干预前读取。 |
| `geometry.relativeRect`                   | 只减去捕获根的原始视口坐标原点。                                                       |
| `geometry.nativeBorderBox`                | 所选元素自身 CSS 变换前，原生贴图的局部边框盒尺寸。                                    |
| `texture`                                 | PNG 像素尺寸、缩放、局部原点/矩形与 padding。                                          |
| `effects`、`effectTreatment`、`ancestors` | 原始 CSS，以及效果是已经烘焙还是仅记录为消费端元数据。                                 |
| `id`、`parentId`、`order`、`domPath`      | 所选节点层级与 DOM 前序；不保证等同 CSS 实际绘制顺序。                                 |

自身透明度、滤镜和裁剪由原生绘制烘焙；自身变换、外部混合/背景依赖与祖先效果单独记录。不要再次乘上已经烘焙的透明度，也不要把变换后的 DOM 包围盒当作贴图局部尺寸。捕获不做图像配准、自动纠偏、祖先矩阵累乘或手工重组。

字段和坐标示例见[数据格式](docs/data-format.md)，函数、选项和错误说明见 [API](skills/html2layers/references/api.md)。

## Agent Skill

[`skills/html2layers/`](skills/html2layers/) 可独立安装，包含职责边界、操作流程、API 参考、宿主界面元数据和 MIT 许可证，也随 npm 包提供。

把整个目录复制到 Agent 宿主支持的技能目录。Codex 常用用户目录为 `~/.codex/skills/html2layers/`。从 npm 包取用时，源目录为 `node_modules/@fallingepiphany/html2layers/skills/html2layers/`。

```text
使用 $html2layers 检查当前组件，通过 CDP 完成我要求的页面修改，
再导出原生 PNG 图层和 JSON。页面控制规则留在 Agent 一侧。
```

Skill 指导 Agent 执行工作；安装它不会给运行库增加浏览器控制能力。

## 项目结构与开发

```text
src/                     捕获、规划/类型和可选 Node 消费端
blender/                 当前 schema 2 导入器与快捷脚本
skills/html2layers/      可独立安装的 Agent Skill 与按需参考
docs/                    架构、数据格式和分发结构
examples/                当前浏览器示例
test/                    原生浏览器回归测试
scripts/                 构建和统一格式化
legacy/blender-schema-1/ 历史消费端，不进入 npm 包
dist/                    构建生成的 bundle/声明，Git 忽略
```

源码仓库、npm 安装包、捕获 ZIP、会话工作区是不同产物，内容和排除项见[项目结构说明](docs/project-layout.md)。网页捕获数据和 `.blend` 文件保存在源码仓库之外。

提交前执行 `npm run format`，用 `npm run check` 检查格式、类型、构建及真实浏览器行为；环境准备见 [CONTRIBUTING.md](CONTRIBUTING.md)。当前写入器只接受 schema 2，历史 schema 1 消费端保留在[源码仓库的 `legacy/` 目录](https://github.com/FallingEpiphany/html2layers/tree/main/legacy/blender-schema-1)。

## License

本项目代码、文档和 Skill 使用 [MIT 许可证](LICENSE)，SPDX 标识为 [`MIT`](https://spdx.org/licenses/MIT.html)。内嵌 `fflate` 的声明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。捕获的网页文本、图片、视频帧等第三方内容保留原有权利，不因本项目开源而改用 MIT。
