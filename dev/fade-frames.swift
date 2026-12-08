// Dev only: measures a fade in an iOS Simulator screen recording, frame by frame (#27).
//
// For each frame of a `simctl` recording, it prints the frame's time since the first one
// and the mean brightness (0–255) of one region. `simctl` writes a frame only when the
// screen changes, so a fade over --motion-base shows as a ramp across about 12 frames at
// 60 fps, and something that appears at once shows as one step between two frames.
//
// 1. Record, and stop with Ctrl-C (or SIGINT), which saves the file:
//      xcrun simctl io booted recordVideo --codec=h264 --force fade.mov
// 2. Pick the region in the recording's pixels; a screenshot has the same ones:
//      xcrun simctl io booted screenshot frame.png
// 3. Measure, keeping only the frames where the region changed:
//      swift dev/fade-frames.swift fade.mov <x> <y> <width> <height> | uniq -f 2
//    With no region, it measures the whole frame.
//
// --ease-standard is a strong ease-out: a 200 ms fade's first frame can be past half its
// final brightness, and its last 70 ms change it by less than one step. Checked on a box
// fading from black to white: 146, 180, 203 … 253 over 128 ms, against 0 to 253 in one
// frame for a box shown at once.
//
// Movement reads as a ramp too: when the keyboard opens, iOS may scroll the field into
// view, sliding other pixels through a fixed region. Take the region from a frame after
// any scroll, and check in a screenshot that the field didn't move.
//
// It needs only Xcode's Swift and macOS's AVFoundation.

import AVFoundation
import Foundation

let arguments = Array(CommandLine.arguments.dropFirst())
guard arguments.count == 1 || arguments.count == 5 else {
  FileHandle.standardError.write(
    Data("Usage: swift dev/fade-frames.swift <recording> [<x> <y> <width> <height>]\n".utf8))
  exit(2)
}
let numbers = arguments.dropFirst().compactMap { Int($0) }
guard numbers.count == arguments.count - 1 else {
  FileHandle.standardError.write(Data("The region must be four whole numbers of pixels.\n".utf8))
  exit(2)
}
/** The region to measure, in the recording's pixels; nil for the whole frame. */
let region =
  numbers.isEmpty
  ? nil : CGRect(x: numbers[0], y: numbers[1], width: numbers[2], height: numbers[3])

let asset = AVURLAsset(url: URL(fileURLWithPath: arguments[0]))
guard let track = try await asset.loadTracks(withMediaType: .video).first else {
  FileHandle.standardError.write(Data("\(arguments[0]) has no video track.\n".utf8))
  exit(1)
}
let reader = try AVAssetReader(asset: asset)
let frames = reader.outputProvider(
  for: AVAssetReaderTrackOutput(
    track: track,
    outputSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]))
try reader.start()

/** The mean brightness of the region in a BGRA frame, or nil when the region is outside it. */
func brightness(of frame: CVPixelBuffer) -> Double? {
  CVPixelBufferLockBaseAddress(frame, .readOnly)
  defer { CVPixelBufferUnlockBaseAddress(frame, .readOnly) }
  let width = CVPixelBufferGetWidth(frame)
  let height = CVPixelBufferGetHeight(frame)
  let bytesPerRow = CVPixelBufferGetBytesPerRow(frame)
  guard let base = CVPixelBufferGetBaseAddress(frame)?.assumingMemoryBound(to: UInt8.self)
  else { return nil }

  // The region, kept inside the frame. Every other pixel each way is enough for a mean.
  let whole = CGRect(x: 0, y: 0, width: width, height: height)
  let measured = (region ?? whole).intersection(whole)
  guard !measured.isNull else { return nil }
  var sum = 0.0
  var count = 0
  for y in stride(from: Int(measured.minY), to: Int(measured.maxY), by: 2) {
    let row = base + y * bytesPerRow
    for x in stride(from: Int(measured.minX), to: Int(measured.maxX), by: 2) {
      let pixel = row + x * 4  // BGRA
      sum += 0.0722 * Double(pixel[0]) + 0.7152 * Double(pixel[1]) + 0.2126 * Double(pixel[2])
      count += 1
    }
  }
  return count > 0 ? sum / Double(count) : nil
}

print("    time  brightness")
var firstTime: CMTime?
while let sample = try await frames.next() {
  let time = sample.presentationTimeStamp
  let start = firstTime ?? time
  firstTime = start
  let mean = sample.withUnsafeSampleBuffer { buffer in
    CMSampleBufferGetImageBuffer(buffer).flatMap(brightness(of:))
  }
  guard let mean else {
    FileHandle.standardError.write(Data("The region is outside the frame.\n".utf8))
    exit(2)
  }
  let milliseconds = CMTimeGetSeconds(CMTimeSubtract(time, start)) * 1000
  print(String(format: "%6.0f ms  %6.1f", milliseconds, mean))
}
