# 纸间 · Paper Flow

[English](./README.md)

<p align="center">
  <img src="./assets/readme/hero.svg" width="100%" alt="纸间 Paper Flow 3D 书流与拟真翻页阅读器">
</p>

收录 121 本豆瓣已读纸质书的 3D 交互书架与短评阅读档案，采用合成层三维书流排布与 HTML5 Canvas 条带曲面翻页引擎。

![桌面端 3D 平装书流陈列实景截图](./assets/screenshot.png)

[Cloudflare 在线体验](https://paper-flow.xiaosang.cc/) · [GitHub 源码仓库](https://github.com/holynova/paper-flow)

## 核心体验

- **平装书流陈列**：预计算每本书的封面比例与书脊纸色，沿透视弧线呈现厚实平装书脊、压痕与暖白切口高光，按需懒加载邻近封面。
- **直接翻开与曲面翻页**：点击或下滑居中书籍即可丝滑抬升展开双栏书页，通过 76 条带网格实时绘制卷曲高光与阴影，合上后连续归位回书架。
- **平铺检索与分享卡片**：切换平铺视图可按书名、作者或短评即时筛选，支持 `?book=<id>` 直达单本书籍，并可本地导出含二维码的 1080×1350 书评分享 PNG。

<img src="./assets/qr.png" width="130" alt="扫码在手机端打开 纸间 Paper Flow">

## 本地运行与发布

需要 Node.js 20+ 与 `pnpm`。

```sh
pnpm install
pnpm run build
pnpm run check
pnpm run deploy
```
