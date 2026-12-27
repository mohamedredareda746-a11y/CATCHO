import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { currentUser } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/admin";
import { uid } from "@/lib/logic";

/**
 * Merchant image upload. Authenticated merchant members only.
 * - Supabase configured: uploads to the `product-images` storage bucket
 *   (service-role, server-only) and returns the public URL.
 * - Local MVP mode: writes to data/uploads/<merchantId>/, served via the /uploads route handler.
 */
const EXT: Record<string, string> = {
  "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif", "image/avif": "avif",
};
const MAX_BYTES = 5 * 1024 * 1024;
/** Sniff the real image type from magic bytes (client-declared MIME is spoofable). */
function sniffImage(buf: Buffer): string | null {
  if (buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "png";
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (buf.length >= 6 && buf.subarray(0, 3).toString() === "GIF") return "gif";
  if (buf.length >= 12 && buf.subarray(0, 4).toString() === "RIFF" && buf.subarray(8, 12).toString() === "WEBP") return "webp";
  if (buf.length >= 12 && buf.subarray(4, 8).toString() === "ftyp" && ["avif", "avis"].includes(buf.subarray(8, 12).toString())) return "avif";
  return null;
}
const uploadHits = new Map<string, number[]>();
function uploadRateLimited(merchantId: string): boolean {
  const now = Date.now(); const arr = (uploadHits.get(merchantId) || []).filter((x) => now - x < 3600000);
  arr.push(now); uploadHits.set(merchantId, arr);
  return arr.length > 60;
}

export async function POST(req: NextRequest) {
  const user = await currentUser();
  if (!user || user.role !== "merchant" || !user.merchantId) {
    return NextResponse.json({ error: "Réservé aux membres de boutique connectés." }, { status: 403 });
  }
  const form = await req.formData().catch(() => null);
  const file = form?.get("file") as File | null;
  if (!file) return NextResponse.json({ error: "Fichier manquant." }, { status: 400 });
  const declared = EXT[file.type];
  if (!declared) return NextResponse.json({ error: "Format d'image non pris en charge (PNG, JPG, WebP, GIF, AVIF)." }, { status: 415 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "Image trop lourde (max 5 Mo)." }, { status: 413 });
  if (file.size === 0) return NextResponse.json({ error: "Fichier vide." }, { status: 400 });
  if (uploadRateLimited(user.merchantId)) return NextResponse.json({ error: "Trop d'envois récents. Réessayez plus tard." }, { status: 429 });

  const buffer = Buffer.from(await file.arrayBuffer());
  const ext = sniffImage(buffer);
  if (!ext || ext !== declared) return NextResponse.json({ error: "Le contenu du fichier ne correspond pas à une image valide." }, { status: 415 });

  const filename = uid() + "." + ext;
  const storagePath = user.merchantId + "/" + filename;

  // Supabase Storage path (server-only service role key).
  const admin = createServiceClient();
  if (admin) {
    try {
      const { error } = await admin.storage.from("product-images").upload(storagePath, buffer, { contentType: file.type, upsert: false });
      if (!error) {
        const { data } = admin.storage.from("product-images").getPublicUrl(storagePath);
        return NextResponse.json({ url: data.publicUrl });
      }
    } catch { /* fall back to local storage below */ }
  }

  const uploadsRoot = process.env.CATCH_UPLOADS_DIR || path.join(process.cwd(), "data", "uploads");
  const dir = path.join(uploadsRoot, user.merchantId); // served by /uploads route handler (public/ is build-time in prod)
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, filename), buffer);
  return NextResponse.json({ url: "/uploads/" + user.merchantId + "/" + filename });
}
