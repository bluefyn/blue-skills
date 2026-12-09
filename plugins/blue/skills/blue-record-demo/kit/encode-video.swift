// Encodes the frames record-lib.mjs captured into a 1920x1080, 60 fps H.264 MP4. Part of the /blue:record-demo kit.
// The screencast delivers 60 frames a second while anything moves, so 60 fps keeps every one of them.
// Usage: swiftc -O encode-video.swift -o encode-video && ./encode-video <frames-dir> <out.mp4> [<poster.jpg> <seconds>]
// With a poster, the video opens on it for <seconds> before the first recorded frame. Slack and most players take
// the first frame as the preview, which is otherwise the blank paper the title sting starts on.
// Screencast frames arrive only when the page changes, so each output frame shows the latest capture.
import AVFoundation
import Foundation
import ImageIO

struct Frame: Decodable {
  let file: String
  let t: Double
}

struct Manifest: Decodable {
  let frames: [Frame]
  let end: Double
}

let arguments = CommandLine.arguments
guard arguments.count == 3 || arguments.count == 5 else {
  FileHandle.standardError.write("Usage: encode-video <frames-dir> <out.mp4> [<poster.jpg> <seconds>]\n".data(using: .utf8)!)
  exit(2)
}

let directory = URL(fileURLWithPath: arguments[1])
let output = URL(fileURLWithPath: arguments[2])
let fps: Int32 = 60
let width = 1920
let height = 1080
var poster: URL?
var leadFrames = 0
if arguments.count == 5 {
  // A lead that isn't a number would quietly drop the poster, so stop instead.
  guard let seconds = Double(arguments[4]), seconds.isFinite, seconds >= 0 else {
    FileHandle.standardError.write("The poster's seconds must be a number, got \(arguments[4])\n".data(using: .utf8)!)
    exit(2)
  }
  poster = URL(fileURLWithPath: arguments[3])
  leadFrames = Int(seconds * Double(fps))
}

let manifest = try JSONDecoder().decode(Manifest.self, from: Data(contentsOf: directory.appendingPathComponent("frames.json")))
// removeItem deletes a folder with everything in it, so only ever replace a file.
var isFolder: ObjCBool = false
if FileManager.default.fileExists(atPath: output.path, isDirectory: &isFolder), isFolder.boolValue {
  FileHandle.standardError.write("\(output.path) is a folder. Pass the path of the .mp4 to write.\n".data(using: .utf8)!)
  exit(2)
}
try? FileManager.default.removeItem(at: output)

let writer = try AVAssetWriter(outputURL: output, fileType: .mp4)
let input = AVAssetWriterInput(mediaType: .video, outputSettings: [
  AVVideoCodecKey: AVVideoCodecType.h264,
  AVVideoWidthKey: width,
  AVVideoHeightKey: height,
  AVVideoColorPropertiesKey: [
    AVVideoColorPrimariesKey: AVVideoColorPrimaries_ITU_R_709_2,
    AVVideoTransferFunctionKey: AVVideoTransferFunction_ITU_R_709_2,
    AVVideoYCbCrMatrixKey: AVVideoYCbCrMatrix_ITU_R_709_2,
  ],
  AVVideoCompressionPropertiesKey: [
    AVVideoAverageBitRateKey: 3_500_000,
    AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
    AVVideoMaxKeyFrameIntervalKey: 120,
  ],
])
input.expectsMediaDataInRealTime = false

let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [
  kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
  kCVPixelBufferWidthKey as String: width,
  kCVPixelBufferHeightKey as String: height,
])

func fail(_ what: String) -> Never {
  FileHandle.standardError.write("\(what): \(String(describing: writer.error))\n".data(using: .utf8)!)
  exit(1)
}

writer.add(input)
guard writer.startWriting() else { fail("Encoding could not start") }
writer.startSession(atSourceTime: .zero)

let colorSpace = CGColorSpace(name: CGColorSpace.sRGB)!

func pixelBuffer(for url: URL) -> CVPixelBuffer? {
  guard
    let source = CGImageSourceCreateWithURL(url as CFURL, nil),
    let image = CGImageSourceCreateImageAtIndex(source, 0, nil),
    let pool = adaptor.pixelBufferPool
  else { return nil }

  var created: CVPixelBuffer?
  CVPixelBufferPoolCreatePixelBuffer(nil, pool, &created)
  guard let buffer = created else { return nil }

  CVPixelBufferLockBaseAddress(buffer, [])
  let context = CGContext(
    data: CVPixelBufferGetBaseAddress(buffer),
    width: width,
    height: height,
    bitsPerComponent: 8,
    bytesPerRow: CVPixelBufferGetBytesPerRow(buffer),
    space: colorSpace,
    bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue
  )
  context?.interpolationQuality = .high
  context?.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))
  CVPixelBufferUnlockBaseAddress(buffer, [])

  return buffer
}

let start = manifest.frames[0].t
let total = leadFrames + Int((manifest.end - start) * Double(fps))
var index = 0
var currentFile = ""
var current: CVPixelBuffer?

for n in 0...total {
  let t = start + Double(n - leadFrames) / Double(fps)

  while index + 1 < manifest.frames.count && manifest.frames[index + 1].t <= t { index += 1 }

  // The poster frames come first; after them each output frame shows the latest capture.
  let url = n < leadFrames ? poster! : directory.appendingPathComponent(manifest.frames[index].file)
  let file = url.path

  if file != currentFile {
    current = pixelBuffer(for: url)
    currentFile = file
  }

  guard let buffer = current else {
    FileHandle.standardError.write("Could not read \(file)\n".data(using: .utf8)!)
    exit(1)
  }

  // A writer that has failed never becomes ready again, so check it instead of waiting.
  while !input.isReadyForMoreMediaData {
    guard writer.status == .writing else { fail("Encoding stopped at frame \(n)") }
    Thread.sleep(forTimeInterval: 0.002)
  }

  guard adaptor.append(buffer, withPresentationTime: CMTime(value: CMTimeValue(n), timescale: fps)) else { fail("Encoding stopped at frame \(n)") }
}

input.markAsFinished()

let done = DispatchSemaphore(value: 0)
writer.finishWriting { done.signal() }
done.wait()

guard writer.status == .completed else {
  FileHandle.standardError.write("Encoding failed: \(String(describing: writer.error))\n".data(using: .utf8)!)
  exit(1)
}

print("\(total + 1) frames at \(fps) fps, \(String(format: "%.1f", Double(total + 1) / Double(fps))) s")
