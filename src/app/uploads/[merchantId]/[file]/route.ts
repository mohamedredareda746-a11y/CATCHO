import { NextResponse } from "next/server";
import fs from "fs";
import path from "path";

/**
 * Serves locally-uploaded merchant images from data/uploads/<merchantId>/<file>.
 * (Production Next.js serves public/ from a build-time manifest, so files
 * uploaded at runtime must go through a route handler instead.)
 */
const TYPES: Record<string, string> = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", avif: "image/avif",
};

export function GET(_req: Request, { params }: { params: { merchantId: string; file: string } }) {
  const { merchantId, file } = params;
  if (!/^[A-Za-z0-9_-]+$/.test(merchantId) || !/^[A-Za-z0-9_-]+\.(png|jpg|jpeg|webp|gif|avif)$/i.test(file)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const ext = file.split(".").pop()!.toLowerCase();
  const uploadsRoot = process.env.CATCH_UPLOADS_DIR || path.join(process.cwd(), "data", "uploads");
  const full = path.join(uploadsRoot, merchantId, file);
  if (!fs.existsSync(full)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const body = fs.readFileSync(full);
  return new NextResponse(body, {
    headers: {
      "Content-Type": TYPES[ext] || "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
