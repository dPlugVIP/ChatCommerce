"use client";

import { CloudUploadIcon } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { uploadProductImage } from "@/lib/api/admin";

export function ProductImageField({ onUploaded }: { onUploaded: (url: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(false);

  async function select(file?: File) {
    if (!file) return;
    setPending(true);
    try {
      const uploaded = await uploadProductImage(file);
      onUploaded(uploaded.url);
      toast.success("Product image uploaded.");
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : "Image upload failed.");
    } finally {
      setPending(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <>
      <input ref={input} className="sr-only" type="file" accept="image/png,image/jpeg,image/webp" onChange={(event) => void select(event.target.files?.[0])} />
      <button
        className="flex min-h-44 w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed bg-muted/40 text-center hover:border-primary"
        type="button"
        disabled={pending}
        onClick={() => input.current?.click()}
      >
        <CloudUploadIcon className="text-muted-foreground" />
        <span className="font-medium">{pending ? "Uploading image..." : "Click to browse product images"}</span>
        <span className="text-sm text-muted-foreground">PNG, JPG, or WebP up to 10MB</span>
      </button>
    </>
  );
}
