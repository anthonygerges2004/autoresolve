/**
 * Client-side helpers (JWT decode for UI, admin detection).
 * Decode is not verified here; API enforces auth. JWT payload matches API `signAuthToken`: `{ id, role, email }`.
 */

/** Decode JWT payload (no signature verification). */
export function decodeJwtPayload(token) {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length < 2) return null;
    try {
        const base64Url = parts[1];
        const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
        const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
        const json = decodeURIComponent(
            atob(padded)
                .split('')
                .map((c) => `%${`00${c.charCodeAt(0).toString(16)}`.slice(-2)}`)
                .join(''),
        );
        return JSON.parse(json);
    } catch {
        return null;
    }
}

/** @returns {'admin' | 'sub_admin' | 'user' | null} */
export function roleFromToken(token) {
    const p = decodeJwtPayload(token);
    if (!p || typeof p !== 'object') return null;
    if (p.role == null || p.role === '') return null;
    const r = String(p.role)
        .toLowerCase()
        .replace(/[\s-]+/g, '_');
    if (r === 'admin') return 'admin';
    if (r === 'sub_admin') return 'sub_admin';
    return 'user';
}

/**
 * True if the session is admin or sub_admin (matches API `isPrivilegedRole`).
 * Used for staff-only UI (vehicle admin tools, tickets, etc.).
 */
export function isAdminRole(auth) {
    if (!auth) return false;
    const storedRole = String(auth.role || '').toLowerCase();
    if (storedRole === 'admin' || storedRole === 'sub_admin') return true;
    const tokenRole = roleFromToken(auth.token);
    return tokenRole === 'admin' || tokenRole === 'sub_admin';
}

/** Alias for `isAdminRole` — clearer name for admin + sub_admin. */
export function isPrivilegedRole(auth) {
    return isAdminRole(auth);
}
