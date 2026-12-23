import SifteShared
import SwiftUI

@main
struct SifteApp: App {
    @State private var darkScreen = true

    init() {
        guard let apiUrl = Bundle.main.object(forInfoDictionaryKey: "SifteApiUrl") as? String else {
            fatalError("SifteApiUrl is missing from Info.plist")
        }
        StartKt.startSifte(apiUrl: apiUrl)
    }

    var body: some Scene {
        WindowGroup {
            SharedScreens(darkScreen: $darkScreen)
                .ignoresSafeArea()
                // Only for the clock and battery icons: the shared theme itself is always light.
                .preferredColorScheme(darkScreen ? .dark : .light)
        }
    }
}

/// Every screen is drawn by the shared Kotlin code.
private struct SharedScreens: UIViewControllerRepresentable {
    /// The feed is black, every other screen is light.
    @Binding var darkScreen: Bool

    /// Debug builds can start on one screen: `simctl launch … az.sifte.app -openScreen settings`.
    private static var openScreen: String? {
        #if DEBUG
        return UserDefaults.standard.string(forKey: "openScreen")
        #else
        return nil
        #endif
    }

    func makeUIViewController(context: Context) -> UIViewController {
        MainViewControllerKt.MainViewController(openScreen: Self.openScreen, onDarkScreen: { darkScreen = $0.boolValue })
    }

    func updateUIViewController(_ controller: UIViewController, context: Context) {}
}
