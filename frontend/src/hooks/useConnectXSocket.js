import { useEffect, useRef, useState, useCallback } from "react";
import { resolveWsUrl } from "../lib/api";

export function useConnectXSocket(token, onEvent) {
  const wsRef = useRef(null);
  const onEventRef = useRef(onEvent);
  const [status, setStatus] = useState("disconnected");
  const reconnectTimerRef = useRef(null);
  const pingTimerRef = useRef(null);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  const send = useCallback((payload) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }, []);

  useEffect(() => {
    if (!token) {
      setStatus("disconnected");
      return undefined;
    }

    let stopped = false;

    const connect = () => {
      if (stopped) return;
      setStatus("connecting");
      const socket = new WebSocket(resolveWsUrl(token));
      wsRef.current = socket;

      socket.onopen = () => {
        if (stopped) return;
        setStatus("connected");
        if (pingTimerRef.current) clearInterval(pingTimerRef.current);
        pingTimerRef.current = setInterval(() => {
          if (socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ type: "ping" }));
          }
        }, 25000);
      };

      socket.onmessage = (evt) => {
        try {
          const data = JSON.parse(evt.data);
          if (data.type !== "pong") {
            onEventRef.current?.(data);
          }
        } catch {
          // ignore malformed payload
        }
      };

      socket.onclose = (evt) => {
        if (pingTimerRef.current) clearInterval(pingTimerRef.current);
        if (stopped) return;
        setStatus("disconnected");
        if (evt.code !== 4001) {
          reconnectTimerRef.current = setTimeout(connect, 1200);
        }
      };

      socket.onerror = () => {
        socket.close();
      };
    };

    const ensureConnected = () => {
      if (stopped) return;
      if (!wsRef.current || wsRef.current.readyState === WebSocket.CLOSED) {
        if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
        connect();
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") ensureConnected();
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", ensureConnected);
    window.addEventListener("focus", ensureConnected);

    connect();

    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", ensureConnected);
      window.removeEventListener("focus", ensureConnected);
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (pingTimerRef.current) clearInterval(pingTimerRef.current);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [token]);

  return { send, status };
}
