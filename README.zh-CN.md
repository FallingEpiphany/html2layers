# html2layers

直接捕获**原 DOM 节点**的原生 HTML-in-Canvas 图层数据包。

核心只负责原生绘制、读取几何与属性、导出 PNG 和 JSON。没有深克隆、全量计算样式冻结、ShadowRoot 重建、图像配准、坐标纠偏、手工合成或像素误差计算。Playwright/CDP 只用于注入和开发测试。

## 使用

```js
import { capture, download } from "@fallingepiphany/html2layers";

const result = await capture(document.querySelector("#card"), {
  scale: devicePixelRatio,
  padding: 8,
  layers: [
    { selector: ".avatar", name: "包含裁剪的头像组件" },
    { selector: ".title", name: "标题" },
    { selector: ".media", name: "媒体组件" },
  ],
});
download(result, "layers.zip");
```

ZIP 仅含 `layers.json` 与 `layers/layer-*.png`。`capture()` 先返回内存中的图层数据，压缩和下载是独立调用；不要求参考画面、合成器、误差分析或 Blender 先成功。

注入 `dist/browser.global.js` 后可调用 `HTML2Layers.capture()`。`./node` 的 `browserSource()` / `saveCapture()` 只负责脚本传输和保存结果，不控制浏览器。

本地构建：`npm ci` → `npm run build` → `npm pack`；安装生成的 `fallingepiphany-html2layers-0.2.0.tgz`。GitHub Release 不等于 npm registry 发布。

## 数据语义

- `id`、`parentId`、`order`、`domPath`：选中节点的层级和 DOM 先序顺序，不把 DOM 顺序冒充 CSS 绘制顺序。
- `geometry.viewportRect`：干预前直接读取的 `getBoundingClientRect()`，是变换后的视口轴对齐包围盒。
- `geometry.relativeRect`：只减去捕获根的原始视口原点，不累乘祖先矩阵。
- `geometry.nativeBorderBox`：原生快照在节点自身 CSS 变换前的局部边框盒尺寸。
- `texture.width/height`：PNG 像素尺寸；`origin`、`localRect`、`padding`：局部 CSS 坐标，不是从参考画面拟合出的放置坐标。
- `effects`：原始透明度、混合、滤镜、背景、裁剪、overflow、transform/transform-origin、独立变换属性和层叠属性。
- `effectTreatment`：自身透明度、滤镜、裁剪由原生绘制烘焙；自身变换、外部混合/背景依赖、祖先效果仅记录，避免消费端重复应用。
- `ancestors`：原始祖先矩形、滚动位置、属性和所属选中图层，不预先计算合成矩阵。

`independent` 自动选择自然组件边界，圆形头像选择裁剪容器。显式只选内部 `<img>` 时，祖先裁剪仅作为元数据并给出提示；需要圆形像素时应选裁剪组件。

`composite` 只控制选层：保留最外层效果子树后停止遍历，不再二次扫描、重新加入其内部效果组。它不启动合成器。

## 原 DOM 接入与恢复

在原位置插入一个 Canvas，用 `moveBefore()` 借用原组件。原节点、文档 SVG 定义和 Shadow DOM 保持原对象。包装导致已用尺寸变化时，只临时固定该根尺寸；检测到已检查的 CSS 上下文、邻居布局或不兼容包含块变化时，报错并恢复，不默认冻结样式重建页面。

图片先做来源可读性探针。仅对不满足来源洁净规则的图片，临时使用 `crossorigin="anonymous"` 加载**同一个 URL**，不改写 `src`/`srcset`，服务器必须允许 CORS。不可读媒体、部分跨域 CSS 图片会明确拒绝。

测试引擎的原生探针会把所选节点自身的旋转写进快照。因此取样期间会临时清除所选节点自身的 transform/translate/rotate/scale，保留原始矩形和变换数据，并在编码前恢复。不会把祖先矩阵烘焙进贴图，也不会用图像拟合坐标。

取得原生 `ElementImage` 后恢复节点位置、属性和样式，再将**同一个 Canvas** 转成 OffscreenCanvas 导出 PNG。原生快照不能绘制到另一个 Canvas。所有适配均记入 `intervention.adaptations`；取消和失败也走恢复路径，外部写入冲突会报告。

这些临时移动仍可被页面脚本观察到。样式/布局检查不是完整 CSS 验证器，也不证明通用的逐像素一致；动态页面仍可能在捕获期间更新。数据包明确保留坐标系和处理状态，不用副本自洽指标代替真实画面验证。

## 版本边界与开发

0.2 使用 `html2layers/2` / `layers.json`，删除默认配准、`alignToReference`、`reconstruct`、`measure`、参考/合成/预览图和复制渲染管线；写入器拒绝 v1 数据，不能把旧 PNG 改标签当新捕获。

v0.1.0 和其 Blender 示例仍保留为 schema 1 的历史消费端；Blender 不属于 0.2 捕获契约，也不打入新 npm 包。合成器和完整画面验证由独立消费/验收流程承担。

需要原生 HTML-in-Canvas、OffscreenCanvas 和保持状态的 DOM 移动；不提供降级引擎。支持捕获 `body` 下、现有 Canvas 之外的组件。

`npm run format` 是统一格式化入口；`npm run check` 执行格式、类型与真实浏览器测试，覆盖原节点恢复、圆形裁剪、SVG/Shadow DOM/CORS、焦点选区、取消并发、原始坐标不受遮挡影响、变换前后尺寸区分、嵌套效果组和纯数据 ZIP。

MIT 开源；网页内容仍保留原有权利。
