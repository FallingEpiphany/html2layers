# html2layers

把当前 HTML 组件导出为透明贴图、结构化场景和原生绑定合成图，可导入 Blender 制作 MG 动画。

**捕获、绘制、像素读回和 ZIP 下载全部在页面中完成。** 只使用浏览器原生 HTML-in-Canvas；没有截图降级、服务端渲染器或 Playwright 产品接口。自动化工具只能注入相同的页面脚本，不参与生成贴图。

这是一项实验实现。原生 API 要求待绘制节点位于最近的 Canvas 祖先下，不能直接读取一个未迁移节点的现成绘制结果。库会建立保留样式、资源、祖先裁剪和开放 Shadow DOM 的渲染副本，原始节点不迁移。`drawable` 会改变绘制边界，因此副本保真度和拆层保真度必须分别核验。

## 使用

```sh
npm ci
npm run build
npm pack
```

在使用方安装生成的 `.tgz`，然后在页面中：

```js
import { capture, download } from "@fallingepiphany/html2layers";

const result = await capture("#card", {
  mode: "independent",
  scale: devicePixelRatio,
  padding: 12,
  layers: [
    { selector: ".avatar", name: "头像" },
    { selector: ".title", name: "标题" },
    { selector: ".media", name: "媒体" },
  ],
});
download(result, "card.zip");
```

也可以注入 `dist/browser.global.js` 后调用 `HTML2Layers.capture()`。不传 `layers` 时使用实验性的自动拆层。大页面建议明确指定视觉组件边界。

- **独立模式** `independent`：分离选定组件，记录并中和组件自身的透明度、混合和滤镜；组件内部未拆开的效果仍烘焙在贴图中。
- **合成模式** `composite`：保留需要一起绘制的效果子树。背景依赖的效果会绑定整个捕获组件。
- **绑定合成图** `composite.png`：两种模式都会明确导出建立子层绘制边界之前的完整原生画面。它是一个独立输出，不会在重组出错时替换或冒充独立贴图。
- **查看开关**：`preview.html` 可以切换各层可见性、记录的效果和图层分离程度。
- **裁剪**：`crop` 使用相对目标的 CSS 像素；`scale` 决定贴图像素密度；`padding` 为阴影等绘制外扩预留空间。
- **配准**：`alignToReference` 默认开启，只对稀疏文字和图标尝试小范围整数像素配准。被接受的位移单独记入 `registration`，不改写原始 DOM 矩形，也不能证明副本忠实于真实页面。
- **媒体状态**：默认不暂停原页面视频。设置 `freezeMedia: true` 才会暂时暂停并尝试恢复。导出的是当前可读视频帧。

## 输出与验证含义

输出包含 `scene.json`、`layers/*.png`、`composite.png`、`reference.png`、`reconstructed.png`、`preview.html`。

场景记录层级、原始矩形、贴图实际放置坐标、祖先裁剪、透明度、混合模式、滤镜、变换、分组原因和诊断。分离出的头像保留祖先提供的圆形裁剪，不要求头像 `<img>` 自身拥有 `border-radius`。

重组误差比较的是“未拆层的原生副本”和“独立贴图重组”。**它不能代替与真实页面的比较。** `changedPixelRatio` 统计任一通道偏差超过 8/255 的像素比例；`meanAbsoluteError` 是 RGBA 通道平均绝对误差，范围 0–255。当前复杂页面仍可能存在独立层像素差异，诊断会保留实际结果。

不支持原生接口、跨域资源不可读、3D CSS 变换、跨文档 iframe、部分任意形状祖先裁剪等情况会明确报错。闭合 Shadow DOM 和复杂浏览器内部控件不能假定可复制。复杂遮罩、混合和绘制顺序尚不具备通用的独立重组保证。

## Blender 与开发

```sh
blender --background --python blender/import_layers.py -- \
  /path/to/capture/scene.json --output /path/to/capture.blend --animate
```

导入器创建新场景和独立贴图平面，图片打包进 `.blend`，可附带 90 帧分离与复位动画。对象保存 CSS 效果元数据并应用透明度；Blender 材质没有复刻浏览器的背景混合。需要精确叠加时使用绑定合成图或已烘焙的原生组。

追加 `--bound` 会将 `composite.png` 导入为一个绑定平面。

统一格式化入口为 `npm run format`，同时覆盖 Web 文件和 Python；`npm run check` 执行格式检查、类型检查和真实原生浏览器像素测试。测试使用的浏览器自动化仅是开发依赖。

MIT 开源。仓库许可证不改变被捕获网页内容原有的权利。
