import Foundation

// What a GGUF file says before its weights: metadata, and each tensor's type, shape and place. The file comes from the
// network, so every count and length is held against the bytes that are there before anything is read or allocated.
struct GGUFHeader: Sendable {
  enum Value: Sendable {
    case integer(Int)
    case number(Double)
    case flag(Bool)
    case text(String)
    case integers([Int])
    case texts([String])
    // Read past, never kept: no build this app converts needs one.
    case unused
  }

  struct Tensor: Sendable, Equatable {
    // In file order, which is the reverse of MLX's: the first is the width of a row.
    let dimensions: [Int]
    let type: UInt32
    // From the start of the file.
    let offset: Int64
  }

  private(set) var values: [String: Value] = [:]
  // How many items each list has, known even for the one the bytes end in.
  private(set) var lengths: [String: Int] = [:]
  private(set) var tensors: [String: Tensor] = [:]
  // False when the bytes ended first: then `values` holds the entries that came whole, and no tensor is listed.
  private(set) var isComplete = false

  static let mediaType = "application/vnd.ollama.image.model"
  static let maxBytes = 64 << 20
  private static let firstRead = 16 << 20
  private static let maxEntries: UInt64 = 4096
  private static let maxTensors: UInt64 = 100_000
  private static let maxDimensions: UInt32 = 4
  private static let maxAlignment = 1 << 16
  private static let defaultAlignment = 32
  private static let arrayType: UInt32 = 9

  func integer(_ key: String) -> Int? { if case .integer(let value) = values[key] { value } else { nil } }
  func number(_ key: String) -> Double? { if case .number(let value) = values[key] { value } else { nil } }
  func flag(_ key: String) -> Bool? { if case .flag(let value) = values[key] { value } else { nil } }
  func text(_ key: String) -> String? { if case .text(let value) = values[key] { value } else { nil } }
  func integers(_ key: String) -> [Int]? { if case .integers(let value) = values[key] { value } else { nil } }
  func texts(_ key: String) -> [String]? { if case .texts(let value) = values[key] { value } else { nil } }

  init(file: URL) throws {
    let handle = try FileHandle(forReadingFrom: file)
    defer { try? handle.close() }
    let fileBytes = try handle.seekToEnd()
    var count = Self.firstRead
    while true {
      try handle.seek(toOffset: 0)
      try self.init(prefix: handle.read(upToCount: count) ?? Data(), name: file.lastPathComponent)
      if isComplete { return }
      guard count < Self.maxBytes, UInt64(count) < fileBytes else {
        throw OllamaRegistryError.malformedTensor(file.lastPathComponent)
      }
      count *= 2
    }
  }

  init(prefix: Data, name: String) throws {
    do {
      try prefix.withUnsafeBytes { bytes in
        var reader = Reader(bytes: bytes)
        try read(&reader)
      }
      isComplete = true
    } catch Failure.ended {
      tensors = [:]
    } catch is Failure {
      throw OllamaRegistryError.malformedTensor(name)
    }
  }

  private enum Failure: Error { case ended, malformed }

