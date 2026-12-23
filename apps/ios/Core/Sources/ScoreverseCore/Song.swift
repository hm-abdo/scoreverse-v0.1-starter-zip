import Foundation

/// Lyrics with chords. `body` is ChordPro text, the common open format for
/// song sheets, and is the only thing stored: nothing is lost on import or export.
public struct Song: Identifiable, Hashable, Sendable {
    public let id: UUID
    public var body: String
    /// Semitones to move the chords when showing the song. The body keeps the original.
    public var transpose: Int
    public var dateAdded: Date

    public init(id: UUID = UUID(), body: String, transpose: Int = 0, dateAdded: Date = Date()) {
        self.id = id
        self.body = body
        self.transpose = transpose
        self.dateAdded = dateAdded
    }

    public var title: String {
        let title = SongText.value(of: "title", in: body) ?? ""
        return title.isEmpty ? "Untitled song" : title
    }
    public var artist: String { SongText.value(of: "artist", in: body) ?? SongText.value(of: "subtitle", in: body) ?? "" }
    public var capo: Int? { SongText.value(of: "capo", in: body).flatMap(Int.init) }

    /// How long the song lasts, in seconds, if it says so.
    public var duration: TimeInterval? {
        get { SongText.value(of: "duration", in: body).flatMap(SongText.seconds) }
        set { body = SongText.setting("duration", to: newValue.map(SongText.durationText) ?? "", in: body) }
    }

    /// The key as written, or else the first chord, which is usually the tonic.
    var writtenKey: String? {
        if let key = SongText.value(of: "key", in: body), !key.isEmpty { return key }
        return SongText.lines(of: body).lazy.compactMap { line -> String? in
            guard case .lyrics(let lyrics) = line.kind else { return nil }
            return lyrics.chords.first { Chord($0.name) != nil }.flatMap { chord in
                Chord(chord.name).map { $0.root.text + ($0.suffix.hasPrefix("m") && !$0.suffix.hasPrefix("maj") ? "m" : "") }
            }
        }.first
    }

    private var transposer: Transposer { Transposer(semitones: transpose, from: writtenKey) }

    /// The key as shown, after transposing. Nil when the song does not state one.
    public var shownKey: String? {
        guard let key = SongText.value(of: "key", in: body), !key.isEmpty else { return nil }
        return transposer.key
    }

    /// What to draw, with chords in the chosen key.
    public var shownLines: [SongLine] {
        let transposer = transposer
        return SongText.lines(of: body).map { line in
            guard case .lyrics(var lyrics) = line.kind else { return line }
            for index in lyrics.chords.indices {
                lyrics.chords[index].name = transposer.transpose(lyrics.chords[index].name)
            }
            var line = line
            line.kind = .lyrics(lyrics)
            return line
        }
    }

    /// Every different chord as shown, in order of appearance.
    public var shownChords: [Chord] {
        var seen: Set<String> = []
        return shownLines.flatMap { line -> [Chord] in
            guard case .lyrics(let lyrics) = line.kind else { return [] }
            return lyrics.chords.compactMap { Chord($0.name) }
        }
        .filter { seen.insert($0.text).inserted }
    }

    /// ChordPro text in the key now shown, for sharing.
    public var exportedText: String {
        guard transpose % 12 != 0 else { return body }
        let transposer = transposer
        let hasKey = shownKey != nil
        var lines = body.components(separatedBy: "\n")
        for line in shownLines {
            if case .lyrics(let lyrics) = line.kind { lines[line.index] = lyrics.source }
        }
        let text = lines.joined(separator: "\n")
        return hasKey ? SongText.setting("key", to: transposer.key ?? "", in: text) : text
    }

    public func matches(_ search: String) -> Bool {
        let options: String.CompareOptions = [.caseInsensitive, .diacriticInsensitive]
        let lyrics = SongText.lines(of: body).compactMap { line -> String? in
            if case .lyrics(let lyrics) = line.kind { return lyrics.text }
            return nil
        }
        let haystack = ([title, artist] + lyrics).joined(separator: "\n").folding(options: options, locale: nil)
        return search.folding(options: options, locale: nil).split(whereSeparator: \.isWhitespace)
            .allSatisfy { haystack.contains($0) }
    }
}

