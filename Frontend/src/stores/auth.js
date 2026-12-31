import { defineStore } from "pinia";
import { ref, computed } from "vue";
import { loginRequest, refreshRequest, logoutRequest, registerRequest } from "@/services/authService";

export const useAuthStore = defineStore("auth", () => {
    const token = ref(null);
    const user = ref(null);

    let refreshPromise = null;
    const isHydrated = ref(false);
    const isAuthenticated = computed(() => !!token.value);
    const isAdmin = computed(() => user.value?.role === "admin");

    async function register(username, email, password) {
        await registerRequest(username, email, password);
        return { success: true };
    }

    async function login(email, password) {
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
    }

    async function doRefresh() {
        const data = await refreshRequest();
        token.value = data.token;
        user.value = {
            id: data.userId,
            username: data.username,
            email: data.email,
            role: data.role,
        };
        return data.token;
    }

    async function refreshAccessToken() {
        if (!refreshPromise) {
            refreshPromise = doRefresh().finally(() => (refreshPromise = null));
        }
        return refreshPromise;
    }

    async function hydrate() {
        try {
            await refreshAccessToken();
            return { success: true };
        } catch {
            token.value = null;
            user.value = null;
        } finally {
            isHydrated.value = true;
        }
    }

    async function logout() {
        try {
            await logoutRequest();
        } catch (err) {
            console.error("[logout] backend revoke failed:", err.message);
        } finally {
            token.value = null;
            user.value = null;
        }
    }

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
