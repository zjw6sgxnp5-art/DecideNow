import AppKit
import Foundation
import WebKit

@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, NSMenuDelegate, WKNavigationDelegate {
    private var window: NSWindow!
    private var webView: WKWebView!
    private var statusItem: NSStatusItem!
    private var statusMinuteItem: NSMenuItem!
    private var isQuitting = false

    private let appEntryURL = URL(string: "choicecalc://app/index.html")!
    private let modules: [(id: String, title: String, key: String)] = [
        ("time", "01 时光天意", "1"),
        ("coin", "02 心动硬币", "2"),
        ("wheel", "03 加权转盘", "3"),
        ("arena", "04 直觉擂台", "4"),
        ("oracle", "05 灵犀签筒", "5")
    ]

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.regular)
        buildMainMenu()
        buildMainWindow()
        buildStatusItem()
        webView.load(URLRequest(url: appEntryURL))
        showAndFocusWindow()
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        showAndFocusWindow()
        return true
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        false
    }

    func applicationWillTerminate(_ notification: Notification) {
        isQuitting = true
    }

    // Hide to menu bar when clicking the red close button (GhostDeck-style persistence)
    func windowShouldClose(_ sender: NSWindow) -> Bool {
        if isQuitting {
            return true
        }
        sender.orderOut(nil)
        return false
    }

    // MARK: - Window & WKWebView

    private func buildMainWindow() {
        let initialRect = NSRect(x: 0, y: 0, width: 1180, height: 760)
        window = NSWindow(
            contentRect: initialRect,
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        window.title = "DecideNow"
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.minSize = NSSize(width: 390, height: 660)
        window.center()
        window.isReleasedWhenClosed = false
        window.backgroundColor = NSColor(srgbRed: 20.0 / 255.0, green: 24.0 / 255.0, blue: 31.0 / 255.0, alpha: 1.0)
        window.appearance = NSAppearance(named: .darkAqua)
        window.delegate = self

        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.preferences.isElementFullscreenEnabled = true
        config.setURLSchemeHandler(WebAssetSchemeHandler(webRootURL: WebAssetSchemeHandler.resolveWebRoot()), forURLScheme: "choicecalc")

        webView = WKWebView(frame: window.contentView?.bounds ?? initialRect, configuration: config)
        webView.autoresizingMask = [.width, .height]
        webView.navigationDelegate = self
        webView.setValue(false, forKey: "drawsBackground")

        window.contentView = webView
    }

    // MARK: - Main Application Menu Bar

    private func buildMainMenu() {
        let mainMenu = NSMenu()

        // App menu
        let appMenuItem = NSMenuItem()
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "关于 DecideNow", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "隐藏 DecideNow", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        let hideOthers = appMenu.addItem(withTitle: "隐藏其他", action: #selector(NSApplication.hideOtherApplications(_:)), keyEquivalent: "h")
        hideOthers.keyEquivalentModifierMask = [.command, .option]
        appMenu.addItem(withTitle: "全部显示", action: #selector(NSApplication.unhideAllApplications(_:)), keyEquivalent: "")
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "退出 DecideNow", action: #selector(quitApp), keyEquivalent: "q")
        appMenuItem.submenu = appMenu
        mainMenu.addItem(appMenuItem)

        // Edit menu (essential for Cmd+C/V/A/Z inside WKWebView inputs)
        let editMenuItem = NSMenuItem()
        let editMenu = NSMenu(title: "编辑")
        editMenu.addItem(withTitle: "撤销", action: Selector(("undo:")), keyEquivalent: "z")
        let redo = editMenu.addItem(withTitle: "重做", action: Selector(("redo:")), keyEquivalent: "z")
        redo.keyEquivalentModifierMask = [.command, .shift]
        editMenu.addItem(.separator())
        editMenu.addItem(withTitle: "剪切", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        editMenu.addItem(withTitle: "拷贝", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        editMenu.addItem(withTitle: "粘贴", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        editMenu.addItem(withTitle: "全选", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        editMenuItem.submenu = editMenu
        mainMenu.addItem(editMenuItem)

        // Modules menu (⌘1–⌘5 + ⌘R)
        let moduleMenuItem = NSMenuItem()
        let moduleMenu = NSMenu(title: "模块")
        for mod in modules {
            let item = NSMenuItem(title: mod.title, action: #selector(openModule(_:)), keyEquivalent: mod.key)
            item.target = self
            item.representedObject = mod.id
            moduleMenu.addItem(item)
        }
        moduleMenu.addItem(.separator())
        let toggleTheme = NSMenuItem(title: "切换外观（自动 / 暗黑荧光 / 工业仪器）", action: #selector(cycleTheme), keyEquivalent: "t")
        toggleTheme.target = self
        moduleMenu.addItem(toggleTheme)
        let reloadItem = NSMenuItem(title: "重新载入界面", action: #selector(reloadWebView), keyEquivalent: "r")
        reloadItem.target = self
        moduleMenu.addItem(reloadItem)
        moduleMenuItem.submenu = moduleMenu
        mainMenu.addItem(moduleMenuItem)

        // Window menu
        let windowMenuItem = NSMenuItem()
        let windowMenu = NSMenu(title: "窗口")
        windowMenu.addItem(withTitle: "最小化", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windowMenu.addItem(withTitle: "隐藏到菜单栏", action: #selector(hideToMenuBar), keyEquivalent: "w")
        windowMenu.addItem(.separator())
        let bringAll = windowMenu.addItem(withTitle: "显示主窗口", action: #selector(showAndFocusWindow), keyEquivalent: "")
        bringAll.target = self
        windowMenuItem.submenu = windowMenu
        mainMenu.addItem(windowMenuItem)

        NSApp.mainMenu = mainMenu
        NSApp.windowsMenu = windowMenu
    }

    // MARK: - Menu Bar (NSStatusItem)

    private func buildStatusItem() {
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        if let button = statusItem.button {
            if let img = NSImage(systemSymbolName: "dial.medium.fill", accessibilityDescription: "DecideNow") {
                img.isTemplate = true
                button.image = img
            } else {
                button.title = "DN"
            }
            button.toolTip = "DecideNow"
        }

        let menu = NSMenu()
        menu.delegate = self

        statusMinuteItem = NSMenuItem(title: currentMinuteParityText(), action: #selector(instantMinuteDecision), keyEquivalent: "")
        statusMinuteItem.target = self
        menu.addItem(statusMinuteItem)
        menu.addItem(.separator())

        let openItem = NSMenuItem(title: "打开 DecideNow", action: #selector(showAndFocusWindow), keyEquivalent: "")
        openItem.target = self
        menu.addItem(openItem)

        menu.addItem(.separator())
        for mod in modules {
            let item = NSMenuItem(title: mod.title, action: #selector(openModule(_:)), keyEquivalent: "")
            item.target = self
            item.representedObject = mod.id
            menu.addItem(item)
        }

        menu.addItem(.separator())
        let themeItem = NSMenuItem(title: "切换外观（自动 / 暗黑荧光 / 工业仪器）", action: #selector(cycleTheme), keyEquivalent: "")
        themeItem.target = self
        menu.addItem(themeItem)

        menu.addItem(.separator())
        let quitItem = NSMenuItem(title: "退出 DecideNow", action: #selector(quitApp), keyEquivalent: "q")
        quitItem.target = self
        menu.addItem(quitItem)

        statusItem.menu = menu
    }

    func menuNeedsUpdate(_ menu: NSMenu) {
        statusMinuteItem?.title = currentMinuteParityText()
    }

    private func currentMinuteParityText() -> String {
        let minute = Calendar.current.component(.minute, from: Date())
        let odd = minute % 2 == 1
        let mm = String(format: "%02d", minute)
        return "⚡ 此刻分钟 \(mm) → \(odd ? "单数（做）" : "双数（不做）")"
    }

    // MARK: - Actions

    @objc private func showAndFocusWindow() {
        if window.isMiniaturized {
            window.deminiaturize(nil)
        }
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    @objc private func hideToMenuBar() {
        window.orderOut(nil)
    }

    @objc private func reloadWebView() {
        webView.load(URLRequest(url: appEntryURL))
    }

    @objc private func openModule(_ sender: NSMenuItem) {
        guard let moduleId = sender.representedObject as? String else { return }
        showAndFocusWindow()
        let js = "window.ChoiceCalc && window.ChoiceCalc.App && window.ChoiceCalc.App.switchTab('\(moduleId)');"
        webView.evaluateJavaScript(js, completionHandler: nil)
    }

    @objc private func instantMinuteDecision() {
        showAndFocusWindow()
        let js = """
        if (window.ChoiceCalc && window.ChoiceCalc.App) {
          window.ChoiceCalc.App.switchTab('time');
          const btn = document.getElementById('btn-time-freeze');
          if (btn) btn.click();
        }
        """
        webView.evaluateJavaScript(js, completionHandler: nil)
    }

    @objc private func cycleTheme() {
        showAndFocusWindow()
        let js = "const b = document.getElementById('btn-theme-mode'); if (b) b.click();"
        webView.evaluateJavaScript(js, completionHandler: nil)
    }

    @objc private func quitApp() {
        isQuitting = true
        NSApp.terminate(nil)
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.run()
