const express = require("express");
const bcrypt = require("bcrypt");
const crypto = require("node:crypto");
const jwt = require("jsonwebtoken");
const JWT_SECRET = process.env.JWT_SECRET;
const DUMMY_HASH =
    "$2b$10$CwTycUXWue0Thq9StjUM0uJ8r6Fh5Q1Z5e1Z5e1Z5e1Z5e1Z5e1Z5e";
const { db } = require("../db");
const validateAuthInput = require("../middleware/authValidation");
const router = express.Router();

const generateRefreshToken = () => crypto.randomBytes(32).toString("hex");

const hashToken = (token) => {
    return crypto.createHash("sha256").update(token).digest("hex");
};

router.post(
    "/register",
    validateAuthInput({ requireUsername: true }),
    async (req, res) => {
        const { username, email, password } = req.body;

        try {
            const [existingUsers] = await db.query(
                "SELECT 1 FROM users WHERE username = ? OR email = ? LIMIT 1",
                [username, email]
            );

            if (existingUsers.length > 0) {
                return res
                    .status(409)
                    .json({ code: "unable_to_create_account" });
            }

            const hashedPassword = await bcrypt.hash(password, 10);

            const [result] = await db.query(
                "INSERT INTO users (username, password, email, role) VALUES (?, ?, ?, ?)",
                [username, hashedPassword, email, "user"]
            );

            res.status(201).json({
                code: "account_created",
                id: result.insertId,
                user: { username, email },
            });
        } catch (err) {
            if (err.code === "ER_DUP_ENTRY") {
                return res
                    .status(409)
                    .json({ code: "unable_to_create_account" });
            }

            console.error(err);
            res.status(500).json({ code: "failed_to_register_user" });
        }
    }
);

router.post("/login", validateAuthInput(), async (req, res) => {
    const { email, password } = req.body;
    try {
        await db.query("DELETE FROM refresh_tokens WHERE expires_at < NOW()");

        const [rows] = await db.query(
            "SELECT id, username, password, email, role FROM users WHERE email = ? LIMIT 1",
            [email]
        );
        const user = rows[0];
        const passwordMatch = await bcrypt.compare(
            password,
            user ? user.password : DUMMY_HASH
        );

        if (!user || !passwordMatch) {
            return res.status(401).json({ code: "invalid_credentials" });
        }

        const raw = generateRefreshToken();
        const hashed = hashToken(raw);
        const familyId = crypto.randomUUID();

        const [_result] = await db.query(
            "INSERT INTO refresh_tokens (user_id, token_hash, family_id, expires_at) VALUES (?, ?, ?, NOW() + INTERVAL 7 DAY)",
            [user.id, hashed, familyId]
        );

        res.cookie("refreshToken", raw, {
            httpOnly: true,
            sameSite: "lax",
            path: "/auth",
            maxAge: 7 * 24 * 60 * 60 * 1000,
            secure: false,
        });

        const token = jwt.sign(
            {
                userId: user.id,
                username: user.username,
                email: user.email,
                role: user.role,
            },
            JWT_SECRET,
            { expiresIn: "15m" }
        );

        res.status(200).json({
            code: "login_successful",
            token: token,
            userId: user.id,
            username: user.username,
            email: user.email,
            role: user.role,
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ code: "failed_to_login" });
    }
});

router.post("/refresh", async (req, res) => {
    const rawToken = req.cookies.refreshToken;

    const rejectRefresh = () => {
        res.clearCookie("refreshToken", { path: "/auth" });
        return res.status(401).json({ code: "invalid_refresh_token" });
    };

    try {
        if (!rawToken) {
            return res.status(401).json({ code: "missing_refresh_token" });
        }

        const hashed = hashToken(rawToken);

        const [tokenRows] = await db.query(
            "SELECT id, user_id, family_id, expires_at, revoked_at FROM refresh_tokens WHERE token_hash = ? LIMIT 1",
            [hashed]
        );

        if (!tokenRows.length) {
            return rejectRefresh();
        }

        const tokenRow = tokenRows[0];

        if (new Date(tokenRow.expires_at) < new Date()) {
            return rejectRefresh();
        }

        if (tokenRow.revoked_at !== null) {
            const [_revocationResult] = await db.query(
                "UPDATE refresh_tokens SET revoked_at = NOW() WHERE family_id = ? AND revoked_at IS NULL",
                [tokenRow.family_id]
            );

            return rejectRefresh();
        }

        const newRaw = generateRefreshToken();
        const newHashed = hashToken(newRaw);

        const [issueResult] = await db.query(
            "INSERT INTO refresh_tokens (user_id, token_hash, family_id, expires_at) VALUES (?, ?, ?, NOW() + INTERVAL 7 DAY)",
            [tokenRow.user_id, newHashed, tokenRow.family_id]
        );

        const [rotationResult] = await db.query(
            "UPDATE refresh_tokens SET revoked_at = NOW(), replaced_by = ? WHERE id = ? AND revoked_at IS NULL",
            [issueResult.insertId, tokenRow.id]
        );

        if (rotationResult.affectedRows === 0) {
            const [_revocationResult] = await db.query(
                "UPDATE refresh_tokens SET revoked_at = NOW() WHERE family_id = ? AND revoked_at IS NULL",
                [tokenRow.family_id]
            );

            return rejectRefresh();
        }

        const [userRows] = await db.query(
            "SELECT id, username, password, email, role FROM users WHERE id = ? LIMIT 1",
            [tokenRow.user_id]
        );

        if (!userRows.length) {
            return rejectRefresh();
        }

        const user = userRows[0];

        res.cookie("refreshToken", newRaw, {
            httpOnly: true,
            sameSite: "lax",
            path: "/auth",
            maxAge: 7 * 24 * 60 * 60 * 1000,
            secure: false,
        });

        const token = jwt.sign(
            {
                userId: user.id,
                username: user.username,
                email: user.email,
                role: user.role,
            },
            JWT_SECRET,
            { expiresIn: "15m" }
        );

        res.status(200).json({
            code: "refresh_successful",
            token: token,
            userId: user.id,
            username: user.username,
            email: user.email,
            role: user.role,
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ code: "failed_to_refresh_tokens" });
    }
});

router.post("/logout", async (req, res) => {
    const respondLoggedOut = () => {
        res.clearCookie("refreshToken", { path: "/auth" });
        return res.status(200).json({ code: "logout_successful" });
    };

    try {
        const refreshToken = req.cookies.refreshToken;

        if (!refreshToken) {
            return respondLoggedOut();
        }

        const hashed = hashToken(refreshToken);

        const [_revocationResult] = await db.query(
            "UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = ? AND revoked_at IS NULL",
            [hashed]
        );

        return respondLoggedOut();
    } catch (err) {
        console.error(err);
        res.status(500).json({ code: "failed_to_logout" });
    }
});

module.exports = router;
