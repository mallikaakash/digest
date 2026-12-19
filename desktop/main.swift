import AppKit

final class Digest: NSObject, NSApplicationDelegate {
    let server = Process()
    var stopping = false
    private var libraryURL: URL?
    private var pendingOutput = Data()
    private let output = Pipe()
    private let libraryItem = NSMenuItem(title: "Open Library", action: #selector(openLibrary), keyEquivalent: "o")

    // The server chooses a new loopback port on every launch. Only accept its
    // exact readiness message, even when stdout arrives in several reads.
    func receiveOutput(_ data: Data) {
        guard libraryURL == nil else { return }
        pendingOutput.append(data)
        while let end = pendingOutput.firstIndex(of: 10) {
            let line = String(decoding: pendingOutput[..<end], as: UTF8.self)
            pendingOutput.removeSubrange(...end)
            let prefix = "Digest ready http://127.0.0.1:"
            guard line.hasPrefix(prefix), line.hasSuffix("/library"),
                  let port = UInt16(line.dropFirst(prefix.count).dropLast(8)), port > 0 else { continue }
            libraryURL = URL(string: "http://127.0.0.1:\(port)/library")
            libraryItem.isEnabled = true
            pendingOutput.removeAll()
            return
        }
        if pendingOutput.count > 8192 { pendingOutput.removeAll() }
    }

    @objc func openLibrary() {
        if let url = libraryURL { NSWorkspace.shared.open(url) }
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        // The initial browser tab is opened by launch.mjs once startup finishes.
        if !flag { openLibrary() }
        return true
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        let menu = NSMenu()
        let root = NSMenuItem()
        menu.addItem(root)
        let actions = NSMenu()
        root.submenu = actions
        actions.autoenablesItems = false
        libraryItem.target = self
        libraryItem.isEnabled = false
        actions.addItem(libraryItem)
        actions.addItem(.separator())
        actions.addItem(withTitle: "Quit Digest", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        NSApp.mainMenu = menu
        let runtime = Bundle.main.resourceURL!.appendingPathComponent("runtime")
        server.executableURL = runtime.appendingPathComponent("node")
        server.arguments = [runtime.appendingPathComponent("launch.mjs").path]
        server.currentDirectoryURL = runtime
        server.standardOutput = output
        output.fileHandleForReading.readabilityHandler = { [weak self] handle in
            let data = handle.availableData
            if data.isEmpty { handle.readabilityHandler = nil; return }
            DispatchQueue.main.async { self?.receiveOutput(data) }
        }
        server.terminationHandler = { _ in
            DispatchQueue.main.async { if !self.stopping { self.failed() } }
        }
        do { try server.run() } catch { failed() }
    }
    func failed() {
        let alert = NSAlert()
        alert.messageText = "Digest could not start"
        alert.informativeText = "Check access to your Application Support folder and try opening Digest again."
        alert.runModal()
        NSApp.terminate(nil)
    }
    func applicationWillTerminate(_ notification: Notification) {
        stopping = true
        output.fileHandleForReading.readabilityHandler = nil
        if server.isRunning { server.terminate() }
    }
}
let app = NSApplication.shared
let delegate = Digest()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
