require("dotenv").config();

const requiredEnv = [
    "SERVER_PORT",
    "JWT_SECRET",
    "DB_HOST",
    "DB_PORT",
    "DB_USER",
    "DB_PASSWORD",
    "DB_NAME",
];

const missingEnv = requiredEnv.filter((key) => process.env[key] === undefined);

if (missingEnv.length > 0) {
    console.error(`Missing environment variables: ${missingEnv.join(", ")}`);
    process.exit(1);
}

if (
    !process.env.SERVER_PORT?.trim() ||
    !Number.isInteger(Number(process.env.SERVER_PORT)) ||
    Number(process.env.SERVER_PORT) < 0
) {
    console.error(
        `SERVER_PORT must be a valid non-negative integer. Current value: ${process.env.SERVER_PORT}`
    );
    process.exit(1);
}

if (process.env.JWT_SECRET.length < 16) {
    console.error("JWT_SECRET must be at least 16 characters long.");
    process.exit(1);
}

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const { rateLimit } = require("express-rate-limit");
const authRoutes = require("./routes/auth");
const gameRoutes = require("./routes/games");

const { testConnection } = require("./db");

const app = express();
app.set("etag", false);
app.use(helmet());
const port = process.env.SERVER_PORT;

const limiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    limit: 50,

    handler: (_req, res) => {
        res.status(429).json({ code: "too_many_requests" });
    },
});

app.use(express.json());
app.use(cookieParser());

app.use(
    cors({
        origin: true,
        credentials: true,
    })
);

app.use("/auth", limiter, authRoutes);
app.use("/api", (_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
});
app.use("/api/games", gameRoutes);
app.get("/", (_req, res) => {
    res.send("<h1>CAN BE /GET!</h1>");
});

async function startServer() {
    try {
        console.log("Testing database connection...");
        await testConnection();
        console.log("Database connection safe and verified.");

        app.listen(port, () => {
            console.log(`NeoForge Backend listening on port ${port}`);
        });
    } catch (error) {
        console.error("Database connection failed during startup!");
        console.error(error.message);

        process.exit(1);
    }
}

startServer();
