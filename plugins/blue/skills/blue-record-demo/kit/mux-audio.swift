// Puts the sound track under the encoded video. Part of the /blue:record-demo kit.
// Usage: swiftc -O mux-audio.swift -o mux-audio && ./mux-audio <video.mp4> <audio.wav> <out.mp4>
// The H.264 track is copied as is; the WAV becomes 48 kHz stereo AAC at 192 kbps. The movie header goes first,
// so Slack and browsers can start playing before the whole file arrives.
import AVFoundation
import Foundation

let arguments = CommandLine.arguments
guard arguments.count == 4 else {
  FileHandle.standardError.write("Usage: mux-audio <video.mp4> <audio.wav> <out.mp4>\n".data(using: .utf8)!)
  exit(2)
}

let videoAsset = AVURLAsset(url: URL(fileURLWithPath: arguments[1]))
let audioAsset = AVURLAsset(url: URL(fileURLWithPath: arguments[2]))
let output = URL(fileURLWithPath: arguments[3])
let done = DispatchSemaphore(value: 0)
var failure: String?
// An output only holds its reader weakly, so the readers must outlive the task that sets them up.
var keepAlive: [AnyObject] = []

Task {
  do {
    guard
      let videoTrack = try await videoAsset.loadTracks(withMediaType: .video).first,
      let audioTrack = try await audioAsset.loadTracks(withMediaType: .audio).first
    else {
      failure = "missing a video or audio track"
      done.signal()
      return
    }

    let videoDuration = try await videoAsset.load(.duration)
    let videoFormat = try await videoTrack.load(.formatDescriptions).first
    let transform = try await videoTrack.load(.preferredTransform)

    // removeItem deletes a folder with everything in it, so only ever replace a file.
    var isFolder: ObjCBool = false
    if FileManager.default.fileExists(atPath: output.path, isDirectory: &isFolder), isFolder.boolValue {
      FileHandle.standardError.write("\(output.path) is a folder. Pass the path of the .mp4 to write.\n".data(using: .utf8)!)
      exit(2)
    }
    try? FileManager.default.removeItem(at: output)

    let videoReader = try AVAssetReader(asset: videoAsset)
    let videoOut = AVAssetReaderTrackOutput(track: videoTrack, outputSettings: nil)
    videoReader.add(videoOut)

    let audioReader = try AVAssetReader(asset: audioAsset)
    audioReader.timeRange = CMTimeRange(start: .zero, duration: videoDuration)
    let audioOut = AVAssetReaderTrackOutput(track: audioTrack, outputSettings: [
      AVFormatIDKey: kAudioFormatLinearPCM,
      AVLinearPCMBitDepthKey: 16,
      AVLinearPCMIsFloatKey: false,
      AVLinearPCMIsBigEndianKey: false,
      AVLinearPCMIsNonInterleaved: false,
    ])
    audioReader.add(audioOut)

    let writer = try AVAssetWriter(outputURL: output, fileType: .mp4)
    writer.shouldOptimizeForNetworkUse = true

    let videoIn = AVAssetWriterInput(mediaType: .video, outputSettings: nil, sourceFormatHint: videoFormat)
    videoIn.transform = transform
    videoIn.expectsMediaDataInRealTime = false

    var layout = AudioChannelLayout()
    layout.mChannelLayoutTag = kAudioChannelLayoutTag_Stereo
    let audioIn = AVAssetWriterInput(mediaType: .audio, outputSettings: [
      AVFormatIDKey: kAudioFormatMPEG4AAC,
      AVSampleRateKey: 48_000,
      AVNumberOfChannelsKey: 2,
      AVEncoderBitRateKey: 192_000,
      AVChannelLayoutKey: Data(bytes: &layout, count: MemoryLayout<AudioChannelLayout>.size),
    ])
    audioIn.expectsMediaDataInRealTime = false

    writer.add(videoIn)
    writer.add(audioIn)

    guard videoReader.startReading(), audioReader.startReading(), writer.startWriting() else {
      failure = "could not start: \(String(describing: writer.error ?? videoReader.error ?? audioReader.error))"
      done.signal()
      return
    }

    writer.startSession(atSourceTime: .zero)
    keepAlive = [videoReader, audioReader, writer]

    let group = DispatchGroup()

    for (input, source, reader, label) in [(videoIn, videoOut, videoReader, "video"), (audioIn, audioOut, audioReader, "audio")] {
      group.enter()
      input.requestMediaDataWhenReady(on: DispatchQueue(label: label)) {
        while input.isReadyForMoreMediaData {
          guard let sample = source.copyNextSampleBuffer() else {
            // No sample is the end of the track, unless the reader failed: then the file would be cut short.
            if reader.status == .failed {
              failure = "reading the \(label) track failed: \(String(describing: reader.error))"
              done.signal()
              return
            }

            input.markAsFinished()
            group.leave()
            return
          }

          // A writer that has failed never asks for data again, so report it here instead of waiting on the group.
          if !input.append(sample) {
            failure = "writing the \(label) track failed: \(String(describing: writer.error))"
            done.signal()
            return
          }
        }
      }
    }

    group.notify(queue: .global()) {
      writer.finishWriting {
        if writer.status != .completed { failure = "writing failed: \(String(describing: writer.error))" }
        done.signal()
      }
    }
  } catch {
    failure = "\(error)"
    done.signal()
  }
}

done.wait()

if let failure {
  FileHandle.standardError.write("mux-audio: \(failure)\n".data(using: .utf8)!)
  exit(1)
}

print("wrote \(output.lastPathComponent)")
