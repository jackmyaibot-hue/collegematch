const KEY = 'collegematch.openBestFits';

/** Covers a native mount, where sessionStorage does not exist. */
let memory = false;

function storage(): { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void } | null {
  const candidate = (globalThis as { sessionStorage?: Storage }).sessionStorage;
  return candidate ?? null;
}

/** Remember that the short setup should open Best fits, even if the screen mounts twice. */
export function requestBestFits(): void {
  memory = true;
  try {
    storage()?.setItem(KEY, '1');
  } catch {
    // Private mode can block storage. The memory flag still covers this session.
  }
}

export function peekBestFits(): boolean {
  if (memory) return true;
  try {
    return storage()?.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function clearBestFits(): void {
  memory = false;
  try {
    storage()?.removeItem(KEY);
  } catch {
    // Ignore storage failures.
  }
}
