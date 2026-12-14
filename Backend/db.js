const mysql = require("mysql2");

const pool = mysql.createPool({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    foundRows: true,
});

async function testConnection() {
    (await pool.promise().getConnection()).release();
}

module.exports = {
    db: pool.promise(),
    testConnection,
};
