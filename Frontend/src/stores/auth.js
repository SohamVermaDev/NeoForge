import { defineStore } from "pinia";
import { ref, computed } from "vue";
import { registerRequest, loginRequest, refreshRequest, logoutRequest } from "@/services/authService";

export const useAuthStore = defineStore("auth", () => {
    const token = ref(null);
    const user = ref(null);

    let refreshPromise = null;
    const isHydrated = ref(false);
    const isAuthenticated = computed(() => !!token.value);
    const isAdmin = computed(() => user.value?.role === "admin");

    const register = async (username, email, password) => {
        await registerRequest(username, email, password);
        return { success: true };
    };

    const login = async (email, password) => {
        try {
            const data = await loginRequest(email, password);
            token.value = data.token;
            user.value = {
                id: data.userId,
                username: data.username,
                email: data.email,
                role: data.role,
            };
            return { success: true };
        } catch (error) {
            throw error;
        }
    };

    const doRefresh = async () => {
        const data = await refreshRequest();
        token.value = data.token;
        user.value = {
            id: data.userId,
            username: data.username,
            email: data.email,
            role: data.role,
        };
        return data.token;
    };

    const refreshAccessToken = async () => {
        if (!refreshPromise) {
            refreshPromise = doRefresh().finally(() => (refreshPromise = null));
        }
        return refreshPromise;
    };

    const hydrate = async () => {
        try {
            await refreshAccessToken();
            return { success: true };
        } catch {
            token.value = null;
            user.value = null;
        } finally {
            isHydrated.value = true;
        }
    };

    const logout = async () => {
        try {
            await logoutRequest();
        } catch (err) {
            console.error("[logout] backend revoke failed:", err.message);
        } finally {
            token.value = null;
            user.value = null;
        }
    };

    return {
        token,
        user,
        isHydrated,
        isAuthenticated,
        isAdmin,
        register,
        login,
        hydrate,
        refreshAccessToken,
        logout,
    };
});
