const env = process.env;

module.exports = {
  host: env.EZCALL_DB_HOST ?? "localhost",
  user: env.EZCALL_DB_USER ?? "root",
  password: env.EZCALL_DB_PASS ?? "t4p7qAoynGBWuB4EGc9Bpphnl",
  port: env.EZCALL_DB_PORT ?? 33306,
};
