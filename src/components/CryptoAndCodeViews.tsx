import React, { useEffect, useState } from 'react';
import { Check, Copy, FileCode2, KeyRound, Lock, ShieldCheck, Unlock } from 'lucide-react';
import {
  decryptNoteFromPeer,
  encryptNoteForPeer,
  generateE2EEKeyPair,
  type E2EEKeyPairBundle,
  type EncryptedEnvelope,
} from '../lib/crypto';

export function CryptoSecurityLabView() {
  const [customerBundle, setCustomerBundle] = useState<E2EEKeyPairBundle | null>(null);
  const [driverBundle, setDriverBundle] = useState<E2EEKeyPairBundle | null>(null);
  const [rideId, setRideId] = useState('ride_np_ktm_8841');
  const [plaintext, setPlaintext] = useState('Wait near Patan Dhoka bus stop, wearing blue jacket.');
  const [ciphertext, setCiphertext] = useState('');
  const [decrypted, setDecrypted] = useState('');
  const [status, setStatus] = useState<string | null>(null);

  const handleGenerateKeys = async () => {
    const cust = await generateE2EEKeyPair();
    const drv = await generateE2EEKeyPair();
    setCustomerBundle(cust);
    setDriverBundle(drv);
    setCiphertext('');
    setDecrypted('');
    setStatus('Generated fresh browser WebCrypto ECDH P-256 keypairs for Customer & Driver.');
  };

  useEffect(() => {
    void handleGenerateKeys();
  }, []);

  const handleEncrypt = async () => {
    if (!customerBundle || !driverBundle) return;
    const envelope = await encryptNoteForPeer(
      plaintext,
      customerBundle,
      driverBundle.publicKeyBase64,
      rideId
    );
    setCiphertext(JSON.stringify(envelope, null, 2));
    setDecrypted('');
    setStatus('Encrypted using ECDH P-256 shared secret + SHA-256 key derivation + AES-256-GCM (authenticated with rideId AAD).');
  };

  const handleDecrypt = async () => {
    if (!driverBundle || !customerBundle || !ciphertext) return;
    const envelope = JSON.parse(ciphertext) as EncryptedEnvelope;
    const result = await decryptNoteFromPeer(
      envelope,
      driverBundle.keyPair.privateKey,
      customerBundle.publicKeyBase64,
      rideId
    );
    setDecrypted(result);
    setStatus('Driver key decrypted ciphertext cleanly with verified GCM auth tag.');
  };

  const customerPub = customerBundle?.publicKeyBase64 ?? '';
  const driverPub = driverBundle?.publicKeyBase64 ?? '';

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="border-b border-stone-200 pb-5">
        <p className="text-xs font-mono text-[#0F766E]">WEBCRYPTO + ANDROID KEYSTORE SECURITY</p>
        <h1 className="text-3xl font-semibold text-stone-900 mt-1">
          End-to-End Encryption &amp; Platform Security Controls
        </h1>
        <p className="text-sm text-stone-600 mt-2 max-w-3xl">
          Avi Ride protects private pickup instructions and driver notes with ECDH P-256 + HKDF-SHA256 + AES-256-GCM (<code className="font-mono text-xs">RideCryptoManager.kt</code> on Android and <code className="font-mono text-xs">src/lib/crypto.ts</code> on Web), alongside hardened Firestore rules, SOS (100), and trip-sharing.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-stone-900 flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-[#C81E32]" />
              Live ECDH P-256 + AES-256-GCM Demo
            </h2>
            <button
              type="button"
              onClick={() => void handleGenerateKeys()}
              className="rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-50"
            >
              Rotate Keypairs
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-stone-50 border border-stone-200 p-3">
              <p className="font-semibold text-stone-700 mb-1">Customer Public Key (X.509 SPKI)</p>
              <p className="font-mono text-[11px] text-stone-600 break-all">
                {customerPub ? `${customerPub.slice(0, 64)}...` : 'Generating...'}
              </p>
            </div>
            <div className="rounded-xl bg-stone-50 border border-stone-200 p-3">
              <p className="font-semibold text-stone-700 mb-1">Driver Public Key (X.509 SPKI)</p>
              <p className="font-mono text-[11px] text-stone-600 break-all">
                {driverPub ? `${driverPub.slice(0, 64)}...` : 'Generating...'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-stone-600 mb-1">Ride ID (GCM AAD)</label>
              <input
                type="text"
                value={rideId}
                onChange={(e) => setRideId(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-stone-600 mb-1">Sensitive Pickup Note</label>
              <input
                type="text"
                value={plaintext}
                onChange={(e) => setPlaintext(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleEncrypt()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#C81E32] px-4 py-2 text-xs font-semibold text-white"
            >
              <Lock className="w-3.5 h-3.5" />
              Encrypt with Driver Public Key
            </button>
            <button
              type="button"
              disabled={!ciphertext}
              onClick={() => void handleDecrypt()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white disabled:opacity-40"
            >
              <Unlock className="w-3.5 h-3.5" />
              Decrypt as Driver
            </button>
          </div>

          {ciphertext && (
            <div className="rounded-xl bg-stone-900 text-stone-100 p-4 space-y-1">
              <p className="text-[11px] font-mono text-stone-400">
                Firestore encryptedNotePayload (ciphertext only — unreadable by server)
              </p>
              <pre className="text-[11px] font-mono whitespace-pre-wrap break-all">{ciphertext}</pre>
            </div>
          )}

          {decrypted && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4">
              <p className="text-xs font-semibold text-emerald-900">Decrypted Plaintext on Peer Device</p>
              <p className="text-sm text-emerald-950 mt-1">{decrypted}</p>
            </div>
          )}

          {status && <p className="text-xs text-stone-600">{status}</p>}
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
          <h2 className="text-lg font-semibold text-stone-900 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#0F766E]" />
            Hardened Security Architecture
          </h2>
          <ul className="space-y-3 text-xs text-stone-700 leading-relaxed">
            <li className="border-b border-stone-100 pb-2.5">
              <strong className="text-stone-900 block">Firestore Zero-Trust Rules (`firestore.rules`)</strong>
              Default-deny catch-all, strict field allowlists, immutable <code className="font-mono">role</code>, <code className="font-mono">email</code>, <code className="font-mono">driverId</code>, and <code className="font-mono">agreedFareNPR</code> locks so customers cannot forge driver acceptance or alter final fares.
            </li>
            <li className="border-b border-stone-100 pb-2.5">
              <strong className="text-stone-900 block">Driver PII Isolation</strong>
              Customers can read <code className="font-mono">drivers/&#123;uid&#125;</code> live GPS and vehicle details strictly when <code className="font-mono">activeCustomerId == request.auth.uid</code>.
            </li>
            <li className="border-b border-stone-100 pb-2.5">
              <strong className="text-stone-900 block">Emergency SOS (100) &amp; Share Live Trip</strong>
              One-tap Nepal Police (100) dialer launch and live trip details sharing (driver name, plate number, pickup &amp; destination).
            </li>
            <li>
              <strong className="text-stone-900 block">Server-Side Secrets &amp; HTTP Headers</strong>
              Gemini API keys never leave <code className="font-mono">server.ts</code>, Android disables auto-backup (<code className="font-mono">allowBackup=&quot;false&quot;</code>), and Express sets <code className="font-mono">X-Content-Type-Options: nosniff</code> &amp; strict referrer headers.
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}

export function AndroidProjectExplorerView() {
  const [files, setFiles] = useState<string[]>([]);
  const [selectedPath, setSelectedPath] = useState<string>('');
  const [content, setContent] = useState<string>('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch('/api/android-tree')
      .then((r) => r.json())
      .then((data: { files?: string[] }) => {
        const list = data.files ?? [];
        setFiles(list);
        const preferred =
          list.find((f) => f.endsWith('HomeScreen.kt')) ||
          list.find((f) => f.endsWith('RideNepalMessagingService.kt')) ||
          list[0];
        if (preferred) setSelectedPath(preferred);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!selectedPath) return;
    fetch(`/api/android-file?path=${encodeURIComponent(selectedPath)}`)
      .then((r) => r.json())
      .then((data: { content?: string }) => setContent(data.content ?? ''))
      .catch(() => setContent('Unable to load file.'));
  }, [selectedPath]);

  const handleCopy = async () => {
    if (!content) return;
    await navigator.clipboard.writeText(content);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="border-b border-stone-200 pb-5 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-mono text-[#1D4ED8]">KOTLIN · JETPACK COMPOSE · FCM · GOOGLE MAPS SDK</p>
          <h1 className="text-3xl font-semibold text-stone-900 mt-1">
            Native Android Project &amp; Deployment Guide
          </h1>
        </div>
        <div className="text-xs text-stone-600 bg-stone-100 rounded-xl px-4 py-2.5 max-w-xl">
          Open <code className="font-mono">/android</code> in Android Studio Ladybug+, place <code className="font-mono">google-services.json</code> in <code className="font-mono">android/app/</code>, add <code className="font-mono">MAPS_API_KEY=...</code> in <code className="font-mono">android/local.properties</code>, and run <code className="font-mono">./gradlew assembleDebug</code>.
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-4 rounded-2xl border border-stone-200 bg-white overflow-hidden">
          <div className="px-4 py-3 border-b border-stone-100 text-xs font-semibold text-stone-700">
            Generated Project Files ({files.length})
          </div>
          <ul className="max-h-[540px] overflow-y-auto divide-y divide-stone-100">
            {files.map((file) => (
              <li key={file}>
                <button
                  type="button"
                  onClick={() => setSelectedPath(file)}
                  className={`w-full text-left px-4 py-2.5 text-xs font-mono flex items-center gap-2 transition-colors ${
                    selectedPath === file
                      ? 'bg-stone-900 text-white'
                      : 'text-stone-700 hover:bg-stone-50'
                  }`}
                >
                  <FileCode2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{file}</span>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <div className="lg:col-span-8 rounded-2xl border border-stone-200 bg-stone-950 text-stone-100 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-stone-800 bg-stone-900">
            <span className="text-xs font-mono text-stone-300 truncate">{selectedPath || 'Select a file'}</span>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-stone-800 px-3 py-1.5 text-xs font-medium text-stone-200 hover:bg-stone-700"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <pre className="p-4 text-xs font-mono leading-relaxed overflow-auto max-h-[540px]">
            {content}
          </pre>
        </div>
      </div>
    </div>
  );
}
