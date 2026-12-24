import ScoreverseCore
import SwiftUI

/// Teaches the app the player's own head movement.
struct HandsFreeSetupView: View {
    /// Called with true when the movement was learned.
    var onFinish: (Bool) -> Void = { _ in }
    @EnvironmentObject private var handsFree: HandsFreeController
    @Environment(\.dismiss) private var dismiss

    private var isDone: Bool {
        if case .done = handsFree.setupStep { return true }
        return false
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 24) {
                Image(systemName: icon)
                    .font(.system(size: 72))
                    .foregroundStyle(isDone ? Color.green : Color.accentColor)
                    .frame(height: 100)
                    .accessibilityHidden(true)
                Text(title).font(.title2.bold())
                Text(message).foregroundStyle(.secondary)
                if case .failed = handsFree.status {
                    Button("Try again") { handsFree.startSetup() }.buttonStyle(.borderedProminent)
                }
                Spacer()
                Label("The camera picture never leaves this device and is not saved.", systemImage: "lock.shield")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
            .multilineTextAlignment(.center)
            .padding(32)
            .frame(maxWidth: 520)
            .navigationTitle("Hands-free setup")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    if !isDone { Button("Cancel") { finish(false) } }
                }
                ToolbarItem(placement: .confirmationAction) {
                    if isDone { Button("Done") { finish(true) } }
                }
            }
        }
        .interactiveDismissDisabled()
        .onAppear {
            handsFree.startSetup()
            UIApplication.shared.isIdleTimerDisabled = true
        }
        .onDisappear { UIApplication.shared.isIdleTimerDisabled = false }
    }

    private func finish(_ isLearned: Bool) {
        handsFree.endSetup()
        onFinish(isLearned)
        dismiss()
    }

    private var icon: String {
        if case .failed = handsFree.status { return "video.slash" }
        switch handsFree.setupStep {
        case .moveHead: return "arrow.right.circle"
        case .done: return "checkmark.circle.fill"
        default: return "face.smiling"
        }
    }

    private var title: String {
        if case .failed = handsFree.status { return "Camera not available" }
        switch handsFree.setupStep {
        case .moveHead: return "Now tilt your head"
        case .lookBack: return "Look at the music again"
        case .done: return "Ready"
        default: return "Look at the music"
        }
    }

    private var message: String {
        if case .failed(let reason) = handsFree.status { return reason }
        switch handsFree.setupStep {
        case .moveHead: return "Tilt it towards one shoulder, or turn it to the side. This movement will mean “next page”."
        case .lookBack: return "Go back to how you were sitting."
        case .done: return "Your movement turns to the next page. The same movement to the other side goes back a page."
        default: return "Sit as you do when you play, with your face in view of the front camera, and keep still for a moment."
        }
    }
}

struct HandsFreeSettingsView: View {
    @EnvironmentObject private var handsFree: HandsFreeController
    @State private var isSettingUp = false

    var body: some View {
        Form {
            Section {
                Button(handsFree.gesture == nil ? "Set up" : "Set up again") { isSettingUp = true }
                if handsFree.gesture != nil {
                    Button("Forget my movement", role: .destructive) { handsFree.forgetGesture() }
                }
            } footer: {
                Text("Turn pages by moving your head. To use it, open a score and choose “Turn pages with your head” from the More menu, or tap the face button in a song. It turns off when you leave the music.")
            }
            Section("Good to know") {
                Label("Tap “Hands-free” on the music to pause at once. Touch and pedals always work.", systemImage: "pause.circle")
                Label("If pages turn many times in a row, it pauses by itself.", systemImage: "exclamationmark.shield")
                Label("It needs enough light and a clear view of your face, and uses more battery.", systemImage: "sun.max")
                Label("Camera pictures are examined on this device and never saved or sent.", systemImage: "lock.shield")
            }
            .font(.subheadline)
        }
        .navigationTitle("Hands-free")
        .sheet(isPresented: $isSettingUp) { HandsFreeSetupView() }
    }
}

/// Shows on the music whether head movements are being watched. A tap pauses or resumes.
struct HandsFreeBadge: View {
    @EnvironmentObject private var handsFree: HandsFreeController

    var body: some View {
        if handsFree.isOn {
            Button { isActive ? handsFree.pause() : handsFree.start() } label: {
                Label(text, systemImage: icon)
                    .font(.subheadline)
                    .padding(.horizontal, 14)
                    .frame(minHeight: 44)
                    .background(.regularMaterial, in: Capsule())
            }
            .buttonStyle(.plain)
            .foregroundStyle(handsFree.status == .watching ? Color.green : Color.primary)
            .accessibilityLabel(isActive ? "Pause hands-free" : "Resume hands-free")
            .accessibilityValue(text)
            .accessibilityIdentifier("handsFreeBadge")
            .padding()
        }
    }

    private var isActive: Bool { handsFree.status == .watching || handsFree.status == .searching }

    private var text: String {
        switch handsFree.status {
        case .off, .watching: return "Hands-free"
        case .searching: return "Looking for your face"
        case .paused(let tooManyTurns): return tooManyTurns ? "Paused: too much movement" : "Paused"
        case .failed: return "Camera not available"
        }
    }

    private var icon: String {
        switch handsFree.status {
        case .off, .watching: return "face.smiling"
        case .searching: return "viewfinder"
        case .paused: return "play.fill"
        case .failed: return "video.slash"
        }
    }
}
