#!/bin/bash
set -euo pipefail

# DecideNow macOS 原生打包脚本（参考 GhostDeck / HeadlessHub）
# 用法：
#   ./scripts/build-mac-app.sh            仅构建 dist/DecideNow.app 与 .dmg
#   ./scripts/build-mac-app.sh --install  构建并安装到 /Applications/DecideNow.app
#
# 可选环境变量：
#   APP_VERSION        语义化版本号（默认：1.0.0）
#   BUILD_NUMBER       构建号（默认：1）
#   CODESIGN_IDENTITY  签名证书（默认："-" 本机 ad-hoc 签名；传入 Developer ID 自动开启 Hardened Runtime）
#   CODESIGN_TIMESTAMP 非 ad-hoc 签名是否启用时间戳（默认：1）

INSTALL_LOCAL=0
if [[ "${1:-}" == "--install" ]]; then
    INSTALL_LOCAL=1
fi

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
MAC_DIR="$ROOT_DIR/macos"

APP_NAME="DecideNow"
BUNDLE_EXEC="ChoiceCalcApp"
BUNDLE_ID="com.decidenow.app"
APP_VERSION="${APP_VERSION:-1.0.0}"
BUILD_NUMBER="${BUILD_NUMBER:-1}"
CODESIGN_IDENTITY="${CODESIGN_IDENTITY:--}"
CODESIGN_TIMESTAMP="${CODESIGN_TIMESTAMP:-1}"

DIST_DIR="$ROOT_DIR/dist"
APP_DIR="$DIST_DIR/${APP_NAME}.app"
DSYM_DIR="$DIST_DIR/${APP_NAME}.dSYM"
DMG_PATH="$DIST_DIR/${APP_NAME}-${APP_VERSION}-macOS.dmg"

# 在 /tmp 干净目录内组装与签名，彻底避免 iCloud/Desktop 自动写入 com.apple.FinderInfo 导致签名失败
BUILD_STAGE="$(mktemp -d "${TMPDIR:-/tmp}/choicecalc-stage.XXXXXX")"
trap 'rm -rf "$BUILD_STAGE"' EXIT
STAGE_APP="$BUILD_STAGE/${APP_NAME}.app"
STAGE_DMG="$BUILD_STAGE/${APP_NAME}-${APP_VERSION}-macOS.dmg"
CONTENTS="$STAGE_APP/Contents"
RESOURCES="$CONTENTS/Resources"
WEB_DST="$RESOURCES/web"
BINARY_DST="$CONTENTS/MacOS/${BUNDLE_EXEC}"

printf '==> 编译 macOS SwiftPM Release 可执行文件...\n'
cd "$MAC_DIR"
swift build -c release
BIN_DIR="$(swift build -c release --show-bin-path)"
BINARY_SRC="$BIN_DIR/${BUNDLE_EXEC}"

printf '==> 组装 %s ...\n' "${APP_NAME}.app"
mkdir -p "$DIST_DIR" "$RESOURCES" "$CONTENTS/MacOS" "$WEB_DST"
install -m 755 "$BINARY_SRC" "$BINARY_DST"

# 归档调试符号到 dist/（不打入 .app 包内）
rm -rf "$DSYM_DIR"
if command -v dsymutil >/dev/null 2>&1; then
    dsymutil "$BINARY_DST" -o "$DSYM_DIR"
fi

# 嵌入前端 Web 资源（单一数据源，跳过扩展属性）
cp -X "$ROOT_DIR/index.html" "$WEB_DST/"
cp -X "$ROOT_DIR/styles.css" "$WEB_DST/"
cp -X "$ROOT_DIR/manifest.webmanifest" "$WEB_DST/"
ditto --norsrc --noextattr "$ROOT_DIR/js" "$WEB_DST/js"
ditto --norsrc --noextattr "$ROOT_DIR/icons" "$WEB_DST/icons"

# 生成 macOS .icns 图标（E1 · 千禧荧光 CoreGraphics 矢量渲染）
swift "$SCRIPT_DIR/generate-icon.swift" "$RESOURCES/AppIcon.icns"

