const BASE = "/api/auth";

const safeParseJson = async (res) => {
    const text = await res.text();
    if (!text) {
        return null;
    }
    try {
        return JSON.parse(text);
    } catch {
        return { message: text };
    }
};

export const login = async ({ user_email, user_password }) => {
    try {
        const res = await fetch(`${BASE}/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ user_email, user_password }),
        });
        const data = await safeParseJson(res);
        return {
            ok: res.ok,
            status: res.status,
            data: data || { message: res.ok ? "Login successful." : "Login failed." },
        };
    } catch {
        return {
            ok: false,
            status: 0,
            data: { message: "Cannot reach server. Make sure backend is running on port 3000." },
        };
    }
};

export const register = async ({ user_email, user_password, user_first_name, user_last_name, user_phone }) => {
    try {
        const res = await fetch(`${BASE}/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ user_email, user_password, user_first_name, user_last_name, user_phone })
        });
        const data = await safeParseJson(res);
        return {
            ok: res.ok,
            status: res.status,
            data: data || { message: res.ok ? "Registration successful." : "Registration failed." },
        };
    } catch {
        return {
            ok: false,
            status: 0,
            data: { message: "Cannot reach server. Make sure backend is running on port 3000." },
        };
    }
};
