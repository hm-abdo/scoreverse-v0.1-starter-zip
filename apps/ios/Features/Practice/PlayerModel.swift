import AVFoundation
import Combine
import ScoreverseCore

/// The playing position. Separate from `PlayerModel`, so that only the views
/// showing the time are redrawn as it runs.
@MainActor
final class PlayerClock: ObservableObject {
    @Published fileprivate(set) var time = 0.0
}

/// Plays one recording, audio file or video, with speed, an A-B loop and page marks.
@MainActor
final class PlayerModel: ObservableObject {
    static let rates: [Float] = [0.25, 0.5, 0.6, 0.7, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5]

    @Published private(set) var item: MediaItem?
    @Published private(set) var isPlaying = false
    @Published private(set) var duration = 0.0
    @Published private(set) var isLearning = false
    @Published private(set) var map = TimingMap()
    @Published var loop = LoopRange()
    @Published var errorMessage: String?
    @Published var rate: Float = 1 {
        didSet {
            player.defaultRate = rate
            if isPlaying { player.rate = rate }
        }
    }

    let clock = PlayerClock()
    let player = AVPlayer()
    /// Asked to show a page when the music reaches it.
    var onPage: ((Int) -> Void)?

    private var timeObserver: Any?
    private var observers: [AnyCancellable] = []
    private var statusObserver: AnyCancellable?
    private var isSeeking = false
    private var latestSeek = 0
    /// The page last asked for. Turning by hand is respected until the next mark.
    private var followedPage: Int?

    init() {
        player.actionAtItemEnd = .pause
        timeObserver = player.addPeriodicTimeObserver(
            forInterval: CMTime(value: 1, timescale: 20), queue: .main
        ) { [weak self] time in
            MainActor.assumeIsolated { self?.tick(time.seconds) }
        }
        observers = [
            // Also follows pauses we did not ask for, such as a phone call.
            player.publisher(for: \.timeControlStatus)
                .receive(on: DispatchQueue.main)
                .sink { [weak self] status in self?.isPlaying = status != .paused },
            NotificationCenter.default.publisher(for: .AVPlayerItemDidPlayToEndTime)
                .receive(on: DispatchQueue.main)
                .sink { [weak self] note in
                    guard let self, note.object as? AVPlayerItem === self.player.currentItem else { return }
                    self.reachedEnd()
                }
        ]
    }

    deinit {
        if let timeObserver { player.removeTimeObserver(timeObserver) }
    }

    func load(_ item: MediaItem, url: URL, map: TimingMap) {
        unload()
        self.item = item
        self.map = map
        let asset = AVURLAsset(url: url, options: [AVURLAssetPreferPreciseDurationAndTimingKey: true])
        let playerItem = AVPlayerItem(asset: asset)
        // Changes the speed without changing the pitch.
        playerItem.audioTimePitchAlgorithm = .spectral
        statusObserver = playerItem.publisher(for: \.status)
            .receive(on: DispatchQueue.main)
            .sink { [weak self, weak playerItem] status in
                guard status == .failed else { return }
                self?.errorMessage = playerItem?.error?.localizedDescription ?? "This file cannot be played."
            }
        player.replaceCurrentItem(with: playerItem)
        Task { [weak self] in
            guard let length = try? await asset.load(.duration).seconds, length.isFinite else { return }
            if self?.item?.id == item.id { self?.duration = length }
        }
    }

    func unload() {
        player.pause()
        player.replaceCurrentItem(with: nil)
        statusObserver = nil
        item = nil
        isLearning = false
        map = TimingMap()
        loop = LoopRange()
        duration = 0
        clock.time = 0
        followedPage = nil
        latestSeek += 1
        isSeeking = false
    }

    func toggle() {
        if isPlaying { player.pause() } else { play() }
    }

    func play() {
        guard item != nil else { return }
        do {
            try AudioSession.preparePlayback()
        } catch {
            errorMessage = error.localizedDescription
            return
        }
        if duration > 0, clock.time >= duration - 0.05 { seek(to: loop.range?.lowerBound ?? 0) }
        followedPage = nil
        player.defaultRate = rate
        player.play()
    }

    func pause() {
        player.pause()
    }

    func seek(to time: Double) {
        let target = max(0, duration > 0 ? min(time, duration) : time)
        isSeeking = true
        latestSeek += 1
        let thisSeek = latestSeek
        clock.time = target
        player.seek(to: CMTime(seconds: target, preferredTimescale: 600), toleranceBefore: .zero, toleranceAfter: .zero) { [weak self] _ in
            Task { @MainActor in
                // A newer seek cancels this one and will finish itself.
                if let self, self.latestSeek == thisSeek { self.isSeeking = false }
            }
        }
        if !isLearning { follow(target) }
    }

    // MARK: Page marks

    /// Learns the page turns from now on, forgetting later ones learned before.
    func startLearning(page: Int) {
        map.removeMarks(after: clock.time)
        isLearning = true
        map.mark(page: page, at: clock.time)
        play()
    }

    /// Call when the shown page changes.
    func pageChanged(to page: Int) {
        if isLearning { map.mark(page: page, at: clock.time) }
    }

    func stopLearning() {
        isLearning = false
    }

    func clearMap() {
        isLearning = false
        map = TimingMap()
    }

    // MARK: Running

    private func tick(_ time: Double) {
        guard !isSeeking, item != nil, time.isFinite else { return }
        clock.time = time
        if isPlaying, !isLearning, let range = loop.range, time >= range.upperBound {
            seek(to: range.lowerBound)
        } else if isPlaying, !isLearning {
            follow(time)
        }
    }

    private func follow(_ time: Double) {
        guard let page = map.page(at: time), page != followedPage else { return }
        followedPage = page
        onPage?(page)
    }

    private func reachedEnd() {
        if !isLearning, let range = loop.range {
            seek(to: range.lowerBound)
            player.play()
        } else {
            isLearning = false
        }
    }
}
