import { useEffect } from 'react';
import { auth } from './firebase';
import { useAppStore } from '../store/useAppStore';

export function useRealtime() {
  const authMode = useAppStore((s) => s.authMode);
  const activeOrgId = useAppStore((s) => s.activeOrgId);
  const refreshLiveWorkspace = useAppStore((s) => s.refreshLiveWorkspace);
  const setWsConnected = useAppStore((s) => s.setWsConnected);

  useEffect(() => {
    if (authMode !== 'live' || !activeOrgId) {
      setWsConnected(false);
      return;
    }

    let ws: WebSocket | null = null;
    let closed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = async () => {
      try {
        await auth.authStateReady();
        const user = auth.currentUser;
        if (!user || closed) return;
        const token = await user.getIdToken();
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        ws = new WebSocket(`${protocol}//${window.location.host}/ws`);

        ws.onopen = () => {
          ws?.send(
            JSON.stringify({
              type: 'subscribe',
              orgId: activeOrgId,
              token,
            })
          );
        };

        ws.onmessage = (event) => {
          try {
            const payload = JSON.parse(String(event.data)) as {
              type?: string;
              orgId?: string;
            };
            if (payload.type === 'subscribed') {
              setWsConnected(true);
            } else if (
              payload.type === 'workspace:updated' &&
              payload.orgId === activeOrgId
            ) {
              void refreshLiveWorkspace(activeOrgId);
            }
          } catch {
            // Ignore malformed socket frames
          }
        };

        ws.onclose = () => {
          setWsConnected(false);
          if (!closed) {
            reconnectTimer = setTimeout(() => {
              void connect();
            }, 3000);
          }
        };
      } catch {
        setWsConnected(false);
      }
    };

    void connect();

    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
      setWsConnected(false);
    };
  }, [authMode, activeOrgId, refreshLiveWorkspace, setWsConnected]);
}
