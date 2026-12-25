import { useEffect, useRef, useState } from 'react';
import {
  clearRoomKeyPair,
  computeSafetyFingerprint,
  deriveRoomAesKey,
  getOrCreateRoomKeyPair,
} from '../lib/crypto';
import { publishMemberPublicKey } from '../lib/workspaceService';
import type { RoomMemberDoc, RoomStatus, UserProfile } from '../types';

export type E2EEStatus = 'idle' | 'initializing' | 'waiting_peer' | 'ready' | 'error';

interface UseRoomEncryptionOptions {
  roomId: string | null;
  roomStatus: RoomStatus | null;
  me: UserProfile;
  members: RoomMemberDoc[];
}

interface UseRoomEncryptionResult {
  aesKey: CryptoKey | null;
  status: E2EEStatus;
  fingerprint: string | null;
}

/**
 * Manages per-room ephemeral ECDH P-256 key generation, public key publication,
 * shared AES-256-GCM key derivation, and session key erasure on room close.
 */
export function useRoomEncryption({
  roomId,
  roomStatus,
  me,
  members,
}: UseRoomEncryptionOptions): UseRoomEncryptionResult {
  const [aesKey, setAesKey] = useState<CryptoKey | null>(null);
  const [status, setStatus] = useState<E2EEStatus>('idle');
  const [fingerprint, setFingerprint] = useState<string | null>(null);

  const privateKeyRef = useRef<CryptoKey | null>(null);
  const myPublicJsonRef = useRef<string | null>(null);
  const derivedCacheKeyRef = useRef<string | null>(null);
  const publishedForRef = useRef<string | null>(null);

  // Reset & cleanup when room changes or closes
  useEffect(() => {
    privateKeyRef.current = null;
    myPublicJsonRef.current = null;
    derivedCacheKeyRef.current = null;
    publishedForRef.current = null;
    setAesKey(null);
    setFingerprint(null);

    if (!roomId || !roomStatus || roomStatus === 'closed' || roomStatus === 'archived') {
      if (roomId && (roomStatus === 'closed' || roomStatus === 'archived')) {
        clearRoomKeyPair(me.uid, roomId);
      }
      setStatus('idle');
      return;
    }

    let cancelled = false;
    setStatus('initializing');

    void (async () => {
      try {
        const pair = await getOrCreateRoomKeyPair(me.uid, roomId);
        if (cancelled) return;
        privateKeyRef.current = pair.privateKey;
        myPublicJsonRef.current = pair.publicKeyJson;
        setStatus('waiting_peer');
      } catch {
        if (!cancelled) {
          setStatus('error');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [roomId, roomStatus, me.uid]);

  // Publish our public key and derive shared AES-256-GCM key once both members have public keys
  useEffect(() => {
    if (!roomId || !roomStatus || roomStatus === 'closed' || roomStatus === 'archived') {
      return;
    }

    const myPublicJson = myPublicJsonRef.current;
    const myPrivateKey = privateKeyRef.current;
    if (!myPublicJson || !myPrivateKey) return;

    const myMember = members.find((m) => m.uid === me.uid);
    if (!myMember) return;

    // Publish or rotate our public key if missing or mismatched with this browser session
    const publishToken = `${roomId}:${myPublicJson}`;
    if (myMember.e2eePublicKey !== myPublicJson && publishedForRef.current !== publishToken) {
      publishedForRef.current = publishToken;
      void publishMemberPublicKey(
        roomId,
        {
          ...myMember,
          displayName: me.displayName,
          orgHandle: me.orgHandle,
          domain: me.domain,
          stationLabel: me.stationLabel,
        },
        myPublicJson,
      );
    }

    const peerMember = members.find((m) => m.uid !== me.uid);
    const peerPub = peerMember?.e2eePublicKey;
    if (!peerPub) {
      derivedCacheKeyRef.current = null;
      setAesKey(null);
      setFingerprint(null);
      setStatus('waiting_peer');
      return;
    }

    const cacheKey = `${roomId}|${myPublicJson}|${peerPub}`;
    if (derivedCacheKeyRef.current === cacheKey) return;

    let cancelled = false;
    void (async () => {
      try {
        const [sharedKey, fp] = await Promise.all([
          deriveRoomAesKey(myPrivateKey, peerPub),
          computeSafetyFingerprint(myPublicJson, peerPub),
        ]);
        if (cancelled) return;
        derivedCacheKeyRef.current = cacheKey;
        setAesKey(sharedKey);
        setFingerprint(fp);
        setStatus('ready');
      } catch {
        if (!cancelled) {
          setAesKey(null);
          setFingerprint(null);
          setStatus('error');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [roomId, roomStatus, members, me.uid, me.displayName, me.orgHandle, me.domain, me.stationLabel, status]);

  return { aesKey, status, fingerprint };
}
