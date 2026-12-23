/** The id a 5xx body carries (ApiExceptionHandler); the matching server log line has the cause. */
export function errorIdOf(error: unknown): string | null {
  const id = (error as { data?: { errorId?: unknown } } | null | undefined)?.data?.errorId;
  return typeof id === "string" && id ? id : null;
}

export function copyErrorId(id: string): Promise<void> {
  return navigator.clipboard?.writeText(id) ?? Promise.resolve();
}

/**
 * A failed action has no error screen of its own: a toast that says what went wrong, with the id
 * underneath and a Copy button for support (once per id).
 */
export function toastErrorId(id: string, message?: string | null): void {
  void import("@/lib/toast").then(({ toast }) =>
    toast.error(message?.trim() || "Something went wrong. Please try again.", {
      id, description: `Error ID: ${id}`, action: { label: "Copy ID", onClick: () => void copyErrorId(id) },
    }),
  );
}
