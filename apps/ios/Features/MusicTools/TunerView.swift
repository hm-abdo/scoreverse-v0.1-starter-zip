import ScoreverseCore
import SwiftUI

struct TunerView: View {
    @EnvironmentObject private var metronome: MetronomeEngine
    @StateObject private var tuner = TunerEngine()
    @AppStorage(SettingsKey.referencePitch) private var referencePitch = 440.0
    @AppStorage(SettingsKey.tuning) private var tuningName = Tuning.presets[0].name
    @Environment(\.scenePhase) private var scenePhase

    private var tuning: Tuning { Tuning.presets.first { $0.name == tuningName } ?? Tuning.presets[0] }

    private var reading: NoteReading? {
        tuner.frequency.map { NoteReading(frequency: $0, referencePitch: referencePitch, targets: tuning.strings) }
    }

    private var isInTune: Bool { reading.map { abs($0.cents) <= 5 } ?? false }

    var body: some View {
        VStack(spacing: 28) {
            VStack(spacing: 4) {
                Text(reading.map { "\($0.name)\($0.octave)" } ?? "–")
                    .font(.system(size: 88, weight: .semibold, design: .rounded))
                    .foregroundStyle(isInTune ? Color.green : Color.primary)
                Text(advice).font(.headline)
                Text(tuner.frequency.map { String(format: "%.1f Hz", $0) } ?? " ")
                    .monospacedDigit()
                    .foregroundStyle(.secondary)
            }
            .accessibilityElement(children: .combine)

            needle

            Button {
                if tuner.state == .listening {
                    tuner.stop()
                } else {
                    // Its clicks would confuse the tuner.
                    metronome.stop()
                    Task { await tuner.start() }
                }
            } label: {
                Label(
                    tuner.state == .listening ? "Stop tuner" : "Start tuner",
                    systemImage: tuner.state == .listening ? "stop.fill" : "mic.fill"
                )
                .frame(maxWidth: .infinity)
            }
            .buttonStyle(.borderedProminent)
            .controlSize(.large)

            VStack {
                LabeledContent("Instrument") {
                    Picker("Instrument", selection: $tuningName) {
                        ForEach(Tuning.presets) { Text($0.name).tag($0.name) }
                    }
                }
                Stepper("Reference A4: \(Int(referencePitch)) Hz", value: $referencePitch, in: 415...466, step: 1)
            }
        }
        .onDisappear { tuner.stop() }
        .onChange(of: scenePhase) { _, phase in
            if phase == .background { tuner.stop() }
        }
        .onChange(of: metronome.isRunning) { _, running in
            if running { tuner.stop() }
        }
    }

    private var advice: String {
        switch tuner.state {
        case .stopped: return "Ready"
        case .microphoneDenied: return "Allow the microphone for SCOREVERSE in the Settings app"
        case .unavailable: return "No microphone is available"
        case .listening:
            guard let reading else { return "Play one note" }
            if isInTune { return "In tune" }
            return "\(Int(abs(reading.cents).rounded())) cents \(reading.cents < 0 ? "flat" : "sharp")"
        }
    }

    private var needle: some View {
        GeometryReader { area in
            let middle = area.size.width / 2
            let cents = min(max(reading?.cents ?? 0, -50), 50)
            ZStack {
                Capsule().fill(.quaternary).frame(height: 8)
                Rectangle().fill(.secondary).frame(width: 2, height: 32)
                Capsule()
                    .fill(isInTune ? Color.green : Color.orange)
                    .frame(width: 8, height: 44)
                    .offset(x: cents / 50 * (middle - 4))
                    .opacity(reading == nil ? 0 : 1)
                    .animation(.easeOut(duration: 0.12), value: cents)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
        .frame(height: 48)
        .accessibilityHidden(true)
    }
}
