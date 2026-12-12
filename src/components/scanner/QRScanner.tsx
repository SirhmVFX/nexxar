"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { Camera, CameraOff } from "lucide-react";

export interface QRScannerProps {
  onDecode: (rawValue: string) => void;
  active?: boolean;
}

type PermissionState = "prompt" | "granted" | "denied" | "requesting";

declare global {
  interface Window {
    BarcodeDetector?: new (options: { formats: string[] }) => {
      detect: (image: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
    };
  }
}

const THROTTLE_MS = 1000;
const SUPPORTED_FORMATS = ["qr_code", "code_128", "ean_13"];

export default function QRScanner({ onDecode, active = true }: QRScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const lastDecodeRef = useRef<number>(0);
  const detectorRef = useRef<InstanceType<NonNullable<Window["BarcodeDetector"]>> | null>(null);

  const [permission, setPermission] = useState<PermissionState>("prompt");
  const [cameraReady, setCameraReady] = useState(false);

  const stopCamera = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
  }, []);

  const startCamera = useCallback(async () => {
    setPermission("requesting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setCameraReady(true);
        setPermission("granted");
      }
    } catch (err) {
      const isPermissionError =
        err instanceof DOMException &&
        (err.name === "NotAllowedError" || err.name === "PermissionDeniedError");
      setPermission(isPermissionError ? "denied" : "prompt");
    }
  }, []);

  // Set up BarcodeDetector
  useEffect(() => {
    if (typeof window !== "undefined" && window.BarcodeDetector) {
      try {
        detectorRef.current = new window.BarcodeDetector({ formats: SUPPORTED_FORMATS });
      } catch {
        detectorRef.current = null;
      }
    }
  }, []);

  // Start/stop camera on active prop change
  useEffect(() => {
    if (active) {
      void startCamera();
    } else {
      stopCamera();
    }
    return () => stopCamera();
  }, [active, startCamera, stopCamera]);

  // Scan loop
  useEffect(() => {
    if (!cameraReady || !active) return;

    const scan = async () => {
      const video = videoRef.current;
      if (!video || video.readyState < 2) {
        rafRef.current = requestAnimationFrame(() => void scan());
        return;
      }

      const now = Date.now();
      if (now - lastDecodeRef.current < THROTTLE_MS) {
        rafRef.current = requestAnimationFrame(() => void scan());
        return;
      }

      if (detectorRef.current) {
        try {
          const results = await detectorRef.current.detect(video);
          if (results.length > 0 && results[0].rawValue) {
            lastDecodeRef.current = now;
            onDecode(results[0].rawValue);
          }
        } catch {
          // Detection failed — continue
        }
      } else {
        // Fallback: draw frame to canvas and use imageData
        try {
          const canvas = document.createElement("canvas");
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          const ctx = canvas.getContext("2d");
          if (ctx && video.videoWidth > 0) {
            ctx.drawImage(video, 0, 0);
            // jsQR fallback — dynamically imported to avoid build issues
            const { default: jsQR } = await import("jsqr").catch(() => ({ default: null }));
            if (jsQR) {
              const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const result = jsQR(imageData.data, canvas.width, canvas.height);
              if (result?.data) {
                lastDecodeRef.current = now;
                onDecode(result.data);
              }
            }
          }
        } catch {
          // ignore canvas errors
        }
      }

      rafRef.current = requestAnimationFrame(() => void scan());
    };

    rafRef.current = requestAnimationFrame(() => void scan());

    return () => cancelAnimationFrame(rafRef.current);
  }, [cameraReady, active, onDecode]);

  if (permission === "denied") {
    return (
      <div className="flex flex-col items-center justify-center h-full bg-black text-white p-8 text-center gap-4">
        <CameraOff className="w-16 h-16 text-red-400" />
        <h2 className="text-xl font-bold">Camera Access Denied</h2>
        <p className="text-gray-400 text-sm max-w-xs">
          Camera permission is required to scan tickets. Please allow camera access
          in your browser settings and reload the page.
        </p>
        <ol className="text-left text-sm text-gray-400 space-y-1">
          <li>1. Tap the lock icon in your browser address bar</li>
          <li>2. Set Camera to &quot;Allow&quot;</li>
          <li>3. Reload this page</li>
        </ol>
        <button
          onClick={() => void startCamera()}
          className="mt-4 bg-white text-black px-6 py-3 rounded-xl font-semibold"
        >
          Try Again
        </button>
      </div>
    );
  }

  if (permission === "requesting" && !cameraReady) {
    return (
      <div className="flex flex-col items-center justify-center h-full bg-black text-white gap-4">
        <Camera className="w-12 h-12 text-gray-400 animate-pulse" />
        <p className="text-gray-400">Requesting camera access…</p>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full bg-black overflow-hidden">
      {/* Video feed */}
      <video
        ref={videoRef}
        className="absolute inset-0 w-full h-full object-cover"
        playsInline
        muted
        autoPlay
      />

      {/* Corner bracket overlay */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <div className="relative w-56 h-56">
          {/* Top-left */}
          <span className="absolute top-0 left-0 w-10 h-10 border-l-4 border-t-4 border-white rounded-tl-lg" />
          {/* Top-right */}
          <span className="absolute top-0 right-0 w-10 h-10 border-r-4 border-t-4 border-white rounded-tr-lg" />
          {/* Bottom-left */}
          <span className="absolute bottom-0 left-0 w-10 h-10 border-l-4 border-b-4 border-white rounded-bl-lg" />
          {/* Bottom-right */}
          <span className="absolute bottom-0 right-0 w-10 h-10 border-r-4 border-b-4 border-white rounded-br-lg" />
          {/* Scan line */}
          <div className="absolute inset-x-0 top-1/2 h-0.5 bg-white/50 animate-pulse" />
        </div>
      </div>

      {/* Instructions */}
      {!cameraReady && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/80">
          <Camera className="w-10 h-10 text-gray-500 animate-pulse" />
        </div>
      )}
    </div>
  );
}
