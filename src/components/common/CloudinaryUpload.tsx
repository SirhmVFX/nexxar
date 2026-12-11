"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { Upload, X } from "lucide-react";

interface CloudinaryUploadProps {
  preset: string;
  onUpload: (url: string) => void;
  currentUrl?: string;
  aspectRatio?: "1:1" | "16:9" | "4:3";
  label?: string;
}

export function CloudinaryUpload({
  preset,
  onUpload,
  currentUrl,
  aspectRatio = "16:9",
  label,
}: CloudinaryUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;

  async function handleFile(file: File) {
    if (!cloudName) {
      setError("Cloudinary not configured");
      return;
    }
    setUploading(true);
    setError("");
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("upload_preset", preset);

      const res = await fetch(
        `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
        { method: "POST", body: form }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message ?? "Upload failed");
      onUpload(data.secure_url);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  const aspectClass =
    aspectRatio === "1:1"
      ? "aspect-square"
      : aspectRatio === "4:3"
      ? "aspect-[4/3]"
      : "aspect-[16/9]";

  return (
    <div className="space-y-1">
      {label && <p className="text-sm font-medium">{label}</p>}
      <div
        className={`relative ${aspectClass} rounded-2xl border-2 border-dashed border-border overflow-hidden bg-surface cursor-pointer hover:border-black dark:hover:border-white transition-colors`}
        onClick={() => !uploading && inputRef.current?.click()}
      >
        {currentUrl ? (
          <>
            <Image
              src={currentUrl}
              alt="Upload preview"
              fill
              className="object-cover"
            />
            <button
              type="button"
              className="absolute top-2 right-2 w-7 h-7 bg-black/70 rounded-full flex items-center justify-center hover:bg-black"
              onClick={(e) => {
                e.stopPropagation();
                onUpload("");
              }}
              aria-label="Remove image"
            >
              <X className="w-4 h-4 text-white" />
            </button>
          </>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2">
            {uploading ? (
              <div className="w-6 h-6 border-2 border-black dark:border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <>
                <Upload className="w-6 h-6 text-text-secondary" />
                <span className="text-xs text-text-secondary">
                  Click to upload
                </span>
              </>
            )}
          </div>
        )}
      </div>
      {error && <p className="text-xs text-red-500">{error}</p>}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFile(file);
        }}
      />
    </div>
  );
}
