import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { stagingHost, stagingPhotos } from "@/features/fundraising/stagingPhotos";

// The staging password gate in proxy.ts runs before this route. Keep files out of public/.
export async function GET(request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  if (request.headers.get("host") !== stagingHost || !process.env.STAGING_PASSWORD || !stagingPhotos.has(file)) {
    return new Response(null, { status: 404 });
  }
  const bytes = await readFile(join(process.cwd(), "staging-assets/campaign-story/52", file));
  return new Response(new Uint8Array(bytes), {
    headers: { "Content-Type": "image/webp", "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" },
  });
}
