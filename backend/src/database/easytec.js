import sql from "mssql";

export async function openEasyTec() {
    const config = {
        server: process.env.SQL_SERVER,
        port: Number(process.env.SQL_PORT || 57557),
        database: process.env.SQL_DATABASE,
        user: process.env.SQL_USER,
        password: process.env.SQL_PASSWORD,

        options: {
            encrypt: process.env.SQL_ENCRYPT === "true",
            trustServerCertificate:
                process.env.SQL_TRUST_CERT === "true",
            appName: "KH-CRM EasyTec Reader"
        },

        connectionTimeout: 10000,
        requestTimeout: 60000,

        pool: {
            max: 1,
            min: 0,
            idleTimeoutMillis: 10000
        }
    };

    if (
        !config.server ||
        !config.database ||
        !config.user ||
        !config.password
    ) {
        throw new Error(
            "EasyTec-Verbindung nicht konfiguriert"
        );
    }

    return new sql.ConnectionPool(config).connect();
}
