const validateGamesData = (req, res, next) => {
    const { title, developer, genre, price, platforms, rating, stock } =
        req.body;

    if (!title) {
        return res.status(400).json({ code: "title_required" });
    }
    if (typeof title !== "string") {
        return res.status(400).json({ code: "invalid_title" });
    }

    if (!developer) {
        return res.status(400).json({ code: "developer_required" });
    }
    if (typeof developer !== "string") {
        return res.status(400).json({ code: "invalid_developer" });
    }

    if (!genre) {
        return res.status(400).json({ code: "genre_required" });
    }
    if (typeof genre !== "string") {
        return res.status(400).json({ code: "invalid_genre" });
    }

    if (price === undefined || price === null) {
        return res.status(400).json({ code: "price_required" });
    }
    if (typeof price !== "number" || price < 0) {
        return res.status(422).json({ code: "invalid_price" });
    }

    if (!platforms) {
        return res.status(400).json({ code: "platforms_required" });
    }
    if (!Array.isArray(platforms)) {
        return res.status(400).json({ code: "invalid_platforms" });
    }
    if (platforms.length === 0) {
        return res.status(422).json({ code: "empty_platforms" });
    }

    if (rating !== undefined && rating !== null) {
        if (typeof rating !== "number" || rating < 0 || rating > 10) {
            return res.status(422).json({ code: "invalid_rating" });
        }
    }

    if (stock === undefined || stock === null) {
        return res.status(400).json({ code: "stock_required" });
    }
    if (typeof stock !== "number" || stock < 0) {
        return res.status(422).json({ code: "invalid_stock" });
    }

    next();
};

module.exports = validateGamesData;
