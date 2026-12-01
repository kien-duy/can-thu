// Tách nền ảnh cá bằng Vision của macOS (tách chủ thể như "Lift subject" trong Ảnh/Preview), không cần thư viện ngoài.
// Cần macOS 14 trở lên. Dùng:
//   swift scripts/fish-cutout.swift <thư mục ảnh vào> <thư mục PNG ra> [tên file ...]
// Không ghi tên file thì làm hết ảnh trong thư mục vào.
//
// Các bước cho mỗi ảnh:
//   1. mặt nạ chủ thể (VNGenerateForegroundInstanceMaskRequest); nhiều chủ thể thì lấy chủ thể lớn nhất;
//   2. (thử nghiệm, HANDS=1) xoá tay người: Vision coi bàn tay cầm cá là cùng một chủ thể với con cá. Tìm khớp tay
//      (VNDetectHumanHandPoseRequest), rồi trong vùng quanh tay xoá điểm ảnh màu da; sát các đốt ngón thì xoá hết.
//      Chưa dùng được cho ảnh cá nằm trên lòng bàn tay: ảnh đó nên chọn ảnh khác hoặc sửa tay;
//   3. chỉ giữ mảng liền lớn nhất (thân cá), bỏ mẩu vụn còn sót (cổ tay, móng tay, mép khay);
//   4. cắt sát, chừa lề 4 %, ghi PNG nền trong suốt.
import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers
import Vision

let args = CommandLine.arguments
guard args.count >= 3 else {
  FileHandle.standardError.write("dùng: swift fish-cutout.swift <vào> <ra> [tên file ...]\n".data(using: .utf8)!)
  exit(2)
}
let inDir = URL(fileURLWithPath: args[1])
let outDir = URL(fileURLWithPath: args[2])
let only = Set(args.dropFirst(3))
try? FileManager.default.createDirectory(at: outDir, withIntermediateDirectories: true)

// ---------------------------------------------------------------- điểm ảnh

struct RGBA {
  let w: Int, h: Int
  var px: [UInt8]  // RGBA8, hàng trên cùng trước
}

func load(_ url: URL) -> CGImage? {
  guard let src = CGImageSourceCreateWithURL(url as CFURL, nil) else { return nil }
  // áp hướng EXIF để toạ độ khớp tay và mặt nạ trùng nhau
  let opts: [CFString: Any] = [kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceCreateThumbnailWithTransform: true, kCGImageSourceThumbnailMaxPixelSize: 4096]
  return CGImageSourceCreateThumbnailAtIndex(src, 0, opts as CFDictionary)
}

