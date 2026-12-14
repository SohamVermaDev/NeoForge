const express = require("express");
const { db } = require("../db");
const router = express.Router();

const validateAdminToken = require("../middleware/authTokenValidation");
const validateGamesData = require("../middleware/validateGamesData");

router.post("/", validateAdminToken, validateGamesData, async (req, res) => {
    const { title, developer, genre, price, platforms, stock, rating } =
        req.body;

    const adminId = req.user.userId;

    try {
        const [result] = await db.query(
            `INSERT INTO games 
            (title, developer, genre, price, platforms, rating, stock, created_by, updated_by) 
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                title,
                developer,
                genre,
                price,
                JSON.stringify(platforms),
                rating || null,
                stock,
                adminId,
                adminId,
            ]
        );

        return res
            .status(201)
            .json({ id: result.insertId, code: "game_created" });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ code: "failed_to_create_game" });
    }
});

router.get("/", validateAdminToken, async (_req, res) => {
    try {
        const [games] = await db.query(
            "SELECT * FROM games WHERE deleted_at IS NULL"
        );

        const formattedGames = games.map((game) => ({
            ...game,
            price: parseFloat(game.price),
            rating: parseFloat(game.rating),
            platforms: JSON.parse(game.platforms || "[]"),
        }));

        return res.status(200).json({ formattedGames });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ code: "failed_to_fetch_games" });
    }
});

router.patch(
    "/:id",
    validateAdminToken,
    validateGamesData,
    async (req, res) => {
        const { id } = req.params;
        const { title, developer, genre, price, platforms, stock, rating } =
            req.body;
        const adminId = req.user.userId;

        try {
            const [result] = await db.query(
                `UPDATE games
            SET title = ?, developer = ?, genre = ?, price = ?, platforms = ?, rating = ?, stock = ?, updated_by = ?
            WHERE id = ? AND deleted_at IS NULL`,
                [
                    title,
                    developer,
                    genre,
                    price,
                    JSON.stringify(platforms),
                    rating ?? null,
                    stock,
                    adminId,
                    id,
                ]
            );

            if (result.affectedRows === 0) {
                return res.status(404).json({ code: "game_not_found" });
            }

            return res
                .status(200)
                .json({ code: "game_updated", id: Number(id) });
        } catch (err) {
            console.error(err);
            return res.status(500).json({ code: "failed_to_update_game" });
        }
    }
);

module.exports = router;
