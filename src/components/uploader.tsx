"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

const SAFE_BYTES = 3.5 * 1024 * 1024;
const PHOTO_SIDE = 2600;

/** Phone photos are often over the limit: they are reduced before sending. */
async function shrink(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.size <= SAFE_BYTES) return file;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, PHOTO_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.85));
    return blob ? new File([blob], file.name, { type: "image/jpeg" }) : file;
  } catch {
    return file;
  }
}

type Props = { category: string; kind?: string; label: string; describedBy: string };

export function Uploader({ category, kind, label, describedBy }: Props) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [report, setReport] = useState<{ read: number; toReview: number; errors: string[] } | null>(null);

  async function upload(files: File[]) {
    if (!files.length) return;
    const result = { read: 0, toReview: 0, errors: [] as string[] };
    setReport(null);
    // One at a time: keeps the order, and one bad file does not stop the rest.
    for (const [i, original] of files.entries()) {
      setProgress(files.length === 1 ? "Leyendo la factura…" : `Leyendo ${i + 1} de ${files.length}…`);
      try {
        const body = new FormData();
        body.set("category", category);
        if (kind) body.set("kind", kind);
        body.set("file", await shrink(original));
        const response = await fetch("/api/documentos", { method: "POST", body });
        const data = await response.json();
        if (!response.ok) result.errors.push(`${original.name}: ${data.error}`);
        else if (data.read) result.read++;
        else result.toReview++;
      } catch {
        result.errors.push(`${original.name}: se cortó la conexión. Probá de nuevo.`);
      }
    }
    setProgress(null);
    setReport(result);
    if (input.current) input.current.value = "";
    router.refresh();
  }

  return (
    <>
      <label className="btn btn-light uploader" aria-disabled={progress !== null}>
        <input
          ref={input}
          type="file"
          multiple
          accept="application/pdf,image/jpeg,image/png,image/webp"
          disabled={progress !== null}
          onChange={(e) => upload([...(e.target.files ?? [])])}
          aria-label={`${label}, ${describedBy}`}
        />
        {progress ?? label}
      </label>
      <div role="status" className="report">
        {report && report.read > 0 && <p className="ok">{report.read === 1 ? "Leímos 1 factura." : `Leímos ${report.read} facturas.`}</p>}
        {report && report.toReview > 0 && (
          <p className="warn">
            {report.toReview === 1 ? "En 1 archivo no encontramos" : `En ${report.toReview} archivos no encontramos`} el código QR. Completá los datos a mano, o probá con el PDF original o una foto con más luz.
          </p>
        )}
        {report?.errors.map((error) => <p className="warn" key={error}>{error}</p>)}
      </div>
    </>
  );
}
