import { useCallback, useEffect, useRef, useState } from "react";
import { startRingtone } from "../lib/sound";

function buildIceServers() {
  const servers = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun2.l.google.com:19302" },
    { urls: "stun:stun.cloudflare.com:3478" },
    { urls: "stun:global.relay.metered.ca:80" },
  ];

  // Custom TURN relay credentials via env vars (recommended for strict 4G/5G symmetric NATs)
  // VITE_TURN_URL supports a single URL or comma-separated list of turn:/turns: URLs.
  const rawTurnUrls = (import.meta.env.VITE_TURN_URL || "").trim();
  if (rawTurnUrls) {
    const urls = rawTurnUrls
      .split(",")
      .map((u) => u.trim())
      .filter(Boolean);
    if (urls.length) {
      servers.push({
        urls: urls.length === 1 ? urls[0] : urls,
        username: import.meta.env.VITE_TURN_USERNAME || undefined,
        credential: import.meta.env.VITE_TURN_CREDENTIAL || undefined,
      });
    }
  }

  return { iceServers: servers, iceCandidatePoolSize: 10 };
}

function serializeCandidate(cand) {
  if (!cand) return null;
  return typeof cand.toJSON === "function" ? cand.toJSON() : cand;
}

function serializeSdp(desc) {
  if (!desc) return null;
  return { type: desc.type, sdp: desc.sdp };
}

