import AppKit

final class Digest: NSObject, NSApplicationDelegate {
    let server = Process()
    var stopping = false
    func applicationDidFinishLaunching(_ notification: Notification) {
        let menu = NSMenu()
        let root = NSMenuItem()
        menu.addItem(root)
        let actions = NSMenu()
        root.submenu = actions
        actions.addItem(withTitle: "Quit Digest", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        NSApp.mainMenu = menu
        let runtime = Bundle.main.resourceURL!.appendingPathComponent("runtime")
        server.executableURL = runtime.appendingPathComponent("node")
        server.arguments = [runtime.appendingPathComponent("launch.mjs").path]
        server.currentDirectoryURL = runtime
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
        if server.isRunning { server.terminate() }
    }
}
let app = NSApplication.shared
let delegate = Digest()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
