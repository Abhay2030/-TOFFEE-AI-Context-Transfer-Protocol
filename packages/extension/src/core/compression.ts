// ============================================================
// Toffee Core — GZIP Compression Utilities
// ============================================================

export async function gzipString(input: string): Promise<Uint8Array> {
  const stream = new Blob([input], { type: 'application/json' }).stream();
  const compressedStream = stream.pipeThrough(new CompressionStream('gzip'));
  const response = new Response(compressedStream);
  const blob = await response.blob();
  return new Uint8Array(await blob.arrayBuffer());
}

export async function gunzipString(compressed: Uint8Array): Promise<string> {
  const stream = new Blob([new Uint8Array(compressed)]).stream();
  const decompressedStream = stream.pipeThrough(new DecompressionStream('gzip'));
  const response = new Response(decompressedStream);
  const blob = await response.blob();
  return blob.text();
}

export async function decompressStoredBundleData(bundleData: string): Promise<string> {
  let payloadB64 = bundleData;

  // Encrypted payloads use `<iv_base64>:<ciphertext_base64>` format
  if (bundleData.includes(':')) {
    const { toffee_encryption_password } = await chrome.storage.local.get('toffee_encryption_password');
    if (!toffee_encryption_password) {
      throw new Error('This bundle is encrypted, but no decryption password is configured.');
    }
    const { deriveEncryptionKey, decryptData } = await import('@toffee/shared');
    const key = await deriveEncryptionKey(toffee_encryption_password);
    payloadB64 = await decryptData(bundleData, key);
  }

  return gunzipString(base64ToUint8Array(payloadB64));
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}
