import { useAuthStore } from "@/stores/auth";
import router from "@/router";

const API_BASE = import.meta.env.VITE_API_BASE_URL;

export const apiClient = async (path, options = {}) => {
    const authStore = useAuthStore();

    const makeRequest = (token) => {
        return fetch(`${API_BASE}${path}`, {
            ...options,
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
                ...options.headers,
            },
        });
    };

    let response = await makeRequest(authStore.token);

    if (response.status === 401) {
        try {
            const newToken = await authStore.refreshAccessToken();
            response = await makeRequest(newToken);
        } catch {
            await authStore.logout();
            router.push("/login");
            throw new Error("session_expired");
        }

        if (response.status === 401) {
            await authStore.logout();
            router.push("/login");
            throw new Error("session_expired");
        }
    }

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.code || `Request failed (${response.status})`);
    }

    return await response.json();
};
