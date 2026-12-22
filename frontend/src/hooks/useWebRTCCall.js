import { useCallback, useEffect, useRef, useState } from "react";
import { startRingtone } from "../lib/sound";

const ICE_SERVERS = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ],
};

export function useWebRTCCall({ sendSignal, soundEnabled, onCallHistoryChanged, onToast }) {
  const [callState, setCallState] = useState(null);
  // {
  //   direction: "outgoing" | "incoming",
  //   callType: "audio" | "video",
  //   status: "calling" | "ringing" | "connecting" | "connected" | "ended",
  //   callId: number | null,
  //   peer: User,
  //   muted: boolean,
  //   cameraOff: boolean,
  //   minimized: boolean,
  //   duration: number,
  //   endedReason: string | null,
  // }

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
  const callStateRef = useRef(null);

  useEffect(() => {
    callStateRef.current = callState;
    // Bind streams whenever video elements mount/update
    if (localVideoRef.current && localStreamRef.current) {
      localVideoRef.current.srcObject = localStreamRef.current;
    }
    if (remoteVideoRef.current && remoteStreamRef.current) {
      remoteVideoRef.current.srcObject = remoteStreamRef.current;
      remoteVideoRef.current.play().catch(() => {});
    }
  }, [callState]);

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

  const cleanupMedia = useCallback(() => {
    stopRing();
    stopTimer();
    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.onconnectionstatechange = null;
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
  }, [stopRing, stopTimer]);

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
      setTimeout(() => {
        setCallState((prev) => (prev?.status === "ended" ? null : prev));
      }, 1700);
    },
    [cleanupMedia, onCallHistoryChanged]
  );

  const startDurationTimer = useCallback(() => {
    stopTimer();
    timerRef.current = setInterval(() => {
      setCallState((prev) =>
        prev && prev.status === "connected"
          ? { ...prev, duration: (prev.duration || 0) + 1 }
          : prev
      );
    }, 1000);
  }, [stopTimer]);

  const createPeerConnection = useCallback(
    (targetUserId) => {
      const pc = new RTCPeerConnection(ICE_SERVERS);
      pcRef.current = pc;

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
        const stream = evt.streams[0];
        if (!stream) return;
        remoteStreamRef.current = stream;
        if (remoteAudioRef.current) {
          remoteAudioRef.current.srcObject = stream;
          remoteAudioRef.current.play().catch(() => {});
        }
        if (remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = stream;
          remoteVideoRef.current.play().catch(() => {});
        }
      };

      pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        if (state === "connected") {
          stopRing();
          setCallState((prev) =>
            prev ? { ...prev, status: "connected" } : prev
          );
          startDurationTimer();
        } else if (state === "failed" || state === "disconnected") {
          finishCall("Connection lost");
        }
      };

      return pc;
    },
    [finishCall, sendSignal, startDurationTimer, stopRing]
  );

  const getMediaStream = async (callType) => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error("Your browser does not support WebRTC media access.");
    }
    if (callType === "video") {
      try {
        return await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
        });
      } catch {
        onToast?.("Camera unavailable — joining with microphone only.", "info");
        return navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      }
    }
    return navigator.mediaDevices.getUserMedia({ audio: true, video: false });
  };

  const startCall = useCallback(
    async (peerUser, callType = "audio") => {
      if (!peerUser || callStateRef.current) return;
      const mode = callType === "video" ? "video" : "audio";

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
        if (localVideoRef.current) localVideoRef.current.srcObject = stream;
        const hasVideo = stream.getVideoTracks().length > 0;
        if (!hasVideo && mode === "video") {
          setCallState((prev) => (prev ? { ...prev, cameraOff: true } : prev));
        }

        const pc = createPeerConnection(peerUser.id);
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));

        const offer = await pc.createOffer();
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
      } catch (err) {
        cleanupMedia();
        setCallState(null);
        onToast?.(err.message || "Unable to start call.", "error");
      }
    },
    [cleanupMedia, createPeerConnection, onToast, sendSignal, soundEnabled, stopRing]
  );

  const acceptCall = useCallback(async () => {
    const current = callStateRef.current;
    if (!current || current.direction !== "incoming") return;
    stopRing();

    setCallState((prev) =>
      prev ? { ...prev, status: "connecting" } : prev
    );

    try {
      const stream = await getMediaStream(current.callType);
      localStreamRef.current = stream;
      if (localVideoRef.current) localVideoRef.current.srcObject = stream;

      const pc = createPeerConnection(current.peer.id);
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));

      if (pendingOfferSdpRef.current) {
        await pc.setRemoteDescription(new RTCSessionDescription(pendingOfferSdpRef.current));
        pendingOfferSdpRef.current = null;
      }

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

      sendSignal({
        type: "call.answer",
        target_user_id: current.peer.id,
        call_id: current.callId,
        sdp: answer,
      });

      setCallState((prev) => (prev ? { ...prev, status: "connected" } : prev));
      startDurationTimer();
    } catch (err) {
      sendSignal({
        type: "call.reject",
        target_user_id: current.peer.id,
        call_id: current.callId,
      });
      finishCall(err.message || "Microphone/Camera permission denied");
    }
  }, [createPeerConnection, finishCall, sendSignal, startDurationTimer, stopRing]);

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
        if (callStateRef.current) {
          sendSignal({
            type: "call.busy",
            target_user_id: data.from_user?.id,
            call_id: data.call_id,
          });
          return;
        }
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
        finishCall("Call declined");
        return;
      }

      if (type === "call.busy") {
        finishCall("User is busy");
        return;
      }

      if (type === "call.end") {
        finishCall("Call ended");
      }
    },
    [cleanupMedia, finishCall, onToast, sendSignal, soundEnabled, startDurationTimer, stopRing]
  );

  useEffect(() => {
    return () => {
      cleanupMedia();
    };
  }, [cleanupMedia]);

  return {
    callState,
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
