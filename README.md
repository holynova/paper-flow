# Paper Flow

[简体中文](./README.zh-CN.md)

<p align="center">
  <img src="./assets/readme/hero.svg" width="100%" alt="Paper Flow 3D paperback bookshelf and page-curl reader">
</p>

An interactive 3D paperback shelf and realistic page-curl archive for 121 Douban read books, built with compositor-driven CSS 3D transforms and HTML5 Canvas strip rendering.

![Desktop 3D bookshelf view showing paperback spines and controls](./assets/screenshot.png)

[Cloudflare Live Demo](https://paper-flow.xiaosang.cc/) · [GitHub Repository](https://github.com/holynova/paper-flow)

## Highlights

- **3D Paperback Shelf**: Precomputed spine ink swatches and exact cover proportions fan along a perspective rail with score creases and warm trim highlights.
- **Direct Open & Page Curl**: Clicking or swiping down lifts a book straight from the shelf into a dual-canvas spread with a 76-strip page-turning mesh and bidirectional return animation.
- **Tile Index & Share Cards**: Switch to the searchable tile grid to filter titles, authors, or notes, deep-link any book with `?book=<id>`, and export a 1080×1350 PNG reading card with an offline QR code.

<img src="./assets/qr.png" width="130" alt="Scan QR code to open Paper Flow">

## Local Run & Deploy

Requires Node.js 20+ and `pnpm`.

```sh
pnpm install
pnpm run build
pnpm run check
pnpm run deploy
```
