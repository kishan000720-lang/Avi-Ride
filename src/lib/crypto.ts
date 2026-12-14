/**
 * Browser WebCrypto implementation of ECDH (P-256) + AES-256-GCM
 * matching Android's RideCryptoManager.kt.
 */

function toBase64(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = '';
  for (let i = 0; i < arr.byteLength; i += 1) {
    binary += String.fromCharCode(arr[i]);
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export interface E2EEKeyPairBundle {
  keyPair: CryptoKeyPair;
  publicKeyBase64: string;
}

export interface EncryptedEnvelope {
  alg: 'ECDH-P256-AES256GCM';
  iv: string;
  ct: string;
  senderPub: string;
}

export async function generateE2EEKeyPair(): Promise<E2EEKeyPairBundle> {
  const keyPair = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits']
  );
  const spki = await crypto.subtle.exportKey('spki', keyPair.publicKey);
  return {
    keyPair,
    publicKeyBase64: toBase64(spki),
  };
}

let cachedBundle: E2EEKeyPairBundle | null = null;
const KEY_STORAGE = 'avi_ride_e2ee_jwk_v1';

export async function getOrCreateBrowserKeyPair(): Promise<E2EEKeyPairBundle> {
  if (cachedBundle) return cachedBundle;

  try {
    const raw = localStorage.getItem(KEY_STORAGE);
    if (raw) {
      const parsed = JSON.parse(raw) as {
        privateJwk: JsonWebKey;
        publicJwk: JsonWebKey;
        publicKeyBase64: string;
      };
      const privateKey = await crypto.subtle.importKey(
        'jwk',
        parsed.privateJwk,
        { name: 'ECDH', namedCurve: 'P-256' },
        true,
        ['deriveBits']
      );
      const publicKey = await crypto.subtle.importKey(
        'jwk',
        parsed.publicJwk,
        { name: 'ECDH', namedCurve: 'P-256' },
        true,
        []
      );
      cachedBundle = {
        keyPair: { privateKey, publicKey },
        publicKeyBase64: parsed.publicKeyBase64,
      };
      return cachedBundle;
    }
  } catch {
    // Regenerate if stored JWK is invalid
  }

  const fresh = await generateE2EEKeyPair();
  try {
    const privateJwk = await crypto.subtle.exportKey('jwk', fresh.keyPair.privateKey);
    const publicJwk = await crypto.subtle.exportKey('jwk', fresh.keyPair.publicKey);
    localStorage.setItem(
      KEY_STORAGE,
      JSON.stringify({ privateJwk, publicJwk, publicKeyBase64: fresh.publicKeyBase64 })
    );
  } catch {
    // Ignore storage quota errors
  }
  cachedBundle = fresh;
  return fresh;
}

async function deriveAesKey(
  ownPrivateKey: CryptoKey,
  peerPublicKeyBase64: string,
  rideId: string
): Promise<CryptoKey> {
  const peerBytes = fromBase64(peerPublicKeyBase64);
  const peerKey = await crypto.subtle.importKey(
    'spki',
    peerBytes.buffer as ArrayBuffer,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );

  const sharedBits = await crypto.subtle.deriveBits(
    { name: 'ECDH', public: peerKey },
    ownPrivateKey,
    256
  );

  const sharedArr = new Uint8Array(sharedBits);
  const rideBytes = new TextEncoder().encode(rideId);
  const combined = new Uint8Array(sharedArr.length + rideBytes.length);
  combined.set(sharedArr, 0);
  combined.set(rideBytes, sharedArr.length);

  const hashed = await crypto.subtle.digest('SHA-256', combined);
  return crypto.subtle.importKey('raw', hashed, { name: 'AES-GCM' }, false, [
    'encrypt',
    'decrypt',
  ]);
}

export async function encryptNoteForPeer(
  plaintext: string,
  ownBundle: E2EEKeyPairBundle,
  peerPublicKeyBase64: string,
  rideId: string
): Promise<EncryptedEnvelope> {
  const aesKey = await deriveAesKey(ownBundle.keyPair.privateKey, peerPublicKeyBase64, rideId);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const aad = new TextEncoder().encode(rideId);
  const encoded = new TextEncoder().encode(plaintext);

  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: aad, tagLength: 128 },
    aesKey,
    encoded
  );

  return {
    alg: 'ECDH-P256-AES256GCM',
    iv: toBase64(iv),
    ct: toBase64(ciphertext),
    senderPub: ownBundle.publicKeyBase64,
  };
}

export async function decryptNoteFromPeer(
  envelope: EncryptedEnvelope,
  ownPrivateKey: CryptoKey,
  peerPublicKeyBase64: string,
  rideId: string
): Promise<string> {
  const aesKey = await deriveAesKey(ownPrivateKey, peerPublicKeyBase64, rideId);
  const iv = fromBase64(envelope.iv);
  const ct = fromBase64(envelope.ct);
  const aad = new TextEncoder().encode(rideId);

  const decrypted = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: iv.buffer as ArrayBuffer,
      additionalData: aad,
      tagLength: 128,
    },
    aesKey,
    ct.buffer as ArrayBuffer
  );

  return new TextDecoder().decode(decrypted);
}
