import { useEffect } from 'react';
import { useDispatch } from 'react-redux';
import {
  browserOffline,
  browserOnline,
  markDashboardSync,
  markPaymentsSync,
  markTicketsSync,
  markUsersSync,
  markVehiclesSync,
  socketConnected,
  socketDisconnected,
} from '../store/slices/dashboardSlice';
import { getSocket, SOCKET_ENABLED } from '../services/socket';
import { useAuth } from '../context/AuthContext';

const RealtimeSync = () => {
  const dispatch = useDispatch();
  const { auth } = useAuth();
  const authToken = auth?.token || null;

  useEffect(() => {
    if (!authToken) {
      return undefined;
    }

    if (!SOCKET_ENABLED) {
      dispatch(browserOnline());
      dispatch(socketDisconnected());
      return undefined;
    }

    const socket = getSocket();
    if (!socket) return undefined;

    const handleConnect = () => {
      console.log('[socket] connected', { id: socket.id });
      dispatch(browserOnline());
      dispatch(socketConnected());
    };
    const handleDisconnect = (reason) => {
      console.log('[socket] disconnected', { reason });
      dispatch(socketDisconnected());
    };
    const handleDashboardChanged = (payload) => {
      console.log('[socket] dashboard:changed', payload ?? null);
      dispatch(markDashboardSync());
    };
    const handleUsersChanged = (payload) => {
      console.log('[socket] users:changed', payload ?? null);
      dispatch(markUsersSync());
    };
    const handleVehiclesChanged = (payload) => {
      console.log('[socket] vehicle:changed', payload ?? null);
      dispatch(markVehiclesSync());
    };
    const handleTicketsChanged = (payload) => {
      console.log('[socket] ticket:changed', payload ?? null);
      dispatch(markTicketsSync());
    };
    const handlePaymentsChanged = (payload) => {
      console.log('[socket] payment:changed', payload ?? null);
      dispatch(markPaymentsSync());
    };
    const handleBrowserOnline = () => {
      dispatch(browserOnline());
      socket.connect();
    };
    const handleBrowserOffline = () => dispatch(browserOffline());

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('dashboard:changed', handleDashboardChanged);
    socket.on('users:changed', handleUsersChanged);
    socket.on('vehicle:changed', handleVehiclesChanged);
    socket.on('ticket:changed', handleTicketsChanged);
    socket.on('payment:changed', handlePaymentsChanged);
    window.addEventListener('online', handleBrowserOnline);
    window.addEventListener('offline', handleBrowserOffline);

    if (navigator.onLine) {
      dispatch(browserOnline());
      console.log('[socket] connecting...');
      socket.connect();
    } else {
      dispatch(browserOffline());
    }

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('dashboard:changed', handleDashboardChanged);
      socket.off('users:changed', handleUsersChanged);
      socket.off('vehicle:changed', handleVehiclesChanged);
      socket.off('ticket:changed', handleTicketsChanged);
      socket.off('payment:changed', handlePaymentsChanged);
      window.removeEventListener('online', handleBrowserOnline);
      window.removeEventListener('offline', handleBrowserOffline);
      socket.disconnect();
      dispatch(socketDisconnected());
    };
  }, [authToken, dispatch]);

  return null;
};

export default RealtimeSync;
