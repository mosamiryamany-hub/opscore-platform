'use strict';
// Scoped, deterministic Expo Camera 58 adapter. Only the image-scan handler changes.
// Apple Vision supports the same requested symbologies used by our live camera.
const fs = require('node:fs');
const path = require('node:path');
const START = '    AsyncFunction("scanFromURLAsync") { (url: URL, _: [BarcodeType], promise: Promise) in';
const END = '    // swiftlint:disable:next closure_body_length';
const MARKER = '// OPSCORE_VISION_GALLERY_V1';
const HANDLER = `    ${MARKER}
    AsyncFunction("scanFromURLAsync") { (url: URL, requestedTypes: [BarcodeType], promise: Promise) in
      guard let imageLoader = appContext?.imageLoader else {
        throw ImageLoaderNotFound()
      }
      // Gallery selection supplies a local image only. Do not make image-loader
      // requests to arbitrary servers with user-controlled barcode input.
      guard url.isFileURL else {
        promise.reject("ERR_BARCODE_IMAGE_URI", "A local selected image is required")
        return
      }
      imageLoader.loadImage(for: url) { error, image in
        guard error == nil, let image, let cgImage = image.cgImage else {
          promise.reject(FailedToLoadImage())
          return
        }
        let pairs: [(BarcodeType, VNBarcodeSymbology)] = [
          (.qr, .qr), (.ean13, .ean13), (.ean8, .ean8),
          (.upc_a, .ean13), (.upc_e, .upce), (.code39, .code39),
          (.code93, .code93), (.code128, .code128), (.itf14, .itf14),
          (.pdf417, .pdf417), (.aztec, .aztec), (.datamatrix, .dataMatrix),
          (.codabar, .codabar)
        ].filter { requestedTypes.isEmpty || requestedTypes.contains($0.0) }
        guard !pairs.isEmpty else {
          promise.reject("ERR_BARCODE_TYPES", "No supported image barcode types requested")
          return
        }
        let request = VNDetectBarcodesRequest()
        request.symbologies = Array(Set(pairs.map { $0.1 }))
        let orientation: CGImagePropertyOrientation
        switch image.imageOrientation {
        case .up: orientation = .up
        case .down: orientation = .down
        case .left: orientation = .left
        case .right: orientation = .right
        case .upMirrored: orientation = .upMirrored
        case .downMirrored: orientation = .downMirrored
        case .leftMirrored: orientation = .leftMirrored
        case .rightMirrored: orientation = .rightMirrored
        @unknown default: orientation = .up
        }
        do {
          try VNImageRequestHandler(cgImage: cgImage, orientation: orientation, options: [:]).perform([request])
          let results: [[String: Any]] = (request.results ?? []).compactMap { observation in
            guard var data = observation.payloadStringValue,
                  let pair = pairs.first(where: { $0.1 == observation.symbology }) else { return nil }
            var type = pair.0.rawValue
            // UPC-A is represented by Vision as an EAN-13 with a leading zero.
            if observation.symbology == .ean13 && data.hasPrefix("0") && requestedTypes.contains(.upc_a) {
              data = String(data.dropFirst())
              type = BarcodeType.upc_a.rawValue
            }
            return ["type": type, "data": data]
          }
          promise.resolve(results)
        } catch {
          promise.reject("ERR_BARCODE_IMAGE_SCAN", "Image barcode detection failed")
        }
      }
    }

`;
function patch(source) {
  if (source.includes(MARKER)) {
    if (!source.includes(HANDLER)) throw new Error('EXPO_CAMERA_GALLERY_PATCH_DRIFT');
    return source;
  }
  const start = source.indexOf(START), end = source.indexOf(END, start);
  if (start < 0 || end <= start || source.indexOf(START, start + START.length) >= 0) throw new Error('EXPO_CAMERA_GALLERY_HANDLER_NOT_UNIQUE');
  const original = source.slice(start, end);
  if (!original.includes('CIDetectorTypeQRCode') || !original.includes('BarcodeUtils.getResultFrom(features)')) throw new Error('EXPO_CAMERA_GALLERY_UPSTREAM_CHANGED');
  let next = source.slice(0, start) + HANDLER + source.slice(end);
  if (!/^import Vision$/m.test(next)) next = next.replace('import VisionKit', 'import Vision\nimport VisionKit');
  if (!/^import ImageIO$/m.test(next)) next = next.replace('import AVFoundation', 'import AVFoundation\nimport ImageIO');
  if (!/^import Vision$/m.test(next) || !/^import ImageIO$/m.test(next)) throw new Error('EXPO_CAMERA_GALLERY_IMPORTS_MISSING');
  return next;
}
if (require.main === module) {
  const target = path.resolve(__dirname, '../node_modules/expo-camera/ios/CameraViewModule.swift');
  const source = fs.readFileSync(target, 'utf8');
  const next = patch(source);
  if (next !== source) fs.writeFileSync(target, next);
  console.log('EXPO_CAMERA_VISION_GALLERY_PATCH_VERIFIED');
}
module.exports = { patch, HANDLER, START, END, MARKER };
