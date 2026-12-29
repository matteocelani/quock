import Foundation
import MLX
import MLXLLM
import MLXLMCommon
import MLXNN

// The input table of a rotated model whose head is a matrix of its own: 286 MB of a 9b, of which a token needs 1 KB.
// This model reads its table inside a compiled step, where a token has no value yet that `pread` could be given. So the
// file is mapped and the CPU picks the rows: the GPU would pull in the whole table.
final class FlashPackedEmbedding: HadamardQuantizedEmbedding {
  struct Layout: Codable, Equatable {
    let file: String
    let rows: Int
    let dims: Int
    let codes: Int
    let scales: Int
    let biases: Int
  }

  // In a class of its own because a module takes every array it holds for a parameter.
  private final class Table {
    let codes, scales, biases: MLXArray

    init(_ file: URL, layout: Layout) throws {
      let mapping = try Mapping(file)
      let bytes = MLXArray(rawPointer: mapping.base, [mapping.size], dtype: .uint8) { _ = mapping }
      func part(_ start: Int, _ columns: Int, _ dtype: DType) throws -> MLXArray {
        let end = start + layout.rows * columns * dtype.size
        guard start >= 0, end <= mapping.fileSize else { throw FlashEmbeddingError.unreadable(file.lastPathComponent) }
        return bytes[start ..< end, stream: .cpu].view(dtype: dtype, stream: .cpu)
          .reshaped([layout.rows, columns], stream: .cpu)
      }
      let groups = layout.dims / TernaryBuild.format.groupSize
      codes = try part(layout.codes, layout.dims * TernaryBuild.format.bits / 32, .uint32)
      scales = try part(layout.scales, groups, .float16)
      biases = try part(layout.biases, groups, .float16)
      try checkedEval([codes, scales, biases])
    }

    func rows(_ ids: MLXArray) -> (codes: MLXArray, scales: MLXArray, biases: MLXArray) {
      (
        codes.take(ids, axis: 0, stream: .cpu), scales.take(ids, axis: 0, stream: .cpu),
        biases.take(ids, axis: 0, stream: .cpu)
      )
    }
  }

  private final class Mapping {
    let base: UnsafeMutableRawPointer
    let fileSize: Int
    // Whole pages, or Metal refuses the memory and MLX copies the table without a word.
    let size: Int

    init(_ file: URL) throws {
      let descriptor = open(file.path(percentEncoded: false), O_RDONLY)
      guard descriptor >= 0 else { throw FlashEmbeddingError.unreadable(file.lastPathComponent) }
      defer { close(descriptor) }
      let page = Int(getpagesize())
      fileSize = Int(lseek(descriptor, 0, SEEK_END))
      size = (fileSize + page - 1) / page * page
      guard fileSize > 0, size <= Int(Int32.max), let base = mmap(nil, size, PROT_READ, MAP_SHARED, descriptor, 0),
        base != MAP_FAILED
      else { throw FlashEmbeddingError.unreadable(file.lastPathComponent) }
      // Tokens are all over the table, and reading ahead of one brings in rows nobody asked for.
      madvise(base, size, MADV_RANDOM)
      self.base = base
      FlashPackedEmbedding.mapped.add(size)
    }

    deinit {
      munmap(base, size)
      FlashPackedEmbedding.mapped.add(-size)
    }
  }

  // MLX counts a mapped file as memory in use, while iOS neither charges it to the app nor gets it back.
  final class Counter: @unchecked Sendable {
    private let lock = NSLock()
    private var total = 0
    var bytes: Int { lock.withLock { total } }
    fileprivate func add(_ size: Int) { lock.withLock { total += size } }
  }
  static let mapped = Counter()

  private let table: Table

  init(directory: URL, layout: Layout, rotation: SignedBlockHadamard) throws {
    table = try Table(directory.appending(path: layout.file), layout: layout)
    // One row, which is what the checkpoint carries in the table's place.
    super.init(
      replacing: Embedding(weight: MLXArray.zeros([1, layout.dims], dtype: .float16)),
      groupSize: TernaryBuild.format.groupSize, bits: TernaryBuild.format.bits, rotation: rotation)
  }

  override func callAsFunction(_ x: MLXArray) -> MLXArray {
    let (codes, scales, biases) = table.rows(x.flattened(stream: .cpu))
    let rows = dequantized(codes, scales: scales, biases: biases, groupSize: groupSize, bits: bits, mode: mode)
    return rotation.inverse(rows.reshaped(x.shape + [-1]), signs: signs)
  }
}
