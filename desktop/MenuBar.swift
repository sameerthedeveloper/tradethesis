// TradeThesis in the Mac menu bar: shows whether the server is running and controls it.
import AppKit

let info = Bundle.main.infoDictionary ?? [:]
let home = info["TTHome"] as? String ?? NSHomeDirectory() + "/.tradethesis"
let port = info["TTPort"] as? String ?? "3737"
let base = "http://127.0.0.1:\(port)"
let agentPath = NSHomeDirectory() + "/Library/LaunchAgents/com.tradethesis.menubar.plist"

final class AppDelegate: NSObject, NSApplicationDelegate, NSMenuDelegate {
    var item: NSStatusItem!
    var running = false
    var busy = true
    var aiChosen = "auto"
    var aiActive = ""
    var aiFound: [String: Bool] = [:]

    func applicationDidFinishLaunching(_ note: Notification) {
        item = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        let icon = NSImage(systemSymbolName: "chart.line.uptrend.xyaxis", accessibilityDescription: "TradeThesis")
        icon?.isTemplate = true
        item.button?.image = icon
        item.button?.toolTip = "TradeThesis"
        let menu = NSMenu()
        menu.delegate = self
        menu.autoenablesItems = false
        item.menu = menu
        redraw()
        let openAfter = !CommandLine.arguments.contains("--background")
        control("start") { ok in
            if ok && openAfter { self.openApp() }
            if !ok { self.alert("TradeThesis did not start", "Choose “View log” in the menu bar to see why.") }
        }
        Timer.scheduledTimer(withTimeInterval: 4, repeats: true) { _ in self.check() }
    }

    // Opening the app again while it is running just shows it.
    func applicationShouldHandleReopen(_ app: NSApplication, hasVisibleWindows: Bool) -> Bool { openApp(); return false }
    func applicationWillTerminate(_ note: Notification) { _ = runScript("stop") }

