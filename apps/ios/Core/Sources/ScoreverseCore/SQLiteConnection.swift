import Foundation
import SQLite3

struct SQLiteError: LocalizedError {
    let code: Int32
    let message: String

    /// The file itself is broken, as opposed to busy, unreadable or full.
    var meansDamagedFile: Bool { code == SQLITE_CORRUPT || code == SQLITE_NOTADB }
    var errorDescription: String? { "Library database error \(code): \(message)" }
}

enum SQLiteValue {
    case text(String)
    case int(Int)
    case real(Double)
    case null
}

/// A thin wrapper over SQLite, which is built into iOS. Use from one thread.
final class SQLiteConnection {
    private var handle: OpaquePointer?

    init(path: String) throws {
        let code = sqlite3_open_v2(path, &handle, SQLITE_OPEN_READWRITE | SQLITE_OPEN_CREATE, nil)
        guard code == SQLITE_OK else {
            let error = lastError(code)
            sqlite3_close(handle)
            handle = nil
            throw error
        }
    }

    deinit { sqlite3_close(handle) }

    /// Runs one or more statements that take no values.
    func execute(_ sql: String) throws {
        let code = sqlite3_exec(handle, sql, nil, nil, nil)
        guard code == SQLITE_OK else { throw lastError(code) }
    }

    func run(_ sql: String, _ values: [SQLiteValue] = []) throws {
        _ = try query(sql, values) { _ in }
    }

    func query<T>(_ sql: String, _ values: [SQLiteValue] = [], _ read: (Row) throws -> T) throws -> [T] {
        var statement: OpaquePointer?
        let prepared = sqlite3_prepare_v2(handle, sql, -1, &statement, nil)
        guard prepared == SQLITE_OK, let statement else { throw lastError(prepared) }
        defer { sqlite3_finalize(statement) }

        // Tells SQLite to copy the string, since Swift may free it.
        let copy = unsafeBitCast(-1, to: sqlite3_destructor_type.self)
        for (offset, value) in values.enumerated() {
            let index = Int32(offset + 1)
            let code: Int32
            switch value {
            case .text(let text): code = sqlite3_bind_text(statement, index, text, -1, copy)
            case .int(let int): code = sqlite3_bind_int64(statement, index, Int64(int))
            case .real(let real): code = sqlite3_bind_double(statement, index, real)
            case .null: code = sqlite3_bind_null(statement, index)
            }
            guard code == SQLITE_OK else { throw lastError(code) }
        }

        var results: [T] = []
        while true {
            let code = sqlite3_step(statement)
            if code == SQLITE_DONE { return results }
            guard code == SQLITE_ROW else { throw lastError(code) }
            results.append(try read(Row(statement: statement)))
        }
    }

    /// All of `work` is saved, or none of it.
    func transaction(_ work: () throws -> Void) throws {
        try execute("BEGIN IMMEDIATE")
        do {
            try work()
            try execute("COMMIT")
        } catch {
            try? execute("ROLLBACK")
            throw error
        }
    }

    private func lastError(_ code: Int32) -> SQLiteError {
        SQLiteError(code: code, message: handle.map { String(cString: sqlite3_errmsg($0)) } ?? "could not open")
    }

    struct Row {
        fileprivate let statement: OpaquePointer

        private func isNull(_ column: Int32) -> Bool { sqlite3_column_type(statement, column) == SQLITE_NULL }

        func text(_ column: Int32) -> String {
            sqlite3_column_text(statement, column).map { String(cString: $0) } ?? ""
        }
        func int(_ column: Int32) -> Int { Int(sqlite3_column_int64(statement, column)) }
        func optionalInt(_ column: Int32) -> Int? { isNull(column) ? nil : int(column) }
        func real(_ column: Int32) -> Double { sqlite3_column_double(statement, column) }
        func date(_ column: Int32) -> Date { Date(timeIntervalSince1970: real(column)) }
        func optionalDate(_ column: Int32) -> Date? { isNull(column) ? nil : date(column) }
        func uuid(_ column: Int32) throws -> UUID {
            guard let id = UUID(uuidString: text(column)) else {
                throw SQLiteError(code: SQLITE_CORRUPT, message: "invalid identifier")
            }
            return id
        }
    }
}
