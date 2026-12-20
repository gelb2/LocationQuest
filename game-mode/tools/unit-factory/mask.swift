// 사진에서 앞에 선 물체를 배경과 나눈다(macOS Vision, 기기 안에서만 돈다). 쓰는 법: mask <결과 폴더> <사진>…  사진마다 JSON 한 줄.
import Vision
import CoreImage
import Foundation
import ImageIO
import UniformTypeIdentifiers

let out = URL(fileURLWithPath: CommandLine.arguments[1])
let context = CIContext()
for path in CommandLine.arguments.dropFirst(2) {
  autoreleasepool {
    let url = URL(fileURLWithPath: path), stem = url.deletingPathExtension().lastPathComponent
    var line: [String: Any] = ["file": url.lastPathComponent]
    do {
      let handler = VNImageRequestHandler(url: url)
      let cut = VNGenerateForegroundInstanceMaskRequest(), kind = VNClassifyImageRequest(), people = VNDetectHumanRectanglesRequest()
      people.upperBodyOnly = false
      try handler.perform([cut, kind, people])
      line["labels"] = Dictionary(uniqueKeysWithValues: (kind.results ?? []).filter { $0.confidence > 0.05 }.prefix(14).map { ($0.identifier, Double(Int($0.confidence * 1000)) / 1000) })
      line["people"] = (people.results ?? []).map { [$0.boundingBox.minX, 1 - $0.boundingBox.maxY, $0.boundingBox.width, $0.boundingBox.height].map { Double(Int($0 * 1000)) / 1000 } }
      var masks: [[String: Any]] = []
      if let found = cut.results?.first {
        for i in found.allInstances.prefix(6) {
          let image = CIImage(cvPixelBuffer: try found.generateScaledMaskForImage(forInstances: IndexSet(integer: i), from: handler))
          let file = out.appendingPathComponent("\(stem).\(i).png")
          guard let cg = context.createCGImage(image, from: image.extent, format: .L8, colorSpace: CGColorSpace(name: CGColorSpace.linearGray)!),
                let to = CGImageDestinationCreateWithURL(file as CFURL, UTType.png.identifier as CFString, 1, nil) else { continue }
          CGImageDestinationAddImage(to, cg, nil); CGImageDestinationFinalize(to)
          masks.append(["file": file.lastPathComponent])
        }
      }
      line["masks"] = masks
    } catch { line["error"] = "\(error)" }
    print(String(data: try! JSONSerialization.data(withJSONObject: line, options: [.sortedKeys]), encoding: .utf8)!)
    fflush(stdout)
  }
}
