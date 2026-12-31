import { useCallback, useEffect, useRef, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { deleteSignal, sendSignal } from '../lib/workspaceService';
import type { P2PDirectPacket, P2PStatus, SignalDoc } from '../types';

interface UseLanPeerOptions {
  roomId: string | null;
  myUid: string | null;
  peerUid: string | null;
  authReady: boolean;
  onDirectPacket?: (packet: P2PDirectPacket) => void;
}

interface UseLanPeerResult {
  status: P2PStatus;
  iceState: string;
  latencyMs: number | null;
  connect: () => Promise<void>;
  disconnect: (notifyPeer?: boolean) => Promise<void>;
  sendPing: () => void;
  sendPacket: (packet: P2PDirectPacket) => boolean;
}

const CHANNEL_NAME = 'kesher-haifa-lan';

/**
 * Global switch for WebRTC P2P DataChannel connectivity over the local network.
 * Uses local host candidates only and falls back transparently to encrypted cloud messaging.
 */
export const P2P_ENABLED = true;

/**
 * Establishes a real WebRTC DataChannel directly over the local network (host ICE candidates only).
 * Firestore signals are used strictly for the initial SDP/ICE handshake.
 */
export function useLanPeer({
  roomId,
  myUid,
  peerUid,
  authReady,
  onDirectPacket,
}: UseLanPeerOptions): UseLanPeerResult {
  const [status, setStatus] = useState<P2PStatus>('idle');
  const [iceState, setIceState] = useState<string>('new');
  const [latencyMs, setLatencyMs] = useState<number | null>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const dcRef = useRef<RTCDataChannel | null>(null);
  const processedSignalsRef = useRef<Set<string>>(new Set());
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const onDirectPacketRef = useRef(onDirectPacket);
  onDirectPacketRef.current = onDirectPacket;

  const closeConnection = useCallback(() => {
    if (dcRef.current) {
      dcRef.current.onmessage = null;
      dcRef.current.onopen = null;
      dcRef.current.onclose = null;
      dcRef.current.close();
      dcRef.current = null;
    }
    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.oniceconnectionstatechange = null;
      pcRef.current.ondatachannel = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    pendingCandidatesRef.current = [];
    setLatencyMs(null);
    setIceState('closed');
  }, []);

  const attachDataChannel = useCallback((channel: RTCDataChannel) => {
    dcRef.current = channel;
    channel.onopen = () => {
      setStatus('connected');
      try {
        const ping: P2PDirectPacket = { type: 'ping', ts: Date.now() };
        channel.send(JSON.stringify(ping));
      } catch {
        // Ignore initial ping failure
      }
    };
    channel.onclose = () => {
      setStatus('idle');
      setLatencyMs(null);
    };
    channel.onerror = () => {
      setStatus('unavailable');
    };
    channel.onmessage = (event) => {
      try {
        const packet = JSON.parse(String(event.data)) as P2PDirectPacket;
        if (packet.type === 'ping') {
          const pong: P2PDirectPacket = { type: 'pong', ts: packet.ts };
          if (channel.readyState === 'open') {
            channel.send(JSON.stringify(pong));
          }
          return;
        }
        if (packet.type === 'pong') {
          const rtt = Math.max(1, Date.now() - packet.ts);
          setLatencyMs(rtt);
          return;
        }
        onDirectPacketRef.current?.(packet);
      } catch {
        // Ignore malformed packets
      }
    };
  }, []);

  const ensurePeerConnection = useCallback(
    (activeRoomId: string, activeMyUid: string, activePeerUid: string): RTCPeerConnection => {
      if (pcRef.current) return pcRef.current;

      // Empty iceServers prioritizes local LAN host candidates without external STUN leakage.
      const pc = new RTCPeerConnection({
        iceServers: [],
        iceCandidatePoolSize: 2,
      });
      pcRef.current = pc;

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          void sendSignal(activeRoomId, activeMyUid, activePeerUid, 'candidate', event.candidate.toJSON());
        }
      };

      pc.oniceconnectionstatechange = () => {
        const state = pc.iceConnectionState;
        setIceState(state);
        if (state === 'connected' || state === 'completed') {
          if (dcRef.current?.readyState === 'open') {
            setStatus('connected');
          }
        } else if (state === 'failed') {
          setStatus('unavailable');
        } else if (state === 'disconnected' || state === 'closed') {
          setStatus('idle');
          setLatencyMs(null);
        }
      };

      pc.ondatachannel = (event) => {
        attachDataChannel(event.channel);
      };

      return pc;
    },
    [attachDataChannel],
  );

  const flushCandidates = useCallback(async (pc: RTCPeerConnection) => {
    const queued = pendingCandidatesRef.current.splice(0);
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // Ignore late or incompatible candidate
      }
    }
  }, []);

  // Listen for incoming WebRTC signaling docs for the active room
  useEffect(() => {
    closeConnection();
    setStatus('idle');
    setIceState('new');
    processedSignalsRef.current.clear();

    if (!P2P_ENABLED || !authReady || !roomId || !myUid || !peerUid) return;

    const signalsQuery = query(
      collection(db, 'rooms', roomId, 'signals'),
      orderBy('createdAt', 'asc'),
      limit(40),
    );

    const unsubscribe = onSnapshot(
      signalsQuery,
      (snapshot) => {
        snapshot.docChanges().forEach((change) => {
          if (change.type !== 'added') return;
          const sig = change.doc.data() as SignalDoc;
          if (sig.targetId !== myUid || sig.senderId === myUid) return;
          if (processedSignalsRef.current.has(sig.id)) return;
          processedSignalsRef.current.add(sig.id);

          void (async () => {
            try {
              const payload = JSON.parse(sig.payload);
              if (sig.kind === 'hangup') {
                closeConnection();
                setStatus('idle');
              } else if (sig.kind === 'offer') {
                setStatus('connecting');
                const pc = ensurePeerConnection(roomId, myUid, peerUid);
                await pc.setRemoteDescription(new RTCSessionDescription(payload));
                await flushCandidates(pc);
                const answer = await pc.createAnswer();
                await pc.setLocalDescription(answer);
                await sendSignal(roomId, myUid, peerUid, 'answer', answer);
              } else if (sig.kind === 'answer') {
                const pc = pcRef.current;
                if (pc && pc.signalingState !== 'stable') {
                  await pc.setRemoteDescription(new RTCSessionDescription(payload));
                  await flushCandidates(pc);
                }
              } else if (sig.kind === 'candidate') {
                const pc = pcRef.current;
                if (pc && pc.remoteDescription) {
                  await pc.addIceCandidate(new RTCIceCandidate(payload));
                } else {
                  pendingCandidatesRef.current.push(payload);
                }
              }
            } catch {
              setStatus('unavailable');
            } finally {
              void deleteSignal(roomId, sig.id);
            }
          })();
        });
      },
      () => {
        // Ignore permission glitches when switching rooms
      },
    );

    return () => {
      unsubscribe();
      closeConnection();
    };
  }, [authReady, roomId, myUid, peerUid, closeConnection, ensurePeerConnection, flushCandidates]);

  const connect = useCallback(async () => {
    if (!P2P_ENABLED) {
      setStatus('unavailable');
      return;
    }
    if (!roomId || !myUid || !peerUid) return;
    if (typeof RTCPeerConnection === 'undefined') {
      setStatus('unavailable');
      return;
    }

    try {
      closeConnection();
      setStatus('connecting');
      const pc = ensurePeerConnection(roomId, myUid, peerUid);
      const dc = pc.createDataChannel(CHANNEL_NAME, { ordered: true });
      attachDataChannel(dc);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await sendSignal(roomId, myUid, peerUid, 'offer', offer);
    } catch {
      setStatus('unavailable');
    }
  }, [roomId, myUid, peerUid, closeConnection, ensurePeerConnection, attachDataChannel]);

  const disconnect = useCallback(
    async (notifyPeer = true) => {
      if (P2P_ENABLED && notifyPeer && roomId && myUid && peerUid) {
        await sendSignal(roomId, myUid, peerUid, 'hangup', { reason: 'user' });
      }
      closeConnection();
      setStatus('idle');
    },
    [roomId, myUid, peerUid, closeConnection],
  );

  const sendPacket = useCallback((packet: P2PDirectPacket): boolean => {
    if (!P2P_ENABLED) return false;
    const channel = dcRef.current;
    if (!channel || channel.readyState !== 'open') return false;
    try {
      channel.send(JSON.stringify(packet));
      return true;
    } catch {
      return false;
    }
  }, []);

  const sendPing = useCallback(() => {
    sendPacket({ type: 'ping', ts: Date.now() });
  }, [sendPacket]);

  return {
    status,
    iceState,
    latencyMs,
    connect,
    disconnect,
    sendPing,
    sendPacket,
  };
}
