import Foundation

public enum BackupError: LocalizedError, Equatable {
    case notABackup, damaged, fileChanged(String)

    public var errorDescription: String? {
        switch self {
        case .notABackup: return "This file is not a SCOREVERSE backup."
        case .damaged: return "This backup is damaged or incomplete. Nothing was restored."
        case .fileChanged(let name): return "“\(name)” changed while the backup was made. Try again."
        }
    }
}

/// Packs files into one, with a checksum for each. iOS can make zip files but
/// has no way to open them, hence this simple format:
///
///     "SCOREVERSE-BACKUP-1\n"
///     for each file: path length (4 bytes), path, size (8), content, CRC-32 (4)
///     0xFFFFFFFF, number of files (4)
///
/// Numbers are big-endian. Files are copied in pieces, so large videos need little memory.
public enum BackupArchive {
    public struct Entry: Sendable {
        /// Where the file goes, relative to the library folder.
        public var path: String
        public var source: URL

        public init(path: String, source: URL) {
            self.path = path
            self.source = source
        }
    }

    private static let header = Data("SCOREVERSE-BACKUP-1\n".utf8)
    private static let end = UInt32.max
    private static let pieceSize = 1 << 20

    public static func write(_ entries: [Entry], to url: URL) throws {
        guard FileManager.default.createFile(atPath: url.path, contents: nil) else { throw CocoaError(.fileWriteUnknown) }
        let output = try FileHandle(forWritingTo: url)
        defer { try? output.close() }
        try output.write(contentsOf: header)
        for entry in entries {
            let input = try FileHandle(forReadingFrom: entry.source)
            defer { try? input.close() }
            let size = try input.seekToEnd()
            try input.seek(toOffset: 0)
            let path = Data(entry.path.utf8)
            try output.write(contentsOf: bytes(UInt32(path.count)) + path + bytes(size))
            var checksum = CRC32()
            try copy(size, from: input, to: output, checksum: &checksum, orThrow: .fileChanged(entry.source.lastPathComponent))
            try output.write(contentsOf: bytes(checksum.value))
        }
        try output.write(contentsOf: bytes(end) + bytes(UInt32(entries.count)))
        try output.synchronize()
    }

    /// Unpacks into an empty folder. Throws unless every file is complete and correct.
    public static func extract(_ url: URL, to folder: URL) throws {
        let input = try FileHandle(forReadingFrom: url)
        defer { try? input.close() }
        guard try input.read(upToCount: header.count) == header else { throw BackupError.notABackup }
        func number<T: FixedWidthInteger>(_ type: T.Type) throws -> T {
            let data = try input.read(upToCount: MemoryLayout<T>.size) ?? Data()
            guard data.count == MemoryLayout<T>.size else { throw BackupError.damaged }
            return data.reduce(0) { $0 << 8 | T($1) }
        }
        var count: UInt32 = 0
        while true {
            let length = try number(UInt32.self)
            if length == end { break }
            guard (1...2048).contains(length), let data = try input.read(upToCount: Int(length)), data.count == Int(length),
                  let path = String(data: data, encoding: .utf8), isSafe(path) else { throw BackupError.damaged }
            let target = folder.appendingPathComponent(path)
            try FileManager.default.createDirectory(at: target.deletingLastPathComponent(), withIntermediateDirectories: true)
            guard !FileManager.default.fileExists(atPath: target.path),
                  FileManager.default.createFile(atPath: target.path, contents: nil) else { throw BackupError.damaged }
            let output = try FileHandle(forWritingTo: target)
            defer { try? output.close() }
            var checksum = CRC32()
            try copy(try number(UInt64.self), from: input, to: output, checksum: &checksum, orThrow: .damaged)
            guard try number(UInt32.self) == checksum.value else { throw BackupError.damaged }
            count += 1
        }
        guard try number(UInt32.self) == count else { throw BackupError.damaged }
    }

    /// A file from elsewhere must never write outside the folder it is unpacked into.
    static func isSafe(_ path: String) -> Bool {
        !path.contains("\0") && path.split(separator: "/", omittingEmptySubsequences: false)
            .allSatisfy { !$0.isEmpty && $0 != "." && $0 != ".." }
    }

    private static func copy(
        _ size: UInt64, from input: FileHandle, to output: FileHandle, checksum: inout CRC32, orThrow error: BackupError
    ) throws {
        var left = size
        while left > 0 {
            guard let data = try input.read(upToCount: Int(min(left, UInt64(pieceSize)))), !data.isEmpty else { throw error }
            checksum.add(data)
            try output.write(contentsOf: data)
            left -= UInt64(data.count)
        }
    }

    private static func bytes<T: FixedWidthInteger>(_ number: T) -> Data {
        withUnsafeBytes(of: number.bigEndian) { Data($0) }
    }
}

/// The common checksum also used by zip and PNG.
struct CRC32 {
    private static let table: [UInt32] = (0..<256).map { index in
        (0..<8).reduce(UInt32(index)) { value, _ in value & 1 == 1 ? 0xEDB8_8320 ^ (value >> 1) : value >> 1 }
    }
    private var state = UInt32.max
    var value: UInt32 { ~state }

    mutating func add(_ data: Data) {
        var state = self.state
        Self.table.withUnsafeBufferPointer { table in
            for byte in data { state = table[Int((state ^ UInt32(byte)) & 0xFF)] ^ (state >> 8) }
        }
        self.state = state
    }
}
