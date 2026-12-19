import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';
import { api } from '../services/api';

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const { user } = useAuth();
  const [socket, setSocket] = useState(null);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const socketRef = useRef(null);

  const refreshUnreadMessages = useCallback(async () => {
    if (!user || !['Admin', 'Staff'].includes(user.role)) {
      setUnreadMessages(0);
      return;
    }
    try {
      const data = await api.get('/messages/unread-count');
      setUnreadMessages(data?.unreadCount ?? 0);
    } catch (_err) {
      // silent
    }
  }, [user]);

  useEffect(() => {
    const token = localStorage.getItem('spd_token');
    if (!user || !token) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
        setSocket(null);
      }
      setUnreadMessages(0);
      return;
    }

    const s = io('/', {
      auth: { token },
      transports: ['websocket', 'polling'],
    });
    socketRef.current = s;
    setSocket(s);

    const syncUnread = () => refreshUnreadMessages();
    s.on('connect', syncUnread);
    s.on('unread:sync', syncUnread);
    s.on('message:new', syncUnread);
    s.on('message:read', syncUnread);

    refreshUnreadMessages();

    return () => {
      s.emit('chat:inactive');
      s.disconnect();
      socketRef.current = null;
      setSocket(null);
    };
  }, [user, refreshUnreadMessages]);

  const emitChatActive = useCallback((threadId) => {
    if (socketRef.current && threadId) {
      socketRef.current.emit('chat:active', { threadId });
    }
  }, []);

  const emitChatInactive = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.emit('chat:inactive');
    }
  }, []);

  return (
    <SocketContext.Provider
      value={{
        socket,
        unreadMessages,
        refreshUnreadMessages,
        emitChatActive,
        emitChatInactive,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  return useContext(SocketContext);
}