/// One line of lyrics with chords attached to exact letters.
public struct LyricLine: Hashable, Sendable {
    public struct PlacedChord: Hashable, Sendable {
        /// Number of letters before the chord.
        public var offset: Int
        public var name: String
    }

    /// A piece of text with the chord that starts on it, if any.
    public struct Piece: Hashable, Sendable {
        public var chord: String?
        public var text: String
        public var offset: Int
    }

    public var text: String
    public var chords: [PlacedChord]

    public init(source: String) {
        var text = "", chords: [PlacedChord] = []
        var rest = Substring(source)
        while let open = rest.firstIndex(of: "[") {
            // A bracket that is never closed is ordinary text.
            guard let close = rest[open...].firstIndex(of: "]") else { break }
            text += rest[..<open]
            chords.append(PlacedChord(offset: text.count, name: String(rest[rest.index(after: open)..<close])))
            rest = rest[rest.index(after: close)...]
        }
        self.text = text + rest
        self.chords = chords
    }

    /// The line in ChordPro form.
    public var source: String {
        var result = "", letters = Array(text)[...], position = 0
        for chord in chords {
            let count = max(0, min(chord.offset - position, letters.count))
            result += String(letters.prefix(count)) + "[\(chord.name)]"
            letters = letters.dropFirst(count)
            position += count
        }
        return result + String(letters)
    }

    /// Puts a chord on a letter, replacing any chord there. Nil removes it.
    public mutating func setChord(_ name: String?, at offset: Int) {
        chords.removeAll { $0.offset == offset }
        guard let name else { return }
        let index = chords.firstIndex { $0.offset > offset } ?? chords.count
        chords.insert(PlacedChord(offset: min(offset, text.count), name: name), at: index)
    }

    /// The line split into words, each made of pieces that must stay together.
    public var words: [[Piece]] {
        let letters = Array(text)
        var cuts = Set(chords.map(\.offset))
        cuts.insert(0)
        var wordStarts: Set<Int> = [0]
        for index in letters.indices.dropFirst() where letters[index - 1] == " " && letters[index] != " " {
            wordStarts.insert(index)
            cuts.insert(index)
        }
        let edges = cuts.sorted() + [letters.count]
        var words: [[Piece]] = []
        for (start, end) in zip(edges, edges.dropFirst()) {
            let here = chords.filter { $0.offset == start }.map(\.name)
            let text = String(letters[min(start, letters.count)..<min(max(start, end), letters.count)])
            if text.isEmpty && here.isEmpty { continue }
            // Several chords on one letter are shown one after another.
            var pieces = here.dropLast().map { Piece(chord: $0, text: "", offset: start) }
            pieces.append(Piece(chord: here.last, text: text, offset: start))
            let startsWord = wordStarts.contains(start) || words.isEmpty || words.last?.last?.text.hasSuffix(" ") == true
            if startsWord { words.append(pieces) } else { words[words.count - 1] += pieces }
        }
        return words
    }
}

public struct SongLine: Hashable, Sendable, Identifiable {
    public enum Kind: Hashable, Sendable {
        case lyrics(LyricLine)
        /// A section name such as "Chorus".
        case heading(String)
        case comment(String)
        /// Guitar tablature and other text that must keep its spacing.
        case preformatted(String)
        case blank
    }

    /// The line's position in the song's text.
    public var index: Int
    public var kind: Kind
    public var isChorus: Bool
    public var id: Int { index }
}

