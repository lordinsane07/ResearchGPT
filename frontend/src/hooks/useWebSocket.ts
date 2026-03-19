/**
 * ResearchGPT — useWebSocket Hook
 * Connects to backend WebSocket for real-time pipeline streaming.
 * Auto-reconnect with exponential backoff.
 *
 * FIXES applied:
 *   1. Handles the replayed:true state-replay message from index.ts so the
 *      frontend immediately catches up if it missed early broadcasts due to
 *      the race condition between pipeline start and WS handshake.
 *
 *   2. Reconnect loop now stops when session reaches complete/failed.
 *      Previously the hook kept reconnecting after session completion, which
 *      caused unnecessary errors in the console and wasted connections.
 *
 *   3. Added shouldReconnect ref so disconnect() reliably prevents reconnect
 *      even if close fires before the ref is set to 999.
 */

import { useEffect, useRef, useCallback, useState } from 'react';
import { useSessionStore } from '../store/sessionStore';
import type { AgentStep } from '../store/sessionStore';

interface WSMessage {
  session_id: string;
  status: string;
  type?: string;
  replayed?: boolean;
  steps?: Array<{
    agent: string;
    status: string;
    started_at?: number;
    completed_at?: number;
    error?: string;
    provider?: string;
  }>;
  research_plan?: unknown;
  documents?: unknown[];
  findings?: unknown[];
  insights?: unknown;
  outputs?: {
    literature_review?: string;
    research_gaps?: string[];
    comparative_analysis?: unknown;
    citation_matrix?: unknown;
  };
  duration_ms?: number;
  error?: string;
}

interface UseWebSocketOptions {
  sessionId: string;
  enabled?: boolean;
}

export function useWebSocket({ sessionId, enabled = true }: UseWebSocketOptions) {
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectAttemptRef = useRef(0);
  const shouldReconnectRef = useRef(true);
  const [isConnected, setIsConnected] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);

  const updateStep = useSessionStore((s) => s.updateStep);
  const setActiveProvider = useSessionStore((s) => s.setActiveProvider);
  const setStreaming = useSessionStore((s) => s.setStreaming);
  const setSession = useSessionStore((s) => s.setSession);

  const updateSessionStatus = useCallback((status: string) => {
    const store = useSessionStore.getState();
    if (store.currentSession) {
      setSession({ ...store.currentSession, status });
    }
  }, [setSession]);

  const handleMessage = useCallback((event: MessageEvent) => {
    try {
      const data: WSMessage = JSON.parse(event.data);

      // Ignore the initial "connected" handshake message
      if (data.type === 'connected') return;

      if (data.error) {
        setLastError(data.error);
        // Still update status on error messages so the UI shows "failed"
        if (data.status) updateSessionStatus(data.status);
        return;
      }

      // Update each agent step
      if (data.steps) {
        for (const step of data.steps) {
          updateStep(step.agent.charAt(0).toUpperCase() + step.agent.slice(1), {
            status: step.status as AgentStep['status'],
            startedAt: step.started_at ? step.started_at * 1000 : undefined,
            completedAt: step.completed_at ? step.completed_at * 1000 : undefined,
            error: step.error,
            provider: step.provider,
          });

          if (step.status === 'running' && step.provider) {
            setActiveProvider(step.provider);
          }
        }
      }

      setStreaming(data.status === 'running');

      // FIX 1: Handle replayed state from the server's on-connect catchup.
      // This fires when the WS connects after the pipeline has already started
      // (or finished), so the UI immediately reflects the real current state.
      if (data.status === 'complete' || data.status === 'failed') {
        updateSessionStatus(data.status);

        // FIX 2: Stop reconnecting once the session is terminal.
        // No point staying connected — the pipeline is done.
        shouldReconnectRef.current = false;
      }

      reconnectAttemptRef.current = 0;
    } catch (err) {
      console.error('[WS] Failed to parse message:', err);
    }
  }, [updateStep, setActiveProvider, setStreaming, updateSessionStatus]);

  const connect = useCallback(() => {
    if (!enabled || !sessionId || !shouldReconnectRef.current) return;

    // Don't open a second connection if one is already open or connecting
    if (
      wsRef.current &&
      (wsRef.current.readyState === WebSocket.OPEN ||
        wsRef.current.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    const wsBase = import.meta.env.VITE_WS_URL || 'ws://localhost:3001';
    const wsUrl = `${wsBase}/api/research/${sessionId}/stream`;

    try {
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setIsConnected(true);
        setLastError(null);
        reconnectAttemptRef.current = 0;
        console.log(`[WS] Connected for session: ${sessionId}`);
      };

      ws.onmessage = handleMessage;

      ws.onerror = (event) => {
        console.error('[WS] Error:', event);
        setLastError('WebSocket connection error');
      };

      ws.onclose = (event) => {
        setIsConnected(false);
        setStreaming(false);
        console.log(`[WS] Disconnected (code=${event.code})`);

        // FIX 2 cont: only reconnect if the session is still in progress
        if (shouldReconnectRef.current && reconnectAttemptRef.current < 5) {
          const delay = Math.min(1000 * 2 ** reconnectAttemptRef.current, 16000);
          reconnectAttemptRef.current += 1;
          console.log(`[WS] Reconnecting in ${delay}ms (attempt ${reconnectAttemptRef.current})`);
          setTimeout(connect, delay);
        }
      };
    } catch (err) {
      console.error('[WS] Failed to create connection:', err);
    }
  }, [enabled, sessionId, handleMessage, setStreaming]);

  useEffect(() => {
    shouldReconnectRef.current = true;
    // 500ms delay so the backend session is fully registered before we connect
    const timer = setTimeout(connect, 500);

    return () => {
      clearTimeout(timer);
      shouldReconnectRef.current = false;
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [connect]);

  const disconnect = useCallback(() => {
    shouldReconnectRef.current = false;
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
  }, []);

  return { isConnected, lastError, disconnect };
}
