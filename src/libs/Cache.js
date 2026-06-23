const Redis = require('ioredis');
const RedisConfig = require('../config/redis');
const log = require('../helpers/logger');

const redisOptions = {
  scheme: 'tcp', // Redis server protocol
  port: RedisConfig.port,
  host: RedisConfig.host,
  username: RedisConfig.username,
  password: RedisConfig.password,
  retryStrategy(retries) {
    log.warn(`Tentativa de reconexão #${retries}...`);
    // Tempo de espera entre reconexões (em milissegundos)
    const delay = Math.min(retries * 1000, 300000); // Incrementa o tempo de espera até um máximo de 5 minutos (300000 ms)
    return delay;
  },
};

/**
 * Represents a cache object that interacts with Redis.
 */
class Cache {
  config = redisOptions;
  client = null;

  constructor() {
    this.connect();
  }

  /**
   * Connects to the Redis server.
   * @returns {Promise<void>} A promise that resolves when the Redis client is connected.
   * @throws {string} If the Redis client is not connected.
   */
  async connect() {
    return new Promise((resolve, reject) => {
      if (this.client) return resolve();
      this.client = new Redis(this.config);
      this.client
        .on('connect', () => {
          log.debug('Cache connected at ', this.config.host);
        })
        .on('ready', () => {
          log.debug('Cache ready');
          resolve();
        })
        .on('error', reject)
        .on('close', reject)
        .on('reconnecting', () => {
          log.warn('Cache reconnecting');
        })
        .on('maxRetriesPerRequest', () => {
          log.warn('maxRetriesPerRequest????');
        })
        .on('end', () => {
          log.info('Cache end');
        });
    });
  }

  /**
   * Sets a key-value pair in Redis.
   *
   * @param {string} key - The key to set.
   * @param {any} value - The value to set.
   * @returns {Promise<void>} A promise that resolves when the key-value pair is set successfully.
   * @throws {string} If the Redis client is not connected.
   */
  async set(key, value) {
    return new Promise((resolve, reject) => {
      if (!this.client) return reject('Redis client not connected');
      this.client.set(key, value).then(resolve).catch(reject);
    });
  }

  /**
   * Sets the value of a key with an expiration time in Redis.
   *
   * @param {string} key - The key to set.
   * @param {string} value - The value to set.
   * @param {number} expiration - The expiration time in seconds.
   * @returns {Promise<void>} A promise that resolves when the operation is complete.
   * @throws {string} If the Redis client is not connected.
   */
  async setex(key, value, expiration) {
    return new Promise((resolve, reject) => {
      if (!this.client) return reject('Redis client not connected');
      this.client.set(key, value, 'EX', expiration).then(resolve).catch(reject);
    });
  }

  /**
   * Retrieves a value from Redis based on the provided key.
   * @param {string} value - The key to retrieve the value for.
   * @returns {Promise<any>} A promise that resolves with the retrieved value.
   * @throws {string} If the Redis client is not connected.
   */
  async get(value) {
    return new Promise((resolve, reject) => {
      if (!this.client) return reject('Redis client not connected');
      this.client
        .get(value)
        .then((data) => resolve(JSON.parse(data)))
        .catch((error) => reject(error));
    });
  }

  /**
   * Retrieves a raw value from Redis based on the provided key.
   * @param {string} value - The key to retrieve the value for.
   * @returns {Promise<any>} A promise that resolves with the retrieved value.
   */
  async getRaw(value) {
    return new Promise((resolve, reject) => {
      if (!this.client) return reject('Redis client not connected');
      this.client
        .get(value)
        .then((data) => resolve(data))
        .catch((error) => reject(error));
    });
  }

  /**
   * Retrieves all keys matching the specified pattern from Redis.
   * @param {string} key - The pattern to match against Redis keys.
   * @returns {Promise<Array<string>>} - A promise that resolves to an array of matching keys.
   * @throws {string} - Throws an error if the Redis client is not connected.
   */
  async keys(key) {
    return new Promise((resolve, reject) => {
      if (!this.client) return reject('Redis client not connected');
      this.client.keys(key).then(resolve).catch(reject);
    });
  }

  /**
   * Retrieves the data keys that match the specified pattern from Redis.
   * @param {string} pattern - The pattern to match the data keys against.
   * @returns {Promise<Array<string>>} A promise that resolves to an array of data keys.
   * @throws {string} If the Redis client is not connected.
   */
  async dataKeysIndex(pattern) {
    return new Promise((resolve, reject) => {
      if (!this.client) return reject('Redis client not connected');
      this.client
        .keys(pattern)
        .then(async (keys) => {
          const data = [];

          for (const key of keys) {
            const newKey = key.substring(key.lastIndexOf(':') + 1);
            data.push(newKey);
          }

          resolve(data);
        })
        .catch(reject);
    });
  }

  /**
   * Retrieves data from Redis based on a given pattern.
   * @param {string} pattern - The pattern to match Redis keys.
   * @returns {Promise<Array>} A promise that resolves to an array of data retrieved from Redis.
   * @throws {string} Throws an error if the Redis client is not connected or if there is an error retrieving data.
   */
  async dataKeys(pattern) {
    return new Promise((resolve, reject) => {
      if (!this.client) return reject('Redis client not connected');
      this.client
        .keys(pattern)
        .then(async (keys) => {
          const data = [];
          for (const key of keys) {
            try {
              const value = await this.client.get(key);
              data.push(JSON.parse(value));
            } catch (error) {
              reject(error);
            }
          }
          resolve(data);
        })
        .catch(reject);
    });
  }

  /*
   * Retrieves data from Redis based on a given pattern.
   * @param {string}
   * @returns {Promise<Array>} A promise that resolves to an array of data retrieved from Redis.
   * @throws {string} Throws an error if the Redis client is not connected or if there is an error retrieving data.
   */
  async delete(key) {
    return new Promise((resolve, reject) => {
      if (!this.client) return reject('Redis client not connected');
      this.client.del(key).then(resolve).catch(reject);
    });
  }

  /**
   * Disconnects the client.
   */
  disconnect() {
    if (this.client) {
      this.client.disconnect();
    }
  }

  /**
   * Publishes a message to a channel.
   * @param {string} channel - The channel to publish the message to.
   * @param {string} message - The message to publish.
   */
  publish(channel, message) {
    this.client.publish(channel, message);
  }
}

module.exports = new Cache();