/// Reading and changing ChordPro text.
public enum SongText {
    private static let longNames = [
        "t": "title", "st": "subtitle", "c": "comment", "ci": "comment", "cb": "comment",
        "comment_italic": "comment", "comment_box": "comment", "highlight": "comment",
        "soc": "start_of_chorus", "eoc": "end_of_chorus", "sov": "start_of_verse", "eov": "end_of_verse",
        "sob": "start_of_bridge", "eob": "end_of_bridge", "sot": "start_of_tab", "eot": "end_of_tab",
        "sog": "start_of_grid", "eog": "end_of_grid"
    ]

    /// Splits "{name: value}" into its parts.
    static func directive(_ line: String) -> (name: String, value: String)? {
        let trimmed = line.trimmingCharacters(in: .whitespaces)
        guard trimmed.hasPrefix("{"), trimmed.hasSuffix("}"), trimmed.count > 2 else { return nil }
        let inside = trimmed.dropFirst().dropLast()
        let split = inside.firstIndex { $0 == ":" || $0 == " " } ?? inside.endIndex
        let name = inside[..<split].lowercased()
        let value = inside[split...].drop { $0 == ":" || $0 == " " }.trimmingCharacters(in: .whitespaces)
        return (longNames[name] ?? name, value)
    }

    /// Reads "3:45", "1:02:03" or plain seconds.
    static func seconds(_ text: String) -> TimeInterval? {
        let parts = text.split(separator: ":", omittingEmptySubsequences: false).map { Int($0) }
        guard (1...3).contains(parts.count) else { return nil }
        var total = 0
        for part in parts {
            // The limit also keeps absurd numbers from overflowing.
            guard let part, (0...86_400).contains(part) else { return nil }
            total = total * 60 + part
        }
        return total > 0 ? TimeInterval(total) : nil
    }

    public static func durationText(_ seconds: TimeInterval) -> String {
        let seconds = Int(seconds.rounded())
        return "\(seconds / 60):" + String(format: "%02d", seconds % 60)
    }

    public static func value(of name: String, in body: String) -> String? {
        body.components(separatedBy: "\n").lazy.compactMap(directive).first { $0.name == name }?.value
    }

    /// Changes a detail such as the title, adding or removing its line as needed.
    public static func setting(_ name: String, to value: String, in body: String) -> String {
        let clean = value.replacingOccurrences(of: "\n", with: " ").replacingOccurrences(of: "}", with: ")")
            .trimmingCharacters(in: .whitespaces)
        var lines = body.components(separatedBy: "\n")
        let existing = lines.firstIndex { directive($0)?.name == name }
        switch (existing, clean.isEmpty) {
        case (let index?, false): lines[index] = "{\(name): \(clean)}"
        case (let index?, true): lines.remove(at: index)
        case (nil, false):
            let order = ["title", "subtitle", "artist", "key", "capo"]
            let mine = order.firstIndex(of: name) ?? order.count
            // After the details that normally come before it.
            let after = lines.lastIndex { line in
                directive(line).flatMap { order.firstIndex(of: $0.name) }.map { $0 < mine } ?? false
            }
            lines.insert("{\(name): \(clean)}", at: after.map { $0 + 1 } ?? 0)
        case (nil, true): break
        }
        return lines.joined(separator: "\n")
    }

    public static func lines(of body: String) -> [SongLine] {
        var result: [SongLine] = []
        var section: String?
        for (index, raw) in body.components(separatedBy: "\n").enumerated() {
            let line = raw.hasSuffix("\r") ? String(raw.dropLast()) : raw
            func add(_ kind: SongLine.Kind) {
                result.append(SongLine(index: index, kind: kind, isChorus: section == "chorus"))
            }
            if let (name, value) = directive(line) {
                if name.hasPrefix("start_of_") {
                    let kind = String(name.dropFirst("start_of_".count))
                    section = kind
                    let label = labelText(value)
                    if !label.isEmpty { add(.heading(label)) } else if kind == "chorus" || kind == "bridge" { add(.heading(kind.capitalized)) }
                } else if name.hasPrefix("end_of_") {
                    section = nil
                } else if name == "comment" {
                    add(.comment(value))
                } else if name == "chorus" {
                    add(.heading(labelText(value).isEmpty ? "Chorus" : labelText(value)))
                }
            } else if section == "tab" || section == "grid" {
                add(.preformatted(line))
            } else if line.hasPrefix("#") {
                continue // a note to the author, not shown
            } else if line.allSatisfy(\.isWhitespace) {
                add(.blank)
            } else {
                add(.lyrics(LyricLine(source: line)))
            }
        }
        return result
    }