func pixels(_ img: CGImage) -> RGBA {
  let w = img.width, h = img.height
  var px = [UInt8](repeating: 0, count: w * h * 4)
  let cs = CGColorSpace(name: CGColorSpace.sRGB)!
  let ctx = CGContext(data: &px, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: cs, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  ctx.draw(img, in: CGRect(x: 0, y: 0, width: w, height: h))
  return RGBA(w: w, h: h, px: px)
}

/** mặt nạ (CVPixelBuffer một kênh float hoặc byte) → mảng 0..1, hàng trên cùng trước */
func maskValues(_ buf: CVPixelBuffer) -> [Float] {
  CVPixelBufferLockBaseAddress(buf, .readOnly)
  defer { CVPixelBufferUnlockBaseAddress(buf, .readOnly) }
  let w = CVPixelBufferGetWidth(buf), h = CVPixelBufferGetHeight(buf), row = CVPixelBufferGetBytesPerRow(buf)
  let base = CVPixelBufferGetBaseAddress(buf)!
  var out = [Float](repeating: 0, count: w * h)
  let fmt = CVPixelBufferGetPixelFormatType(buf)
  for y in 0..<h {
    let line = base.advanced(by: y * row)
    for x in 0..<w {
      if fmt == kCVPixelFormatType_OneComponent32Float {
        out[y * w + x] = line.assumingMemoryBound(to: Float.self)[x]
      } else {
        out[y * w + x] = Float(line.assumingMemoryBound(to: UInt8.self)[x]) / 255
      }
    }
  }
  return out
}

/** màu da người (mọi tông) theo YCbCr; cá bạc, xám, vàng đồng phần lớn nằm ngoài khoảng này */
func isSkin(_ r: UInt8, _ g: UInt8, _ b: UInt8) -> Bool {
  let R = Double(r), G = Double(g), B = Double(b)
  let y = 0.299 * R + 0.587 * G + 0.114 * B
  let cb = 128 - 0.168736 * R - 0.331264 * G + 0.5 * B
  let cr = 128 + 0.5 * R - 0.418688 * G - 0.081312 * B
  return y > 45 && cr > 135 && cr < 180 && cb > 80 && cb < 130 && R > G && R > B
}

/** các đốt tay (toạ độ điểm ảnh, gốc trên trái) của mọi bàn tay tìm thấy */
func handJoints(_ img: CGImage) -> [[CGPoint]] {
  let req = VNDetectHumanHandPoseRequest()
  req.maximumHandCount = 4
  let handler = VNImageRequestHandler(cgImage: img)
  try? handler.perform([req])
  var hands: [[CGPoint]] = []
  for obs in req.results ?? [] {
    guard let pts = try? obs.recognizedPoints(.all) else { continue }
    let good = pts.values.filter { $0.confidence > 0.3 }.map { CGPoint(x: $0.location.x * CGFloat(img.width), y: (1 - $0.location.y) * CGFloat(img.height)) }
    if good.count >= 5 { hands.append(good) }
  }
  return hands
}

/** giữ mảng liền lớn nhất (4 hướng) của alpha > 0 */
func keepLargest(_ a: inout [Float], _ w: Int, _ h: Int) {
  var label = [Int32](repeating: 0, count: w * h)
  var sizes: [Int] = [0]
  var stack: [Int] = []
  for i in 0..<(w * h) where a[i] > 0.05 && label[i] == 0 {
    let id = Int32(sizes.count)
    var n = 0
    stack.append(i); label[i] = id
    while let j = stack.popLast() {
      n += 1
      let x = j % w, y = j / w
      for (dx, dy) in [(1, 0), (-1, 0), (0, 1), (0, -1)] {
        let nx = x + dx, ny = y + dy
        guard nx >= 0, ny >= 0, nx < w, ny < h else { continue }
        let k = ny * w + nx
        if a[k] > 0.05 && label[k] == 0 { label[k] = id; stack.append(k) }
      }
    }
    sizes.append(n)
  }
  guard sizes.count > 2, let best = sizes.indices.dropFirst().max(by: { sizes[$0] < sizes[$1] }) else { return }
  for i in 0..<(w * h) where label[i] != Int32(best) { a[i] = 0 }
}

func writePNG(_ p: RGBA, to url: URL) throws {
  var px = p.px
  let cs = CGColorSpace(name: CGColorSpace.sRGB)!
  let ctx = CGContext(data: &px, width: p.w, height: p.h, bitsPerComponent: 8, bytesPerRow: p.w * 4, space: cs, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  guard let img = ctx.makeImage(), let dest = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil) else { throw NSError(domain: "cutout", code: 1) }
  CGImageDestinationAddImage(dest, img, nil)
  guard CGImageDestinationFinalize(dest) else { throw NSError(domain: "cutout", code: 2) }
}

// ---------------------------------------------------------------- từng ảnh

func cutout(_ file: URL) throws -> String {
  guard let img = load(file) else { throw NSError(domain: "cutout", code: 3) }
  let src = pixels(img)
  let w = src.w, h = src.h
  let handler = VNImageRequestHandler(cgImage: img)
  let req = VNGenerateForegroundInstanceMaskRequest()
  try handler.perform([req])
  guard let obs = req.results?.first, !obs.allInstances.isEmpty else { return "không tách được" }
  // chủ thể lớn nhất
  var best = obs.allInstances.first!, bestArea: Float = -1
  var alpha: [Float] = []
  for inst in obs.allInstances {
    let m = maskValues(try obs.generateScaledMaskForImage(forInstances: [inst], from: handler))
    let area = m.reduce(0, +)
    if area > bestArea { bestArea = area; best = inst; alpha = m }
  }
  _ = best
  // xoá tay
  // bật bằng HANDS=1: thử trên ba ảnh có tay (ngạnh, lăng) kết quả chưa dùng được (lẫn tay áo, ăn vào thân cá màu be)
  let hands = ProcessInfo.processInfo.environment["HANDS"] == "1" ? handJoints(img) : []
  var removed = 0
  for joints in hands {
    let xs = joints.map(\.x), ys = joints.map(\.y)
    let span = max(xs.max()! - xs.min()!, ys.max()! - ys.min()!, CGFloat(min(w, h)) * 0.05)
    let reach = span * 0.55  // vùng quanh tay: xoá điểm màu da
    let core = span * 0.12  // sát đốt ngón: xoá hết
    let x0 = max(0, Int(xs.min()! - reach)), x1 = min(w - 1, Int(xs.max()! + reach))
    let y0 = max(0, Int(ys.min()! - reach)), y1 = min(h - 1, Int(ys.max()! + reach))
    guard x0 <= x1, y0 <= y1 else { continue }
    for y in y0...y1 {
      for x in x0...x1 {
        let i = y * w + x
        guard alpha[i] > 0 else { continue }
        var d = CGFloat.greatestFiniteMagnitude
        for p in joints { d = min(d, hypot(p.x - CGFloat(x), p.y - CGFloat(y))) }
        guard d < reach else { continue }
        let o = i * 4
        if d < core || isSkin(src.px[o], src.px[o + 1], src.px[o + 2]) { alpha[i] = 0; removed += 1 }
      }
    }
  }
  keepLargest(&alpha, w, h)
  // cắt sát + lề 4 %
  var minX = w, minY = h, maxX = -1, maxY = -1
  for y in 0..<h { for x in 0..<w where alpha[y * w + x] > 0.05 { minX = min(minX, x); maxX = max(maxX, x); minY = min(minY, y); maxY = max(maxY, y) } }
  guard maxX >= minX else { return "không tách được" }
  let pad = Int(Double(max(maxX - minX, maxY - minY)) * 0.04)
  let ow = maxX - minX + 1 + 2 * pad, oh = maxY - minY + 1 + 2 * pad
  var out = RGBA(w: ow, h: oh, px: [UInt8](repeating: 0, count: ow * oh * 4))
  for y in minY...maxY {
    for x in minX...maxX {
      let a = alpha[y * w + x]
      guard a > 0 else { continue }
      let s = (y * w + x) * 4, d = ((y - minY + pad) * ow + (x - minX + pad)) * 4
      // ảnh nguồn đã nhân sẵn alpha (premultiplied) = 255; nhân thêm alpha mặt nạ
      for c in 0..<3 { out.px[d + c] = UInt8(Float(src.px[s + c]) * a) }
      out.px[d + 3] = UInt8(255 * a)
    }
  }
  try writePNG(out, to: outDir.appendingPathComponent(file.deletingPathExtension().lastPathComponent + ".png"))
  return hands.isEmpty ? "ok" : "ok, xoá \(hands.count) bàn tay (\(removed) điểm ảnh)"
}

var ok = 0
var failed: [String] = []
let files = (try FileManager.default.contentsOfDirectory(at: inDir, includingPropertiesForKeys: nil))
  .filter { ["jpg", "jpeg", "png"].contains($0.pathExtension.lowercased()) }
  .filter { only.isEmpty || only.contains($0.lastPathComponent) }
  .sorted { $0.lastPathComponent < $1.lastPathComponent }
for file in files {
  autoreleasepool {
    do {
      let r = try cutout(file)
      if r.hasPrefix("ok") { ok += 1 } else { failed.append(file.lastPathComponent) }
      print("\(file.lastPathComponent): \(r)")
    } catch {
      failed.append(file.lastPathComponent)
      print("\(file.lastPathComponent): lỗi \(error)")
    }
  }
}
print("xong: \(ok) ảnh, không tách được \(failed.count)\(failed.isEmpty ? "" : ": " + failed.joined(separator: ", "))")
