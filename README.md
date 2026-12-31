# DecideNow

> 每个选择，都在开启一个平行宇宙

一套零依赖、离线可用的随机决策小工具箱（电脑端千禧暗黑荧光 / 手机端实体工业仪器双风格）。

## 5 大核心模块

| 快捷键 / 深链 | 模块 | 说明 |
| :--- | :--- | :--- |
| `1` / `#time` | **时光天意** | 分钟单双 / 秒数单双 / 3 位毫秒尾数高亮 / 秒四象限 + 盲定遮罩 + `⇄` 快速互换 + 回车定格 + 四象限常用收藏 |
| `2` / `#coin` | **心动硬币** | 真实抛物线 3D 翻滚抛币动画 + 偏心权重 + 单次 / 三局两胜 / 五局三胜（终局记日志）+ 抛币轨迹 + 空格抛币 + 直觉探测 |
| `3` / `#wheel` | **加权转盘** | 5 套内置模板 + 独立保留「我的自定义」槽位、批量编辑（支持 `*权重`）、一键送去直觉擂台、不放回一键恢复 |
| `4` / `#arena` | **直觉擂台** | 模板填入名单自由编辑、可选主题、清空/撤回上一场、两两 PK 碰撞与晋级/淘汰动画、`←`/`→` 快捷选择 + 冠军反馈 |
| `5` / `#oracle` | **灵犀签筒** | 可点击摇晃的物理签筒 + 出签动画 + 职场 28 签 / 生活 36 签 + 3D 翻牌与持久化已抽签架 |

## 在线体验 / iPhone 主屏安装（PWA）

直接访问 GitHub Pages 线上地址：

- **https://zjw6sgxnp5-art.github.io/DecideNow/**

iPhone 使用 **Safari** 打开 → 点击「分享」→「**添加到主屏幕**」，即可生成定制 `E1` 图标，采用缓存优先秒开（后台静默更新）；配合「快捷指令」打开 `#time` / `#coin` / `#wheel` / `#arena` / `#oracle` 绑定「轻点背面两下」更顺手。

## macOS 原生客户端（macOS 14+）

### 方式一：直接下载安装包

前往 [GitHub Releases](https://github.com/zjw6sgxnp5-art/DecideNow/releases) 下载 `DecideNow-1.0.0-macOS.dmg`，拖拽 `DecideNow.app` 到 `Applications` 即可使用。

> 提示：开源版本使用本机 ad-hoc 签名，首次打开若触发 Gatekeeper 提示，可右键点击应用选择「打开」，或在终端执行 `xattr -cr /Applications/DecideNow.app`。

### 方式二：从源码构建并安装

```bash
chmod +x scripts/build-mac-app.sh
./scripts/build-mac-app.sh --install
```

产物：
- `dist/DecideNow.app`（E1 千禧荧光分叉图标，ad-hoc 签名并归档 `dist/DecideNow.dSYM`）
- `dist/DecideNow-1.0.0-macOS.dmg`（拖拽到 `Applications` 安装）
- 自动安装至 `/Applications/DecideNow.app`

快捷键：`⌘1`–`⌘5` 秒切模块，`⌘T` 切换外观（自动 / 荧光 / 仪器），`⌘W` 隐藏至菜单栏，`⌘Q` 退出。

## 项目结构

```text
.
├── index.html             # 单页主界面（Web / PWA / WKWebView 共用）
├── styles.css             # 双硬件主题样式（千禧暗黑荧光 / 实体工业仪器）
├── manifest.webmanifest   # PWA 清单
├── sw.js                  # 离线缓存 Service Worker
├── icons/                 # E1 矢量与 PNG 图标
├── js/                    # 零依赖原生 JS 模块（数据、存储、音效与 5 大工具）
├── macos/                 # SwiftPM macOS 原生壳（WKWebView + 菜单栏常驻）
└── scripts/               # 图标生成与 macOS 打包脚本
```

## 开源协议

基于 [MIT License](LICENSE) 开源。