    /// Accepts both `{sov: Verse 1}` and `{start_of_verse: label="Verse 1"}`.
    private static func labelText(_ value: String) -> String {
        guard value.hasPrefix("label=") else { return value }
        return value.dropFirst("label=".count).trimmingCharacters(in: CharacterSet(charactersIn: "\""))
    }

    /// Replaces one line of lyrics, for example after moving a chord.
    public static func replacing(line index: Int, with lyrics: LyricLine, in body: String) -> String {
        var lines = body.components(separatedBy: "\n")
        guard lines.indices.contains(index) else { return body }
        lines[index] = lyrics.source
        return lines.joined(separator: "\n")
    }

    // MARK: Import

    /// Turns a text file into ChordPro. ChordPro text is returned as it is;
    /// sheets with chords on their own line above the words are converted.
    public static func imported(_ text: String, fallbackTitle: String) -> String {
        let text = text.replacingOccurrences(of: "\r\n", with: "\n").replacingOccurrences(of: "\u{FEFF}", with: "")
        let body = isChordPro(text) ? text : convertingChordLines(in: text)
        return value(of: "title", in: body) == nil ? setting("title", to: fallbackTitle, in: body) : body
    }

    private static func isChordPro(_ text: String) -> Bool {
        text.components(separatedBy: "\n").contains { line in
            directive(line) != nil || LyricLine(source: line).chords.contains { Chord($0.name) != nil }
        }
    }

    public static func convertingChordLines(in text: String) -> String {
        let lines = text.components(separatedBy: "\n")
        var result: [String] = [], index = 0
        while index < lines.count {
            let line = lines[index]
            defer { index += 1 }
            if let name = sectionName(line) {
                result.append("{comment: \(name)}")
                continue
            }
            guard let chords = chordColumns(line) else {
                result.append(line)
                continue
            }
            var lyrics = LyricLine(source: "")
            if index + 1 < lines.count {
                let next = lines[index + 1]
                if !next.allSatisfy(\.isWhitespace), chordColumns(next) == nil, sectionName(next) == nil {
                    lyrics.text = next
                    index += 1
                }
            }
            // Chords beyond the end of the words need spaces to stand on.
            let width = chords.last?.offset ?? 0
            if lyrics.text.count < width { lyrics.text += String(repeating: " ", count: width - lyrics.text.count) }
            lyrics.chords = chords
            result.append(lyrics.source)
        }
        return result.joined(separator: "\n")
    }

    /// The chords and their columns, if the line holds nothing but chords.
    private static func chordColumns(_ line: String) -> [LyricLine.PlacedChord]? {
        var chords: [LyricLine.PlacedChord] = [], word = "", start = 0
        for (column, character) in (line + " ").enumerated() {
            if !character.isWhitespace {
                if word.isEmpty { start = column }
                word.append(character)
            } else if !word.isEmpty {
                if Chord(word) != nil || word == "N.C." {
                    chords.append(.init(offset: start, name: word))
                } else if word != "|" && word != "-" {
                    return nil
                }
                word = ""
            }
        }
        return chords.isEmpty ? nil : chords
    }

    /// "[Verse 1]" on a line of its own names a section.
    private static func sectionName(_ line: String) -> String? {
        let trimmed = line.trimmingCharacters(in: .whitespaces)
        guard trimmed.hasPrefix("["), trimmed.hasSuffix("]"), trimmed.count > 2 else { return nil }
        let name = String(trimmed.dropFirst().dropLast())
        return name.contains("[") || Chord(name) != nil ? nil : name
    }
}