  private mutating func read(_ reader: inout Reader) throws {
    guard try reader.integer(UInt32.self) == 0x4655_4747, [2, 3].contains(try reader.integer(UInt32.self)) else {
      throw Failure.malformed
    }
    let (tensorCount, entryCount) = (try reader.integer(UInt64.self), try reader.integer(UInt64.self))
    guard tensorCount <= Self.maxTensors, entryCount <= Self.maxEntries else { throw Failure.malformed }
    for _ in 0 ..< entryCount {
      let key = try reader.text()
      let type = try reader.integer(UInt32.self)
      if type == Self.arrayType { lengths[key] = reader.arrayLength }
      let value = try reader.value(ofType: type)
      guard values.updateValue(value, forKey: key) == nil else { throw Failure.malformed }
    }
    let alignment = integer("general.alignment") ?? Self.defaultAlignment
    guard (1 ... Self.maxAlignment).contains(alignment), alignment & (alignment - 1) == 0 else { throw Failure.malformed }
    var found: [String: Tensor] = [:]
    for _ in 0 ..< tensorCount {
      let name = try reader.text()
      let rank = try reader.integer(UInt32.self)
      guard (1 ... Self.maxDimensions).contains(rank) else { throw Failure.malformed }
      let dimensions = try (0 ..< rank).map { _ in try reader.integer(UInt64.self) }
      let type = try reader.integer(UInt32.self)
      let offset = try reader.integer(UInt64.self)
      guard dimensions.allSatisfy({ (1 ... UInt64(Int32.max)).contains($0) }),
        offset <= UInt64(TensorHeader.maxFileBytes), offset % UInt64(alignment) == 0,
        found.updateValue(
          Tensor(dimensions: dimensions.map(Int.init), type: type, offset: Int64(offset)), forKey: name) == nil
      else { throw Failure.malformed }
    }
    let start = Int64((reader.position + alignment - 1) / alignment * alignment)
    tensors = found.mapValues { Tensor(dimensions: $0.dimensions, type: $0.type, offset: $0.offset + start) }
  }

  private struct Reader {
    let bytes: UnsafeRawBufferPointer
    var position = 0

    private mutating func take(_ count: Int) throws -> UnsafeRawBufferPointer {
      guard count <= bytes.count - position else { throw Failure.ended }
      defer { position += count }
      return UnsafeRawBufferPointer(rebasing: bytes[position ..< position + count])
    }

    mutating func integer<T: FixedWidthInteger>(_ type: T.Type) throws -> T {
      T(littleEndian: try take(MemoryLayout<T>.size).loadUnaligned(as: T.self))
    }

    mutating func text() throws -> String {
      let length = try integer(UInt64.self)
      guard length <= UInt64(GGUFHeader.maxBytes) else { throw Failure.malformed }
      guard let text = String(bytes: try take(Int(length)), encoding: .utf8) else { throw Failure.malformed }
      return text
    }

    mutating func value(ofType type: UInt32) throws -> Value {
      switch type {
      case 0: .integer(Int(try integer(UInt8.self)))
      case 1: .integer(Int(try integer(Int8.self)))
      case 2: .integer(Int(try integer(UInt16.self)))
      case 3: .integer(Int(try integer(Int16.self)))
      case 4: .integer(Int(try integer(UInt32.self)))
      case 5: .integer(Int(try integer(Int32.self)))
      case 6: .number(Double(Float(bitPattern: try integer(UInt32.self))))
      case 7: .flag(try integer(UInt8.self) != 0)
      case 8: .text(try text())
      case 9: try array()
      case 10: Int(exactly: try integer(UInt64.self)).map(Value.integer) ?? .unused
      case 11: .integer(Int(try integer(Int64.self)))
      case 12: .number(Double(bitPattern: try integer(UInt64.self)))
      default: throw Failure.malformed
      }
    }

    // Of the array that starts here, without reading on.
    var arrayLength: Int? {
      var ahead = self
      guard (try? ahead.integer(UInt32.self)) != nil, let length = try? ahead.integer(UInt64.self),
        length <= UInt64(GGUFHeader.maxBytes)
      else { return nil }
      return Int(length)
    }

    private mutating func array() throws -> Value {
      let type = try integer(UInt32.self)
      // An element takes a byte at least, so this also bounds the loops below.
      let length = try integer(UInt64.self)
      guard length <= UInt64(GGUFHeader.maxBytes) else { throw Failure.malformed }
      let count = Int(length)
      switch type {
      case 5:
        let raw = try take(count * 4)
        return .integers((0 ..< count).map { Int(Int32(littleEndian: raw.loadUnaligned(fromByteOffset: $0 * 4, as: Int32.self))) })
      case 8:
        var texts: [String] = []
        for _ in 0 ..< count { texts.append(try text()) }
        return .texts(texts)
      case 9: throw Failure.malformed
      default:
        for _ in 0 ..< count { _ = try value(ofType: type) }
        return .unused
      }
    }
  }
}
