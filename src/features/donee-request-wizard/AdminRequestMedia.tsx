"use client";

import { useEffect, useState } from "react";
import { Film, ImageIcon } from "lucide-react";
import { adminGetRequestMedia, type RequestMedia } from "@/lib/api";

/**
 * The donee's optional request photos and video, for the admin reviewer
 * (2026-12-02). Team-only media: this admin panel is one of the only two places
 * it is ever shown (the other is the donee's own form). Renders nothing when the
 * request has none.
 */
export function AdminRequestMedia({ requestId }: { requestId: number }) {
  const [media, setMedia] = useState<RequestMedia[] | null>(null);

  useEffect(() => {
    let alive = true;
    adminGetRequestMedia(requestId).then(m => { if (alive) setMedia(m); }).catch(() => { if (alive) setMedia([]); });
    return () => { alive = false; };
  }, [requestId]);

  if (!media || media.length === 0) return null;
  const status = (m: RequestMedia) =>
    m.status === "APPROVED" ? null : m.status === "REVIEW_REQUIRED" ? "Needs a look" : m.status === "REJECTED" ? "Rejected by screening" : "Still being checked";

  return (
    <div className="space-y-2 rounded-2xl border border-white/80 bg-white/95 p-4 text-[13px]">
      <p className="flex items-center gap-1 font-bold"><ImageIcon className="h-3 w-3" aria-hidden /> Donee&apos;s photos &amp; video ({media.length}) · team only</p>
      <div className="flex flex-wrap gap-2">
        {media.map((m, i) => (
          <div key={m.id} className="w-40">
            {m.mediaType === "VIDEO"
              ? (m.url
                  ? <video src={m.url} controls preload="metadata" className="h-28 w-40 rounded-lg bg-black object-cover" />
                  : <div className="flex h-28 w-40 items-center justify-center gap-1 rounded-lg bg-stone-100 text-xs text-stone-500"><Film className="h-4 w-4" aria-hidden /> Video</div>)
              : (m.url
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <a href={m.url} target="_blank" rel="noopener noreferrer"><img src={m.url} alt={`Request photo ${i + 1}`} className="h-28 w-40 rounded-lg object-cover" /></a>
                  : <div className="flex h-28 w-40 items-center justify-center rounded-lg bg-stone-100 text-xs text-stone-500">Photo</div>)}
            {status(m) && <p className="mt-1 text-[11px] font-semibold text-amber-700">{status(m)}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}
