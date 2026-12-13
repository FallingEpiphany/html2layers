# html2layers

[English](README.md) · [Agent Skill](skills/html2layers/SKILL.md) · [API](skills/html2layers/references/api.md) · [数据格式](docs/data-format.md)

把当前网页组件捕获为**原生 PNG 图层 + DOM/CSS 结构化数据**。库临时接入原 DOM，取得 HTML-in-Canvas 快照后恢复捕获自身的改动；ZIP 中包含 `layers.json` 和 `layers/*.png`。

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
npm install ./fallingepiphany-html2layers-0.2.1.tgz
```

也可以从源码执行 `npm ci`、`npm run build`、`npm pack`。GitHub Release 与 npm registry 发布相互独立；Release 附件可本地安装，不代表已经发布到 registry。

## 在页面中捕获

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

## Agent 通过现有 CDP 工具注入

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
src/                     捕获、选择规划/类型、可选 Node 输出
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
