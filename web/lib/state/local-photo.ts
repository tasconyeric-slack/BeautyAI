// Transient SPA handoff. Never persist selfie bytes to Web Storage.
let pending: { id: string; src: string } | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

export function stagePhoto(id: string, src: string) {
  clearTimeout(timer);
  pending = { id, src };
  timer = setTimeout(() => { pending = null; }, 60_000);
}

export function forgetPhoto(id: string) {
  if (pending?.id === id) {
    clearTimeout(timer);
    pending = null;
  }
  // Clear the previous version's photo even when a deletion is observed in another tab.
  try { sessionStorage.removeItem("ap_local_photo:" + id); } catch { /* storage blocked */ }
}

export function takePhoto(id: string) {
  const src = pending?.id === id ? pending.src : null;
  forgetPhoto(id);
  return src;
}