    @discardableResult
    func runScript(_ command: String) -> Bool {
        let process = Process()
        process.executableURL = URL(fileURLWithPath: "/bin/bash")
        process.arguments = [home + "/bin/tradethesis", command]
        process.standardOutput = FileHandle.nullDevice
        process.standardError = FileHandle.nullDevice
        do { try process.run() } catch { return false }
        process.waitUntilExit()
        return process.terminationStatus == 0
    }
    func control(_ command: String, then: ((Bool) -> Void)? = nil) {
        busy = true
        redraw()
        DispatchQueue.global().async {
            let ok = self.runScript(command)
            DispatchQueue.main.async { self.busy = false; self.check(); then?(ok) }
        }
    }
    func check() {
        var request = URLRequest(url: URL(string: base + "/api/config")!)
        request.timeoutInterval = 3
        URLSession.shared.dataTask(with: request) { data, response, _ in
            DispatchQueue.main.async {
                self.running = response != nil
                if let data = data, let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any] { self.readAI(json) }
                self.redraw()
            }
        }.resume()
    }
    func readAI(_ json: [String: Any]) {
        guard let ai = json["ai"] as? [String: Any] else { return }
        aiChosen = ai["chosen"] as? String ?? "auto"
        aiActive = ai["active"] as? String ?? ""
        aiFound = ai["found"] as? [String: Bool] ?? [:]
    }
    func redraw() {
        item.button?.appearsDisabled = !running
    }

    func menuNeedsUpdate(_ menu: NSMenu) {
        menu.removeAllItems()
        let state = busy ? "Working…" : running ? "Running" : "Stopped"
        let colour: NSColor = busy ? .systemOrange : running ? .systemGreen : .systemGray
        let title = NSMutableAttributedString(string: "●  ", attributes: [.foregroundColor: colour, .font: NSFont.menuFont(ofSize: 11)])
        title.append(NSAttributedString(string: "TradeThesis · " + state, attributes: [.font: NSFont.boldSystemFont(ofSize: 13)]))
        let header = NSMenuItem()
        header.attributedTitle = title
        header.isEnabled = false
        menu.addItem(header)
        if running {
            let address = NSMenuItem(title: "127.0.0.1:\(port) · only this Mac", action: nil, keyEquivalent: "")
            address.isEnabled = false
            menu.addItem(address)
        }
        menu.addItem(.separator())
        add(menu, "Open TradeThesis", #selector(openApp), "o", enabled: running)
        add(menu, running ? "Stop server" : "Start server", #selector(toggle), "", enabled: !busy)
        add(menu, "Restart", #selector(restart), "r", enabled: running && !busy)
        menu.addItem(.separator())

        let current = aiActive == "codex" ? "ChatGPT" : aiActive == "claude" ? "Claude Code" : aiChosen == "off" ? "Off" : "None found"
        let aiItem = NSMenuItem(title: "AI: " + current, action: nil, keyEquivalent: "")
        let sub = NSMenu()
        sub.autoenablesItems = false
        for (value, label) in [("auto", "Automatic"), ("claude", "Claude Code"), ("codex", "ChatGPT (Codex)"), ("off", "Off")] {
            let installed = value == "auto" || value == "off" || aiFound[value] == true
            let choice = add(sub, installed ? label : label + " — not installed", #selector(pickAI(_:)), "", enabled: installed && running)
            choice.representedObject = value
            choice.state = value == aiChosen ? .on : .off
        }
        aiItem.submenu = sub
        aiItem.isEnabled = running
        menu.addItem(aiItem)
        menu.addItem(.separator())
        add(menu, "Edit data keys…", #selector(editKeys), ",")
        add(menu, "View log…", #selector(viewLog), "")
        add(menu, "Start at login", #selector(toggleLogin), "").state = FileManager.default.fileExists(atPath: agentPath) ? .on : .off
        menu.addItem(.separator())
        add(menu, "Quit TradeThesis", #selector(quit), "q")
    }
    @discardableResult
    func add(_ menu: NSMenu, _ title: String, _ action: Selector, _ key: String, enabled: Bool = true) -> NSMenuItem {
        let entry = NSMenuItem(title: title, action: action, keyEquivalent: key)
        entry.target = self
        entry.isEnabled = enabled
        menu.addItem(entry)
        return entry
    }

    @objc func openApp() { NSWorkspace.shared.open(URL(string: base + "/app")!) }
    @objc func toggle() { control(running ? "stop" : "start") }
    @objc func restart() { control("restart") }
    @objc func quit() { NSApp.terminate(nil) }
    @objc func editKeys() {
        let process = Process()
        process.executableURL = URL(fileURLWithPath: "/usr/bin/open")
        process.arguments = ["-t", home + "/keys.env"]
        try? process.run()
    }
    @objc func viewLog() { NSWorkspace.shared.open(URL(fileURLWithPath: home + "/server.log")) }
    @objc func pickAI(_ sender: NSMenuItem) {
        guard let value = sender.representedObject as? String else { return }
        var request = URLRequest(url: URL(string: base + "/api/ai")!)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try? JSONSerialization.data(withJSONObject: ["provider": value])
        URLSession.shared.dataTask(with: request) { _, _, _ in DispatchQueue.main.async { self.check() } }.resume()
    }
    @objc func toggleLogin() {
        if FileManager.default.fileExists(atPath: agentPath) {
            try? FileManager.default.removeItem(atPath: agentPath)
            return
        }
        let plist: [String: Any] = ["Label": "com.tradethesis.menubar", "ProgramArguments": [Bundle.main.executablePath!, "--background"], "RunAtLoad": true]
        try? FileManager.default.createDirectory(atPath: (agentPath as NSString).deletingLastPathComponent, withIntermediateDirectories: true)
        (plist as NSDictionary).write(toFile: agentPath, atomically: true)
    }
    func alert(_ title: String, _ text: String) {
        let box = NSAlert()
        box.messageText = title
        box.informativeText = text
        NSApp.activate(ignoringOtherApps: true)
        box.runModal()
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.accessory)
app.run()
