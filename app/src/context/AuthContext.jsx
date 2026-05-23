import { createContext, useState, useContext, useCallback, useEffect } from 'react';
import { roleFromToken } from '../utils/utils';
import { getSocket, SOCKET_ENABLED } from '../services/socket';

const AuthContext = createContext();

function readStoredAuth() {
    try {
        const stored = sessionStorage.getItem('auth');
        if (!stored) return null;
        const parsed = JSON.parse(stored);
        if (!parsed?.token) return null;
        const jwtRole = roleFromToken(parsed.token);
        // Stale sessions often omit `role` or have DB/user mismatch; JWT is authoritative for privileged UI.
        if ((jwtRole === 'admin' || jwtRole === 'sub_admin') && parsed.role !== jwtRole) {
            const next = { ...parsed, role: jwtRole };
            sessionStorage.setItem('auth', JSON.stringify(next));
            return next;
        }
        if (parsed.role == null && jwtRole) {
            const next = { ...parsed, role: jwtRole };
            sessionStorage.setItem('auth', JSON.stringify(next));
            return next;
        }
        return parsed;
    } catch {
        return null;
    }
}

export const AuthProvider = ({ children }) => {
    const [auth, setAuth] = useState(() => readStoredAuth());

    const syncAccountFromServer = useCallback(
        async (token) => {
            if (!token) return;
            try {
                const res = await fetch('/api/dashboard/summary', {
                    headers: { Authorization: `Bearer ${token}` },
                });
                if (res.status === 401) {
                    sessionStorage.removeItem('auth');
                    setAuth(null);
                    return;
                }
                const payload = await res.json().catch(() => null);
                if (!res.ok || !payload?.account) return;

                setAuth((prev) => {
                    if (!prev?.token || prev.token !== token) return prev;
                    const acc = payload.account;
                    const jwtRole = roleFromToken(token);
                    const dbRole = String(acc?.role || '').toLowerCase();
                    const prevRole = String(prev.role || '').toLowerCase();
                    const mergedRole =
                        jwtRole === 'admin' || prevRole === 'admin' || dbRole === 'admin'
                            ? 'admin'
                            : jwtRole === 'sub_admin' || prevRole === 'sub_admin' || dbRole === 'sub_admin'
                                ? 'sub_admin'
                                : dbRole || prevRole || jwtRole || 'user';
                    const next = {
                        ...prev,
                        id: acc.id ?? prev.id,
                        account_balance: acc.account_balance,
                        role: mergedRole,
                        user_email: acc.user_email ?? prev.user_email,
                        user_first_name: acc.user_first_name ?? prev.user_first_name,
                        user_last_name: acc.user_last_name ?? prev.user_last_name,
                    };
                    sessionStorage.setItem('auth', JSON.stringify(next));
                    return next;
                });
            } catch {
                /* ignore background sync */
            }
        },
        []
    );

    const signIn = (authData) => {
        const jwtRole = roleFromToken(authData?.token);
        const incomingRole = String(authData?.role || '').toLowerCase();
        const merged = {
            ...authData,
            role:
                incomingRole === 'admin' || jwtRole === 'admin'
                    ? 'admin'
                    : incomingRole === 'sub_admin' || jwtRole === 'sub_admin'
                        ? 'sub_admin'
                        : authData?.role ?? jwtRole ?? 'user',
        };
        sessionStorage.setItem('auth', JSON.stringify(merged));
        setAuth(merged);
    };

    const signOut = () => {
        sessionStorage.removeItem('auth');
        setAuth(null);
    };

    const getAuthHeaders = useCallback(
        () => (auth?.token ? { Authorization: `Bearer ${auth.token}` } : {}),
        [auth]
    );

    // One-time account sync after login/session restore.
    useEffect(() => {
        const token = auth?.token;
        if (!token) return undefined;
        syncAccountFromServer(token);
        return undefined;
    }, [auth?.token, syncAccountFromServer]);

    // Real-time account refresh from backend socket events.
    useEffect(() => {
        const token = auth?.token;
        if (!token || !SOCKET_ENABLED) return undefined;

        const socket = getSocket();
        if (!socket) return undefined;

        const handleChanged = () => {
            console.log('[socket] account sync triggered');
            syncAccountFromServer(token);
        };

        socket.on('users:changed', handleChanged);
        socket.on('dashboard:changed', handleChanged);
        socket.on('payment:changed', handleChanged);
        socket.on('ticket:changed', handleChanged);
        socket.on('vehicle:changed', handleChanged);

        if (navigator.onLine && !socket.connected) {
            socket.connect();
        }

        return () => {
            socket.off('users:changed', handleChanged);
            socket.off('dashboard:changed', handleChanged);
            socket.off('payment:changed', handleChanged);
            socket.off('ticket:changed', handleChanged);
            socket.off('vehicle:changed', handleChanged);
        };
    }, [auth?.token, syncAccountFromServer]);

    return (
        <AuthContext.Provider value={{ auth, signIn, signOut, getAuthHeaders }}>
            {children}
        </AuthContext.Provider>
    );
};

// eslint-disable-next-line react-refresh/only-export-components -- useAuth must live next to AuthContext
export const useAuth = () => useContext(AuthContext);
