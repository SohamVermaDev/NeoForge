const API_BASE = import.meta.env.VITE_API_BASE_URL;

export const createGameRequest = async (token, gameData) => {
    const response = await fetch(`${API_BASE}/api/games`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(gameData),
    });

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.code || `Creating game failed (${response.status})`);
    }

    return await response.json();
};

export const fetchGamesRequest = async (token) => {
    const response = await fetch(`${API_BASE}/api/games`, {
        method: "GET",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
        },
    });

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.code || `Fetching games failed (${response.status})`);
    }

    const data = await response.json();
    return data.formattedGames;
};

export const updateGameRequest = async (token, id, gameData) => {
    const response = await fetch(`${API_BASE}/api/games/${id}`, {
        method: "PATCH",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(gameData),
    });

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.code || `Updating game failed (${response.status})`);
    }

    const data = await response.json();
    return data.id;
};