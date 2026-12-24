import { useCallback, useEffect, useRef, useState } from "react";
import { startRingtone } from "../lib/sound";

function buildIceServers() {
  const servers = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun2.l.google.com:19302" },
  ];

  // Free public TURN relay fallback for cross-network / mobile 4G-5G calls
  servers.push(
    {
      urls: "turn:openrelay.metered.ca:80",
      username: "openrelayproject",
      credential: "openrelayproject",
    },
    {
      urls: "turn:openrelay.metered.ca:443",
      username: "openrelayproject",
      credential: "openrelayproject",
    },
    {
      urls: "turn:openrelay.metered.ca:443?transport=tcp",
      username: "openrelayproject",
      credential: "openrelayproject",
    }
  );

  // Optional custom TURN credentials via env vars
  if (import.meta.env.VITE_TURN_URL) {
    servers.push({
      urls: import.meta.env.VITE_TURN_URL,
      username: import.meta.env.VITE_TURN_USERNAME || undefined,
      credential: import.meta.env.VITE_TURN_CREDENTIAL || undefined,
    });
  }

  return { iceServers: servers, iceCandidatePoolSize: 10 };
}

export function useWebRTCCall({ sendSignal, soundEnabled, onCallHistoryChanged, onToast }) {
  const [callState, setCallState] = useState(null);
  const [audioBlocked, setAudioBlocked] = useState(false);

  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const localVideoRef = useRef(null);
  const pendingCandidatesRef = useRef([]);
  const pendingOfferSdpRef = useRef(null);
  const stopRingRef = useRef(null);
  const timerRef = useRef(null);
  const disconnectTimerRef = useRef(null);
  const ringTimeoutRef = useRef(null);
  const endClearTimeoutRef = useRef(null);
  const callStateRef = useRef(null);

  useEffect(() => {
    callStateRef.current = callState;
  }, [callState]);

  const attachStream = useCallback((el, stream, shouldPlay = true, isAudio = false) => {
    if (!el || !stream) return;
    // CRITICAL: Only reassign srcObject if it actually changed,
    // otherwise video/audio resets and goes blank every render!
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    if (isAudio) {
      el.muted = false;
      el.volume = 1.0;
    }
    if (shouldPlay) {
      const p = el.play();
      if (p && typeof p.then === "function") {
        p.then(() => {
          if (isAudio) setAudioBlocked(false);
        }).catch(() => {
          if (isAudio) setAudioBlocked(true);
        });
      }
    }
  }, []);

  const syncAllMediaElements = useCallback(() => {
    if (localStreamRef.current && localVideoRef.current) {
      attachStream(localVideoRef.current, localStreamRef.current, true, false);
    }
    if (remoteStreamRef.current) {
      if (remoteAudioRef.current) {
        attachStream(remoteAudioRef.current, remoteStreamRef.current, true, true);
      }
      if (remoteVideoRef.current) {
        attachStream(remoteVideoRef.current, remoteStreamRef.current, true, false);
      }
    }
  }, [attachStream]);

  // Bind streams ONLY when call phase or minimized state changes — NEVER on every duration tick!
  const callPhase = callState?.status;
  const callMinimized = callState?.minimized;
  const callType = callState?.callType;
  useEffect(() => {
    syncAllMediaElements();
  }, [callPhase, callMinimized, callType, syncAllMediaElements]);

  const enableRemoteAudio = useCallback(() => {
    if (remoteAudioRef.current) {
      remoteAudioRef.current.muted = false;
      remoteAudioRef.current.volume = 1.0;
      remoteAudioRef.current
        .play()
        .then(() => setAudioBlocked(false))
        .catch(() => {});
    }
    if (remoteVideoRef.current) {
      remoteVideoRef.current.play().catch(() => {});
    }
  }, []);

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

  const clearEndTimeout = useCallback(() => {
    if (endClearTimeoutRef.current) {
      clearTimeout(endClearTimeoutRef.current);
      endClearTimeoutRef.current = null;
    }
  }, []);

  const cleanupMedia = useCallback(() => {
    stopRing();
    stopTimer();
    clearDisconnectTimer();
    clearRingTimeout();
    clearEndTimeout();
    setAudioBlocked(false);
    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.oniceconnectionstatechange = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    remoteStreamRef.current = null;
    if (remoteAudioRef.current) remoteAudioRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    pendingCandidatesRef.current = [];
    pendingOfferSdpRef.current = null;
  }, [clearDisconnectTimer, clearEndTimeout, clearRingTimeout, stopRing, stopTimer]);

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
      }, 1400);
    },
    [cleanupMedia, clearEndTimeout, onCallHistoryChanged]
  );

  const startDurationTimer = useCallback(() => {
    if (timerRef.current) return; // Don't restart timer if already ticking
    timerRef.current = setInterval(() => {
      setCallState((prev) =>
        prev && prev.status === "connected"
          ? { ...prev, duration: (prev.duration || 0) + 1 }
          : prev
      );
    }, 1000);
  }, []);

  const createPeerConnection = useCallback(
    (targetUserId) => {
      const pc = new RTCPeerConnection(buildIceServers());
      pcRef.current = pc;

      // Always keep ONE persistent MediaStream and add incoming audio + video tracks into it
      const remoteStream = new MediaStream();
      remoteStreamRef.current = remoteStream;

      pc.onicecandidate = (evt) => {
        if (evt.candidate) {
          sendSignal({
            type: "call.ice",
            target_user_id: targetUserId,
            call_id: callStateRef.current?.callId,
            candidate: evt.candidate,
          });
        }
      };

      pc.ontrack = (evt) => {
        const track = evt.track;
        if (track && !remoteStream.getTracks().some((t) => t.id === track.id)) {
          remoteStream.addTrack(track);
        }
        // Also merge any stream tracks provided
        if (evt.streams?.[0]) {
          evt.streams[0].getTracks().forEach((t) => {
            if (!remoteStream.getTracks().some((existing) => existing.id === t.id)) {
              remoteStream.addTrack(t);
            }
          });
        }
        syncAllMediaElements();
      };

      const handleConnState = (state) => {
        if (state === "connected" || state === "completed") {
          clearDisconnectTimer();
          stopRing();
          setCallState((prev) =>
            prev ? { ...prev, status: "connected" } : prev
          );
          startDurationTimer();
          syncAllMediaElements();
        } else if (state === "disconnected") {
          // Give mobile networks 10 seconds to recover instead of dropping immediately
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
          finishCall("Connection failed — please retry");
        }
      };

      pc.onconnectionstatechange = () => handleConnState(pc.connectionState);
      pc.oniceconnectionstatechange = () => handleConnState(pc.iceConnectionState);

      return pc;
    },
    [clearDisconnectTimer, finishCall, sendSignal, startDurationTimer, stopRing, syncAllMediaElements]
  );

  const getMediaStream = async (mode) => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error("Your browser does not support WebRTC media access.");
    }
    const audioConstraints = {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    };
    if (mode === "video") {
      try {
        return await navigator.mediaDevices.getUserMedia({
          audio: audioConstraints,
          video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" },
        });
      } catch {
        onToast?.("Camera unavailable — joining with microphone only.", "info");
        return navigator.mediaDevices.getUserMedia({ audio: audioConstraints, video: false });
      }
    }
    return navigator.mediaDevices.getUserMedia({ audio: audioConstraints, video: false });
  };

  const unlockAudioGesture = () => {
    // Call directly inside click handler so iOS Safari / Android Chrome allow remote audio
    if (remoteAudioRef.current) {
      remoteAudioRef.current.muted = false;
      remoteAudioRef.current.volume = 1.0;
      remoteAudioRef.current.play().catch(() => {});
    }
  };

  const startCall = useCallback(
    async (peerUser, requestedType = "audio") => {
      if (!peerUser) return;
      if (callStateRef.current && callStateRef.current.status !== "ended") return;
      clearEndTimeout();
      const mode = requestedType === "video" ? "video" : "audio";
      unlockAudioGesture();

      setCallState({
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
      });

      try {
        const stream = await getMediaStream(mode);
        localStreamRef.current = stream;
        if (localVideoRef.current) {
          attachStream(localVideoRef.current, stream, true, false);
        }
        const hasVideo = stream.getVideoTracks().length > 0;
        if (!hasVideo && mode === "video") {
          setCallState((prev) => (prev ? { ...prev, cameraOff: true } : prev));
        }

        const pc = createPeerConnection(peerUser.id);
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));

        const offer = await pc.createOffer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: mode === "video",
        });
        await pc.setLocalDescription(offer);

        const sent = sendSignal({
          type: "call.offer",
          call_type: mode,
          target_user_id: peerUser.id,
          sdp: offer,
        });

        if (!sent) {
          throw new Error("Real-time connection is offline. Reconnecting...");
        }

        if (soundEnabled) {
          stopRing();
          stopRingRef.current = startRingtone("outgoing");
        }

        // Ring for 45 seconds before marking as "No answer"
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
        onToast?.(err.message || "Unable to start call.", "error");
      }
    },
    [attachStream, cleanupMedia, clearEndTimeout, clearRingTimeout, createPeerConnection, finishCall, onToast, sendSignal, soundEnabled, stopRing]
  );

  const acceptCall = useCallback(async () => {
    const current = callStateRef.current;
    if (!current || current.direction !== "incoming") return;
    stopRing();
    unlockAudioGesture();

    setCallState((prev) => (prev ? { ...prev, status: "connecting" } : prev));

    try {
      const stream = await getMediaStream(current.callType);
      localStreamRef.current = stream;
      if (localVideoRef.current) {
        attachStream(localVideoRef.current, stream, true, false);
      }

      const pc = createPeerConnection(current.peer.id);
      if (stream) {
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      }

      const offerSdp = pendingOfferSdpRef.current;
      if (!offerSdp) {
        throw new Error("Call offer expired. Please ask them to call again.");
      }
      await pc.setRemoteDescription(new RTCSessionDescription(offerSdp));

      for (const cand of pendingCandidatesRef.current) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(cand));
        } catch {
          // ignore stale candidates
        }
      }
      pendingCandidatesRef.current = [];

      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      pendingOfferSdpRef.current = null;
      sendSignal({
        type: "call.answer",
        target_user_id: current.peer.id,
        call_id: current.callId,
        sdp: answer,
      });

      setCallState((prev) => (prev ? { ...prev, status: "connected" } : prev));
      startDurationTimer();
      syncAllMediaElements();
    } catch (err) {
      // NEVER silently send "call.reject" (Call declined!) when mic/setup fails —
      // show a clear message and keep ringing so the user can allow mic & tap Accept again.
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
      setCallState((prev) =>
        prev ? { ...prev, status: "ringing" } : prev
      );
    }
  }, [attachStream, createPeerConnection, onToast, sendSignal, startDurationTimer, stopRing, syncAllMediaElements]);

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
    if (!stream) return;
    setCallState((prev) => {
      if (!prev) return prev;
      const nextMuted = !prev.muted;
      stream.getAudioTracks().forEach((t) => {
        t.enabled = !nextMuted;
      });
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
        setCallState((prev) => (prev ? { ...prev, callId: data.call?.id } : prev));
        return;
      }

      if (type === "call.blocked") {
        cleanupMedia();
        setCallState(null);
        onToast?.(data.message || "Call blocked.", "error");
        return;
      }

      if (type === "call.unavailable") {
        finishCall("User is offline");
        return;
      }

      if (type === "call.offer") {
        const active = callStateRef.current;
        // Ignore duplicate offer for the SAME callId (happens on socket reconnect — NEVER reply "busy"!)
        if (active && active.status !== "ended") {
          if (active.callId && data.call_id && Number(active.callId) === Number(data.call_id)) {
            if (!pendingOfferSdpRef.current && data.sdp) {
              pendingOfferSdpRef.current = data.sdp;
            }
            return;
          }
          // Only report "busy" if genuinely inside a DIFFERENT active call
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
        setCallState({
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
        });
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
            await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
            for (const cand of pendingCandidatesRef.current) {
              try {
                await pc.addIceCandidate(new RTCIceCandidate(cand));
              } catch {
                // ignore
              }
            }
            pendingCandidatesRef.current = [];
            setCallState((prev) => (prev ? { ...prev, status: "connected" } : prev));
            startDurationTimer();
            syncAllMediaElements();
          } catch {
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
          } catch {
            // ignore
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
    [cleanupMedia, clearEndTimeout, clearRingTimeout, finishCall, onToast, sendSignal, soundEnabled, startDurationTimer, stopRing, syncAllMediaElements]
  );

  useEffect(() => {
    return () => {
      cleanupMedia();
    };
  }, [cleanupMedia]);

  return {
    callState,
    audioBlocked,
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
