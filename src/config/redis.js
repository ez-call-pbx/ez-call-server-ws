const env = process.env;

module.exports = {
  port: env.REDIS_PORT ?? 6379,
  host: env.REDIS_HOST ?? 'localhost',
  username: env.REDIS_USER ?? 'default',
  password: env.REDIS_PASS ?? 't4p7qAoynGBWuB4EGc9Bpphnl',
};
