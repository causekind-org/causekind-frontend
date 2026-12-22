"use client";

import { useEffect, useState } from "react";
import { adminGetRequestCourierAnswer } from "@/lib/api";

/** The donee's courier-charges answer, for the admin reviewer. Nothing for requests that were never asked. */
export function AdminCourierAnswer({ requestId }: { requestId: number }) {
  const [pays, setPays] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    adminGetRequestCourierAnswer(requestId)
      .then((a) => { if (alive) setPays(a.pays ?? null); })
      .catch(() => { if (alive) setPays(null); });
    return () => { alive = false; };
  }, [requestId]);

  if (pays === null) return null;
  return (
    <div>
      <span className="text-stone-400">Courier: </span>
      <strong className={pays ? "text-stone-700 dark:text-stone-200" : "text-amber-700"}>{pays ? "Will pay" : "Can't pay"}</strong>
    </div>
  );
}
