export function uuid(): string {
  const native = globalThis.crypto?.randomUUID;
  if (typeof native === 'function') {
    try {
      return native.call(globalThis.crypto) as string;
    } catch {
      // continue with fallback
    }
  }
  // Fallback RFC 4122 v4 (non-cryptographique, suffisant pour les clés d'idempotence)
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}