export function useWebRTCCall({ sendSignal, soundEnabled, onCallHistoryChanged, onToast }) {
  const [callState, setCallState] = useState(null);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [micWarning, setMicWarning] = useState(null);

  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteAudioStreamRef = useRef(null);
  const remoteVideoStreamRef = useRef(null);
  const remoteAudioTrackIdRef = useRef(null);
  const remoteVideoTrackIdRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const localVideoRef = useRef(null);
  const pendingCandidatesRef = useRef([]);
  const outgoingIceQueueRef = useRef([]);
  const pendingOfferSdpRef = useRef(null);
  const stopRingRef = useRef(null);
  const timerRef = useRef(null);
  const statsTimerRef = useRef(null);
  const disconnectTimerRef = useRef(null);
  const ringTimeoutRef = useRef(null);
  const connectTimeoutRef = useRef(null);
  const endClearTimeoutRef = useRef(null);
  const callStateRef = useRef(null);
  const lastBytesSentRef = useRef(0);
  const lastBytesRecvRef = useRef(0);
  const zeroAudioChecksRef = useRef(0);
  const audioCtxRef = useRef(null);

  useEffect(() => {
    callStateRef.current = callState;
  }, [callState]);

  const attachAudioTrack = useCallback((track) => {
    if (!track || track.kind !== "audio") return;
    if (remoteAudioTrackIdRef.current !== track.id || !remoteAudioStreamRef.current) {
      remoteAudioTrackIdRef.current = track.id;
      remoteAudioStreamRef.current = new MediaStream([track]);
    }
    const el = remoteAudioRef.current;
    if (!el) return;
    if (el.srcObject !== remoteAudioStreamRef.current) {
      el.srcObject = remoteAudioStreamRef.current;
    }
    el.muted = false;
    el.volume = 1.0;
    const playAttempt = () => {
      const p = el.play();
      if (p && typeof p.then === "function") {
        p.then(() => setAudioBlocked(false)).catch((err) => {
          console.warn("[ConnectX WebRTC] remote audio play blocked:", err?.name || err);
          setAudioBlocked(true);
        });
      }
    };
    playAttempt();
    track.onunmute = () => {
      console.log("[ConnectX WebRTC] remote audio track unmuted");
      playAttempt();
    };
  }, []);

  const attachVideoTrack = useCallback((track) => {
    if (!track || track.kind !== "video") return;
    if (remoteVideoTrackIdRef.current !== track.id || !remoteVideoStreamRef.current) {
      remoteVideoTrackIdRef.current = track.id;
      remoteVideoStreamRef.current = new MediaStream([track]);
    }
    const el = remoteVideoRef.current;
    if (!el) return;
    if (el.srcObject !== remoteVideoStreamRef.current) {
      el.srcObject = remoteVideoStreamRef.current;
    }
    const p = el.play();
    if (p && typeof p.then === "function") {
      p.catch(() => {});
    }
  }, []);

  const attachLocalVideo = useCallback(() => {
    const el = localVideoRef.current;
    const stream = localStreamRef.current;
    if (!el || !stream) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    const p = el.play();
    if (p && typeof p.then === "function") {
      p.catch(() => {});
    }
  }, []);

  const syncAllMediaElements = useCallback(() => {
    attachLocalVideo();

    const pc = pcRef.current;
    if (pc) {
      pc.getReceivers().forEach((receiver) => {
        const track = receiver.track;
        if (!track || track.readyState === "ended") return;
        if (track.kind === "audio") attachAudioTrack(track);
        if (track.kind === "video") attachVideoTrack(track);
      });
    } else {
      const audioTrack = remoteAudioStreamRef.current?.getAudioTracks()?.[0];
      if (audioTrack) attachAudioTrack(audioTrack);
      const videoTrack = remoteVideoStreamRef.current?.getVideoTracks()?.[0];
      if (videoTrack) attachVideoTrack(videoTrack);
    }
  }, [attachAudioTrack, attachLocalVideo, attachVideoTrack]);

  // Bind streams ONLY when call phase, minimized state, or callType changes — NEVER on every duration tick!
  const callPhase = callState?.status;
  const callMinimized = callState?.minimized;
  const callType = callState?.callType;
  useEffect(() => {
    syncAllMediaElements();
  }, [callPhase, callMinimized, callType, syncAllMediaElements]);

  const enableRemoteAudio = useCallback(() => {
    const el = remoteAudioRef.current;
    if (el) {
      const audioTrack =
        remoteAudioStreamRef.current?.getAudioTracks()?.[0] ||
        pcRef.current?.getReceivers().find((r) => r.track?.kind === "audio")?.track;
      if (audioTrack) {
        attachAudioTrack(audioTrack);
      } else {
        el.muted = false;
        el.volume = 1.0;
        el.play()
          .then(() => setAudioBlocked(false))
          .catch(() => {});
      }
    }
    if (remoteVideoRef.current) {
      remoteVideoRef.current.play().catch(() => {});
    }
  }, [attachAudioTrack]);

  const stopRing = useCallback(() => {
    if (stopRingRef.current) {
      stopRingRef.current();
      stopRingRef.current = null;
    }
  }, []);

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const stopStatsMonitor = useCallback(() => {
    if (statsTimerRef.current) {
      clearInterval(statsTimerRef.current);
      statsTimerRef.current = null;
    }
    lastBytesSentRef.current = 0;
    lastBytesRecvRef.current = 0;
    zeroAudioChecksRef.current = 0;
  }, []);

  const clearDisconnectTimer = useCallback(() => {
    if (disconnectTimerRef.current) {
      clearTimeout(disconnectTimerRef.current);
      disconnectTimerRef.current = null;
    }
  }, []);

  const clearRingTimeout = useCallback(() => {
    if (ringTimeoutRef.current) {
      clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = null;
    }
  }, []);

  const clearConnectTimeout = useCallback(() => {
    if (connectTimeoutRef.current) {
      clearTimeout(connectTimeoutRef.current);
      connectTimeoutRef.current = null;
    }
  }, []);

  const clearEndTimeout = useCallback(() => {
    if (endClearTimeoutRef.current) {
      clearTimeout(endClearTimeoutRef.current);
      endClearTimeoutRef.current = null;
    }
  }, []);

  const cleanupMedia = useCallback(() => {
    stopRing();
    stopTimer();
    stopStatsMonitor();
    clearDisconnectTimer();
    clearRingTimeout();
    clearConnectTimeout();
    clearEndTimeout();
    setAudioBlocked(false);
    setMicWarning(null);
    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.oniceconnectionstatechange = null;
      pcRef.current.onicegatheringstatechange = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => {
        t.onmute = null;
        t.onunmute = null;
        t.onended = null;
        t.stop();
      });
      localStreamRef.current = null;
    }
    remoteAudioStreamRef.current = null;
    remoteVideoStreamRef.current = null;
    remoteAudioTrackIdRef.current = null;
    remoteVideoTrackIdRef.current = null;
    if (remoteAudioRef.current) remoteAudioRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    pendingCandidatesRef.current = [];
    outgoingIceQueueRef.current = [];
    pendingOfferSdpRef.current = null;
  }, [
    clearConnectTimeout,
    clearDisconnectTimer,
    clearEndTimeout,
    clearRingTimeout,
    stopRing,
    stopStatsMonitor,
    stopTimer,
  ]);

  const finishCall = useCallback(
    (reasonText = "Call ended") => {
      cleanupMedia();
      setCallState((prev) =>
        prev
          ? {
              ...prev,
              status: "ended",
              endedReason: reasonText,
            }
          : null
      );
      onCallHistoryChanged?.();
      clearEndTimeout();
      endClearTimeoutRef.current = setTimeout(() => {
        setCallState((prev) => (prev?.status === "ended" ? null : prev));
      }, 1600);
    },
    [cleanupMedia, clearEndTimeout, onCallHistoryChanged]
  );

  const startDurationTimer = useCallback(() => {
    if (timerRef.current) return;
    timerRef.current = setInterval(() => {
      setCallState((prev) =>
        prev && prev.status === "connected"
          ? { ...prev, duration: (prev.duration || 0) + 1 }
          : prev
      );
    }, 1000);
  }, []);

  const startStatsMonitor = useCallback(() => {
    if (statsTimerRef.current) return;
    statsTimerRef.current = setInterval(async () => {
      const pc = pcRef.current;
      const cur = callStateRef.current;
      if (!pc || !cur || cur.status !== "connected") return;

      try {
        const stats = await pc.getStats();
        let bytesSent = 0;
        let bytesRecv = 0;
        let pairInfo = null;

        stats.forEach((report) => {
          if (report.type === "outbound-rtp" && report.kind === "audio") {
            bytesSent += report.bytesSent || 0;
          }
          if (report.type === "inbound-rtp" && report.kind === "audio") {
            bytesRecv += report.bytesReceived || 0;
          }
          if (report.type === "candidate-pair" && report.state === "succeeded" && report.nominated) {
            pairInfo = `${report.currentRoundTripTime ?? "?"}s`;
          }
        });

        const sentDelta = bytesSent - lastBytesSentRef.current;
        const recvDelta = bytesRecv - lastBytesRecvRef.current;
        lastBytesSentRef.current = bytesSent;
        lastBytesRecvRef.current = bytesRecv;

        const audioTrack = localStreamRef.current?.getAudioTracks()?.[0];
        if (!cur.muted && audioTrack?.muted) {
          setMicWarning("Your microphone is muted by your device/OS.");
        } else if (!cur.muted && audioTrack?.readyState === "ended") {
          setMicWarning("Microphone disconnected — check your mic/headset.");
        } else if (!cur.muted && bytesSent === 0 && sentDelta === 0) {
          zeroAudioChecksRef.current += 1;
          if (zeroAudioChecksRef.current >= 2) {
            setMicWarning("No voice audio sending — check mic permission or network.");
            console.warn("[ConnectX WebRTC] outbound audio bytesSent=0", { pairInfo, bytesRecv });
          }
        } else if (bytesSent > 0 || sentDelta > 0) {
          zeroAudioChecksRef.current = 0;
          setMicWarning(null);
        }
      } catch {
        // ignore getStats errors during teardown
      }
    }, 2500);
  }, []);

  const monitorLocalAudioTrack = useCallback((stream) => {
    const audioTracks = stream.getAudioTracks();
    audioTracks.forEach((track) => {
      track.enabled = true;
      track.onmute = () => {
        console.warn("[ConnectX WebRTC] local mic track muted by OS/browser");
        setMicWarning("Your microphone was muted by your device.");
      };
      track.onunmute = () => {
        console.log("[ConnectX WebRTC] local mic track unmuted");
        setMicWarning(null);
      };
      track.onended = () => {
        console.warn("[ConnectX WebRTC] local mic track ended");
        setMicWarning("Microphone disconnected — check your mic/headset.");
      };
    });
  }, []);

  const flushOutgoingIce = useCallback(
    (callId, fallbackTargetId) => {
      if (!callId || !outgoingIceQueueRef.current.length) return;
      const queued = outgoingIceQueueRef.current;
      outgoingIceQueueRef.current = [];
      console.log(`[ConnectX WebRTC] flushing ${queued.length} queued ICE candidates for call ${callId}`);
      for (const item of queued) {
        sendSignal({
          type: "call.ice",
          target_user_id: item.targetUserId || fallbackTargetId,
          call_id: callId,
          candidate: item.candidate,
        });
      }
    },
    [sendSignal]
  );

  const flushPendingRemoteIce = useCallback(async (pc) => {
    if (!pc || !pc.remoteDescription || !pendingCandidatesRef.current.length) return;
    const queued = pendingCandidatesRef.current;
    pendingCandidatesRef.current = [];
    for (const cand of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch (err) {
        console.warn("[ConnectX WebRTC] skipped stale ICE candidate:", err?.message || err);
      }
    }
  }, []);

  const createPeerConnection = useCallback(
    (targetUserId) => {
      const pc = new RTCPeerConnection(buildIceServers());
      pcRef.current = pc;

      pc.onicecandidate = (evt) => {
        if (!evt.candidate) return;
        const serialized = serializeCandidate(evt.candidate);
        const callId = callStateRef.current?.callId;
        if (callId) {
          sendSignal({
            type: "call.ice",
            target_user_id: targetUserId,
            call_id: callId,
            candidate: serialized,
          });
        } else {
          // Caller emits ICE candidates immediately after setLocalDescription BEFORE call.created returns.
          // Queue them so they are flushed with the real call_id instead of being dropped!
          outgoingIceQueueRef.current.push({
            targetUserId,
            candidate: serialized,
          });
        }
      };

      pc.onicegatheringstatechange = () => {
        console.log("[ConnectX WebRTC] iceGatheringState:", pc.iceGatheringState);
      };

      pc.ontrack = (evt) => {
        const track = evt.track;
        console.log("[ConnectX WebRTC] ontrack:", track?.kind, "readyState:", track?.readyState, "muted:", track?.muted);
        if (!track) return;
        if (track.kind === "audio") {
          attachAudioTrack(track);
        } else if (track.kind === "video") {
          attachVideoTrack(track);
        }
      };

      const handleConnState = (source, state) => {
        console.log(`[ConnectX WebRTC] ${source}:`, state);
        if (state === "connected" || state === "completed") {
          clearDisconnectTimer();
          clearConnectTimeout();
          clearRingTimeout();
          stopRing();
          setCallState((prev) =>
            prev ? { ...prev, status: "connected" } : prev
          );
          startDurationTimer();
          startStatsMonitor();
          syncAllMediaElements();
        } else if (state === "disconnected") {
          if (!disconnectTimerRef.current) {
            disconnectTimerRef.current = setTimeout(() => {
              const cur = pcRef.current?.connectionState || pcRef.current?.iceConnectionState;
              if (cur === "disconnected" || cur === "failed") {
                finishCall("Connection lost");
              }
            }, 10000);
          }
        } else if (state === "failed") {
          clearDisconnectTimer();
          clearConnectTimeout();
          finishCall("Audio connection failed — try same Wi-Fi or configure TURN");
        }
      };

      pc.onconnectionstatechange = () => handleConnState("connectionState", pc.connectionState);
      pc.oniceconnectionstatechange = () => handleConnState("iceConnectionState", pc.iceConnectionState);

      return pc;
    },
    [
      attachAudioTrack,
      attachVideoTrack,
      clearConnectTimeout,
      clearDisconnectTimer,
      clearRingTimeout,
      finishCall,
      sendSignal,
      startDurationTimer,
      startStatsMonitor,
      stopRing,
      syncAllMediaElements,
    ]
  );

  const getMediaStream = async (mode) => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error("Your browser does not support WebRTC media access.");
    }
    const preferredAudio = {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    };

    const getAudioOnly = async () => {
      try {
        return await navigator.mediaDevices.getUserMedia({ audio: preferredAudio, video: false });
      } catch (err) {
        if (err?.name === "OverconstrainedError" || err?.name === "TypeError") {
          return navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        }
        throw err;
      }
    };

    if (mode === "video") {
      try {
        return await navigator.mediaDevices.getUserMedia({
          audio: preferredAudio,
          video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" },
        });
      } catch {
        onToast?.("Camera unavailable — joining with microphone only.", "info");
        return getAudioOnly();
      }
    }
    return getAudioOnly();
  };

  const unlockAudioGesture = () => {
    // Unlock browser autoplay cleanly inside the user's click/tap handler
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
          audioCtxRef.current = new AudioCtx();
        }
        if (audioCtxRef.current.state === "suspended") {
          audioCtxRef.current.resume().catch(() => {});
        }
        const osc = audioCtxRef.current.createOscillator();
        const gain = audioCtxRef.current.createGain();
        gain.gain.value = 0;
        osc.connect(gain);
        gain.connect(audioCtxRef.current.destination);
        osc.start();
        osc.stop(audioCtxRef.current.currentTime + 0.01);
      }
    } catch {
      // ignore if AudioContext unavailable
    }
    if (remoteAudioRef.current) {
      remoteAudioRef.current.muted = false;
      remoteAudioRef.current.volume = 1.0;
      if (remoteAudioRef.current.srcObject) {
        remoteAudioRef.current.play().catch(() => {});
      }
    }
  };

  const startCall = useCallback(
    async (peerUser, requestedType = "audio") => {
      if (!peerUser) return;
      if (callStateRef.current && callStateRef.current.status !== "ended") return;
      clearEndTimeout();
      const mode = requestedType === "video" ? "video" : "audio";
      unlockAudioGesture();

      const nextState = {
        direction: "outgoing",
        callType: mode,
        status: "calling",
        callId: null,
        peer: peerUser,
        muted: false,
        cameraOff: mode !== "video",
        minimized: false,
        duration: 0,
        endedReason: null,
      };
      callStateRef.current = nextState;
      setCallState(nextState);
      setMicWarning(null);
      outgoingIceQueueRef.current = [];
      pendingCandidatesRef.current = [];

      try {
        const stream = await getMediaStream(mode);
        monitorLocalAudioTrack(stream);
        localStreamRef.current = stream;
        if (localVideoRef.current) {
          attachLocalVideo();
        }
        const hasVideo = stream.getVideoTracks().length > 0;
        if (!hasVideo && mode === "video") {
          setCallState((prev) => (prev ? { ...prev, cameraOff: true } : prev));
        }

        const pc = createPeerConnection(peerUser.id);
        stream.getTracks().forEach((track) => {
          track.enabled = true;
          pc.addTrack(track, stream);
        });
        pc.getTransceivers().forEach((tr) => {
          if (tr.sender?.track?.kind === "audio") {
            tr.direction = "sendrecv";
          }
        });

        const offer = await pc.createOffer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: mode === "video",
        });
        await pc.setLocalDescription(offer);

        const sent = sendSignal({
          type: "call.offer",
          call_type: mode,
          target_user_id: peerUser.id,
          sdp: serializeSdp(offer),
        });

        if (!sent) {
          throw new Error("Real-time connection is offline. Reconnecting...");
        }

        if (soundEnabled) {
          stopRing();
          stopRingRef.current = startRingtone("outgoing");
        }

        clearRingTimeout();
        ringTimeoutRef.current = setTimeout(() => {
          const cur = callStateRef.current;
          if (cur && cur.direction === "outgoing" && cur.status === "calling") {
            sendSignal({
              type: "call.end",
              target_user_id: cur.peer?.id,
              call_id: cur.callId,
              reason: "cancelled",
            });
            finishCall("No answer");
          }
        }, 45000);
      } catch (err) {
        cleanupMedia();
        setCallState(null);
        callStateRef.current = null;
        onToast?.(err.message || "Unable to start call.", "error");
      }
    },
    [
      attachLocalVideo,
      cleanupMedia,
      clearEndTimeout,
      clearRingTimeout,
      createPeerConnection,
      finishCall,
      monitorLocalAudioTrack,
      onToast,
      sendSignal,
      soundEnabled,
      stopRing,
    ]
  );

  const acceptCall = useCallback(async () => {
    const current = callStateRef.current;
    if (!current || current.direction !== "incoming") return;
    stopRing();
    unlockAudioGesture();

    setCallState((prev) => (prev ? { ...prev, status: "connecting" } : prev));
    setMicWarning(null);

    try {
      const stream = await getMediaStream(current.callType);
      monitorLocalAudioTrack(stream);
      localStreamRef.current = stream;
      if (localVideoRef.current) {
        attachLocalVideo();
      }

      const offerSdp = pendingOfferSdpRef.current;
      if (!offerSdp) {
        throw new Error("Call offer expired. Please ask them to call again.");
      }

      const pc = createPeerConnection(current.peer.id);

      // W3C Unified Plan order: setRemoteDescription FIRST, then attach local tracks
      // to the matching transceivers as "sendrecv" so outgoing voice is NEVER stranded!
      await pc.setRemoteDescription(new RTCSessionDescription(offerSdp));

      const transceivers = pc.getTransceivers();
      for (const track of stream.getTracks()) {
        track.enabled = true;
        const matching = transceivers.find(
          (tr) =>
            tr.receiver?.track?.kind === track.kind &&
            (!tr.sender.track || tr.sender.track.kind === track.kind)
        );
        if (matching) {
          await matching.sender.replaceTrack(track);
          matching.direction = "sendrecv";
        } else {
          pc.addTrack(track, stream);
        }
      }

      await flushPendingRemoteIce(pc);

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      pendingOfferSdpRef.current = null;
      sendSignal({
        type: "call.answer",
        target_user_id: current.peer.id,
        call_id: current.callId,
        sdp: serializeSdp(answer),
      });

      // Keep status as "connecting" until ICE actually connects so we don't show a fake timer!
      clearConnectTimeout();
      connectTimeoutRef.current = setTimeout(() => {
        const state = pcRef.current?.iceConnectionState || pcRef.current?.connectionState;
        if (state && state !== "connected" && state !== "completed") {
          finishCall("Audio connection timed out — check network / TURN");
        }
      }, 25000);

      syncAllMediaElements();
    } catch (err) {
      console.error("[ConnectX WebRTC] acceptCall error:", err);
      const isPermErr =
        err?.name === "NotAllowedError" ||
        err?.name === "PermissionDeniedError" ||
        err?.name === "NotFoundError";
      onToast?.(
        isPermErr
          ? "Please allow Microphone permission in your browser to answer this call."
          : err?.message || "Could not connect call. Tap Accept again.",
        "error"
      );
      if (pcRef.current) {
        pcRef.current.close();
        pcRef.current = null;
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
      setCallState((prev) => (prev ? { ...prev, status: "ringing" } : prev));
    }
  }, [
    attachLocalVideo,
    clearConnectTimeout,
    createPeerConnection,
    finishCall,
    flushPendingRemoteIce,
    monitorLocalAudioTrack,
    onToast,
    sendSignal,
    stopRing,
    syncAllMediaElements,
  ]);

  const rejectCall = useCallback(() => {
    const current = callStateRef.current;
    if (!current) return;
    sendSignal({
      type: "call.reject",
      target_user_id: current.peer.id,
      call_id: current.callId,
    });
    finishCall("Call declined");
  }, [finishCall, sendSignal]);

  const endCall = useCallback(() => {
    const current = callStateRef.current;
    if (!current) return;
    const reason = current.status === "connected" ? "ended" : "cancelled";
    sendSignal({
      type: "call.end",
      target_user_id: current.peer.id,
      call_id: current.callId,
      reason,
    });
    finishCall(reason === "cancelled" ? "Call cancelled" : "Call ended");
  }, [finishCall, sendSignal]);

  const toggleMute = useCallback(() => {
    const stream = localStreamRef.current;
    const pc = pcRef.current;
    if (!stream && !pc) return;
    setCallState((prev) => {
      if (!prev) return prev;
      const nextMuted = !prev.muted;
      stream?.getAudioTracks().forEach((t) => {
        t.enabled = !nextMuted;
      });
      pc?.getSenders().forEach((sender) => {
        if (sender.track?.kind === "audio") {
          sender.track.enabled = !nextMuted;
        }
      });
      if (nextMuted) setMicWarning(null);
      return { ...prev, muted: nextMuted };
    });
  }, []);

  const toggleCamera = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const videoTracks = stream.getVideoTracks();
    if (!videoTracks.length) {
      onToast?.("No camera track active for this call.", "info");
      return;
    }
    setCallState((prev) => {
      if (!prev) return prev;
      const nextOff = !prev.cameraOff;
      videoTracks.forEach((t) => {
        t.enabled = !nextOff;
      });
      return { ...prev, cameraOff: nextOff };
    });
  }, [onToast]);

  const toggleMinimize = useCallback(() => {
    setCallState((prev) => (prev ? { ...prev, minimized: !prev.minimized } : prev));
  }, []);

  const handleSignal = useCallback(
    async (data) => {
      const type = data.type;

      if (type === "call.created") {
        const newCallId = data.call?.id;
        if (newCallId && callStateRef.current) {
          callStateRef.current = { ...callStateRef.current, callId: newCallId };
        }
        setCallState((prev) => (prev ? { ...prev, callId: newCallId } : prev));
        if (newCallId) {
          flushOutgoingIce(newCallId, callStateRef.current?.peer?.id);
        }
        return;
      }

      if (type === "call.blocked") {
        cleanupMedia();
        setCallState(null);
        callStateRef.current = null;
        onToast?.(data.message || "Call blocked.", "error");
        return;
      }

      if (type === "call.unavailable") {
        finishCall("User is offline");
        return;
      }

      if (type === "call.offer") {
        const active = callStateRef.current;
        if (active && active.status !== "ended") {
          if (active.callId && data.call_id && Number(active.callId) === Number(data.call_id)) {
            if (!pendingOfferSdpRef.current && data.sdp) {
              pendingOfferSdpRef.current = data.sdp;
            }
            return;
          }
          sendSignal({
            type: "call.busy",
            target_user_id: data.from_user?.id,
            call_id: data.call_id,
          });
          return;
        }
        clearEndTimeout();
        const incomingType = data.call_type === "video" ? "video" : "audio";
        pendingOfferSdpRef.current = data.sdp;
        pendingCandidatesRef.current = [];
        outgoingIceQueueRef.current = [];
        const nextState = {
          direction: "incoming",
          callType: incomingType,
          status: "ringing",
          callId: data.call_id,
          peer: data.from_user,
          muted: false,
          cameraOff: incomingType !== "video",
          minimized: false,
          duration: 0,
          endedReason: null,
        };
        callStateRef.current = nextState;
        setCallState(nextState);
        if (soundEnabled) {
          stopRing();
          stopRingRef.current = startRingtone("incoming");
        }
        if (
          typeof Notification !== "undefined" &&
          Notification.permission === "granted" &&
          document.hidden
        ) {
          new Notification(`Incoming ConnectX ${incomingType} call`, {
            body: `${data.from_user?.name || "Someone"} (${data.from_user?.phone || ""})`,
          });
        }
        return;
      }

      if (type === "call.answer") {
        stopRing();
        clearRingTimeout();
        const pc = pcRef.current;
        if (pc && data.sdp) {
          try {
            setCallState((prev) => (prev ? { ...prev, status: "connecting" } : prev));
            await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
            await flushPendingRemoteIce(pc);
            syncAllMediaElements();
            clearConnectTimeout();
            connectTimeoutRef.current = setTimeout(() => {
              const state = pcRef.current?.iceConnectionState || pcRef.current?.connectionState;
              if (state && state !== "connected" && state !== "completed") {
                finishCall("Audio connection timed out — check network / TURN");
              }
            }, 25000);
          } catch (err) {
            console.error("[ConnectX WebRTC] call.answer error:", err);
            finishCall("Could not establish media connection");
          }
        }
        return;
      }

      if (type === "call.ice") {
        const cand = data.candidate;
        if (!cand) return;
        const pc = pcRef.current;
        if (pc && pc.remoteDescription) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(cand));
          } catch (err) {
            console.warn("[ConnectX WebRTC] addIceCandidate failed:", err?.message || err);
          }
        } else {
          pendingCandidatesRef.current.push(cand);
        }
        return;
      }

      if (type === "call.reject") {
        const cur = callStateRef.current;
        if (cur?.callId && data.call_id && Number(cur.callId) !== Number(data.call_id)) return;
        finishCall("Call declined");
        return;
      }

      if (type === "call.busy") {
        const cur = callStateRef.current;
        if (cur?.callId && data.call_id && Number(cur.callId) !== Number(data.call_id)) return;
        if (cur?.status === "connected") return;
        finishCall("User is busy");
        return;
      }

      if (type === "call.end") {
        const cur = callStateRef.current;
        if (cur?.callId && data.call_id && Number(cur.callId) !== Number(data.call_id)) return;
        finishCall("Call ended");
      }
    },
    [
      cleanupMedia,
      clearConnectTimeout,
      clearEndTimeout,
      clearRingTimeout,
      finishCall,
      flushOutgoingIce,
      flushPendingRemoteIce,
      onToast,
      sendSignal,
      soundEnabled,
      stopRing,
      syncAllMediaElements,
    ]
  );

  useEffect(() => {
    return () => {
      cleanupMedia();
    };
  }, [cleanupMedia]);

  return {
    callState,
    audioBlocked,
    micWarning,
    enableRemoteAudio,
    remoteAudioRef,
    remoteVideoRef,
    localVideoRef,
    startCall,
    acceptCall,
    rejectCall,
    endCall,
    toggleMute,
    toggleCamera,
    toggleMinimize,
    handleSignal,
  };
}
