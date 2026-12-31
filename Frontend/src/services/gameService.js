import { apiClient } from "./apiClient";

export const createGameRequest = async (gameData) => {
    const data = await apiClient("/api/games", {
        method: "POST",
        body: JSON.stringify(gameData),
    });
    return data.id;
};

export const fetchGamesRequest = async () => {
    const data = await apiClient("/api/games");
    return data.formattedGames;
};

export const updateGameRequest = async (id, gameData) => {
    const data = await apiClient(`/api/games/${id}`, {
        method: "PATCH",
        body: JSON.stringify(gameData),
    });
    return data.id;
};