# 写入 Info.plist 与 PkgInfo
cat > "$CONTENTS/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>CFBundleIdentifier</key><string>${BUNDLE_ID}</string>
    <key>CFBundleName</key><string>${APP_NAME}</string>
    <key>CFBundleDisplayName</key><string>${APP_NAME}</string>
    <key>CFBundleExecutable</key><string>${BUNDLE_EXEC}</string>
    <key>CFBundleIconFile</key><string>AppIcon</string>
    <key>CFBundlePackageType</key><string>APPL</string>
    <key>CFBundleShortVersionString</key><string>${APP_VERSION}</string>
    <key>CFBundleVersion</key><string>${BUILD_NUMBER}</string>
    <key>LSMinimumSystemVersion</key><string>14.0</string>
    <key>LSApplicationCategoryType</key><string>public.app-category.utilities</string>
    <key>NSHumanReadableCopyright</key><string>Copyright © 2026 DecideNow. All rights reserved.</string>
    <key>NSHighResolutionCapable</key><true/>
    <key>NSSupportsAutomaticGraphicsSwitching</key><true/>
    <key>NSPrincipalClass</key><string>NSApplication</string>
</dict>
</plist>
PLIST
printf 'APPL????' > "$CONTENTS/PkgInfo"

if command -v xattr >/dev/null 2>&1; then
    xattr -cr "$STAGE_APP"
fi

# 由内到外签名（避免已弃用的 codesign --deep）
printf '==> 执行代码签名（标识：%s）...\n' "$CODESIGN_IDENTITY"
if [[ "$CODESIGN_IDENTITY" == "-" ]]; then
    codesign --force --sign - "$BINARY_DST"
    codesign --force --sign - "$STAGE_APP"
else
    SIGN_ARGS=(--force --options runtime --sign "$CODESIGN_IDENTITY")
    if [[ "$CODESIGN_TIMESTAMP" != "0" ]]; then
        SIGN_ARGS+=(--timestamp)
    fi
    codesign "${SIGN_ARGS[@]}" "$BINARY_DST"
    codesign "${SIGN_ARGS[@]}" "$STAGE_APP"
fi
codesign --verify --deep --strict --verbose=2 "$STAGE_APP"

# 打包可拖拽安装的 .dmg
printf '==> 生成 DMG 安装包：%s ...\n' "$DMG_PATH"
DMG_STAGING="$BUILD_STAGE/dmg-root"
mkdir -p "$DMG_STAGING"
ditto --norsrc --noextattr "$STAGE_APP" "$DMG_STAGING/${APP_NAME}.app"
ln -s /Applications "$DMG_STAGING/Applications"
hdiutil create -volname "$APP_NAME" -srcfolder "$DMG_STAGING" -ov -format UDZO "$STAGE_DMG" >/dev/null

# 输出到 dist/（顺手清理旧名称产物）
rm -rf "$DIST_DIR/选择计算器.app" "$DIST_DIR/选择计算器.dSYM" "$DIST_DIR"/选择计算器-*.dmg
rm -rf "$APP_DIR" "$DMG_PATH"
ditto --norsrc --noextattr "$STAGE_APP" "$APP_DIR"
cp -X "$STAGE_DMG" "$DMG_PATH"

APP_SIZE="$(du -sh "$STAGE_APP" | awk '{print $1}')"
DMG_SIZE="$(du -sh "$DMG_PATH" | awk '{print $1}')"
printf '\n已生成 .app：%s（%s，版本 %s (%s)）\n' "$APP_DIR" "$APP_SIZE" "$APP_VERSION" "$BUILD_NUMBER"
printf '已生成 .dmg：%s（%s）\n' "$DMG_PATH" "$DMG_SIZE"

if [[ "$INSTALL_LOCAL" == "1" ]]; then
    TARGET_APPS="/Applications"
    if [[ ! -w "$TARGET_APPS" ]]; then
        TARGET_APPS="$HOME/Applications"
        mkdir -p "$TARGET_APPS"
    fi
    INSTALL_PATH="$TARGET_APPS/${APP_NAME}.app"
    printf '==> 安装到 %s ...\n' "$INSTALL_PATH"
    if pgrep -x "$BUNDLE_EXEC" >/dev/null 2>&1; then
        pkill -x "$BUNDLE_EXEC" || true
        sleep 1
    fi
    rm -rf "$TARGET_APPS/选择计算器.app" "$INSTALL_PATH"
    ditto --norsrc --noextattr "$STAGE_APP" "$INSTALL_PATH"
    if command -v xattr >/dev/null 2>&1; then
        xattr -cr "$INSTALL_PATH"
    fi
    codesign --verify --deep --strict --verbose=2 "$INSTALL_PATH"
    printf '已安装成功：%s\n启动命令：open "%s"\n' "$INSTALL_PATH" "$INSTALL_PATH"
else
    printf '本地安装命令：./scripts/build-mac-app.sh --install\n'
fi
