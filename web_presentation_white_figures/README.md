# Auto Research × ForeAgent 网页演示

维护版用 Astro 静态构建，保留 1600 × 900 舞台和现有 37 个播放页的顺序，另将 16 个隐藏页保存在源码中。需要支持 Astro 7 的 Node.js 和本机 Chrome。当前项目使用 Node.js 24。

```powershell
npm ci
npm run dev
```

打开终端打印的地址下的 `/web-presentation/web_presentation_white_figures/`。第 6 页的第二个镜头可用 `?slide=6&camera=2` 直达。

## 修改或增加一页

- 在 `src/slides/` 找对应的 `.astro` 文件。每页的 `title` 用于标签标题和总览，`section` 用于页眉。
- 增页时复制相近的页面，然后把新文件名加入 `src/slides/order.js`。表中的位置就是分享链接的 `slide` 数字。增页和重排时，要留意已有的数字链接。
- 原演示隐藏的页面放在 `src/slides/archive/`，预览和发布会按页序跳过它们。如需恢复，从归档移到 `src/slides/`，再更新页序。
- 在普通页用 `Slide`。有拖拽或缩放的图用 `ZoomSurface`，把需要一起移动的内容放在 `.diagram-world` 内，镜头的 `x`、`y`、`scale` 和 `label` 写在该页。第 6 页 `loop.astro` 和第 7 页 `scheduler.astro` 分别示范随图移动和固定在视窗上的证据截图。
- 页内图片用 `media()` 引用本目录的 `assets/` 或仓库的 `materials/images/`。Astro 会处理发布子路径。Mermaid 源文件在 `assets/flows/src/`，网页读的是导出的 SVG。改图后将相应的 SVG 一并更新。
- 共享舞台和演示工具栏在 `src/components/Deck.astro`，基础样式和白色主题仍放在本目录。`src/runtime/` 分开处理页序与键盘事件、缩放与镜头、Canvas 批注和布局检查。

```html
<ZoomSurface class="example-flow" audit cameras={[
  { x: 0, y: 0, scale: 1, label: '全图' },
  { x: -120, y: 80, scale: 1.4, label: '局部' },
]}>
  <div class="diagram-world">…</div>
  <div class="camera-badge mono"></div>
</ZoomSurface>
```

## 构建和检查

```powershell
npm run build
npm run preview
npm test
```

`npm test` 在临时本地端口启动预览，用 Chrome 测试图片加载、深链接、翻页、缩放、平移、总览、白板和窄屏。使用自定义 Chromium 路径时可设置 `PLAYWRIGHT_CHROMIUM_EXECUTABLE`。

逐页导出截图可以运行 `.\web_presentation_white_figures\render-review.ps1 -IncludeCameras`，也可以通过 `-Width` 和 `-Height` 检查其他窗口尺寸。镜头数量从页面配置读取。

构建产物在 `dist/`。仓库的 GitHub Pages 使用 `main` 分支根目录发布。修改 `src/slides/` 后，运行 `npm run pages:prepare` 生成本目录的 `index.html`、`_astro/` 和仓库根目录的 `.nojekyll`。把生成文件和源码一起提交到 `main` 即可保持原地址。`astro.config.mjs` 的 `base` 对应 `/web-presentation`，换仓库名时需要对应调整。原静态版本仍可用本目录的 `legacy.html` 离线打开。

## 演示快捷键

| 操作 | 按键 |
| --- | --- |
| 推进镜头或翻页 | `Space`、`→`、`PageDown` |
| 退回镜头或翻页 | `Shift+Space`、`←`、`PageUp` |
| 还原第一或当前镜头 | `Esc`、`R` |
| 总览、全屏、批注 | `O`、`F`、`D` |
| 跳到第一或最后一页 | `Home`、`End` |

批注模式下，`Ctrl+Z` 或 `Cmd+Z` 撤销当前页最后一笔。每页独立保存笔迹，刷新清空。
