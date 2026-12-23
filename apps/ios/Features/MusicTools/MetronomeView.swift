import ScoreverseCore
import SwiftUI

struct MetronomeView: View {
    @EnvironmentObject private var metronome: MetronomeEngine
    @State private var taps = TapTempo()

    var body: some View {
        VStack(spacing: 28) {
            beats
            VStack(spacing: 0) {
                Text("\(Int(metronome.settings.tempo.rounded()))")
                    .font(.system(size: 88, weight: .semibold, design: .rounded))
                    .monospacedDigit()
                Text("beats per minute").foregroundStyle(.secondary)
            }
            .accessibilityElement(children: .combine)

            HStack(spacing: 16) {
                step(-1, "minus")
                Slider(value: $metronome.settings.tempo, in: MetronomeSettings.tempoRange, step: 1) { Text("Tempo") }
                step(1, "plus")
            }

            HStack(spacing: 16) {
                Button {
                    if let tempo = taps.tap(at: ProcessInfo.processInfo.systemUptime) {
                        metronome.settings.tempo = tempo.rounded()
                    }
                } label: {
                    Text("Tap tempo").frame(maxWidth: .infinity)
                }
                .buttonStyle(.bordered)
                Button { metronome.toggle() } label: {
                    Label(
                        metronome.isRunning ? "Stop metronome" : "Start metronome",
                        systemImage: metronome.isRunning ? "stop.fill" : "play.fill"
                    )
                    .labelStyle(.titleAndIcon)
                    .frame(maxWidth: .infinity)
                }
                .buttonStyle(.borderedProminent)
            }
            .controlSize(.large)

            VStack {
                LabeledContent("Time signature") {
                    Picker("Time signature", selection: $metronome.settings.signature) {
                        ForEach(TimeSignature.common, id: \.self) { Text($0.label).tag($0) }
                    }
                }
                LabeledContent("Clicks per beat") {
                    Picker("Clicks per beat", selection: $metronome.settings.subdivision) {
                        ForEach(1...4, id: \.self) { Text("\($0)").tag($0) }
                    }
                }
            }
            Text("Tap a beat to make it strong, normal or silent.")
                .font(.footnote)
                .foregroundStyle(.secondary)
        }
        .alert("Metronome", isPresented: .isPresent($metronome.errorMessage)) {
            Button("OK", role: .cancel) {}
        } message: {
            Text(metronome.errorMessage ?? "")
        }
    }

    private func step(_ amount: Double, _ symbol: String) -> some View {
        Button { metronome.settings.tempo += amount } label: { Image(systemName: symbol).frame(width: 24, height: 24) }
            .buttonStyle(.bordered)
            .buttonRepeatBehavior(.enabled)
            .accessibilityLabel(amount > 0 ? "Faster" : "Slower")
    }

    private var beats: some View {
        TimelineView(.animation(paused: !metronome.isRunning)) { _ in
            let current = metronome.currentBeat
            HStack(spacing: 8) {
                ForEach(Array(metronome.settings.accents.enumerated()), id: \.offset) { beat, accent in
                    Button { metronome.settings.cycleAccent(ofBeat: beat) } label: {
                        Circle()
                            .fill(beat == current ? Color.accentColor : Color.secondary.opacity(accent == .silent ? 0 : 0.25))
                            .overlay { Circle().strokeBorder(Color.secondary, lineWidth: accent == .strong ? 3 : 1) }
                            .frame(maxWidth: 40, maxHeight: 40)
                            .aspectRatio(1, contentMode: .fit)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Beat \(beat + 1), \(accent.label)")
                }
            }
        }
    }
}

private extension Accent {
    var label: String {
        switch self {
        case .strong: return "strong"
        case .normal: return "normal"
        case .silent: return "silent"
        }
    }
}
