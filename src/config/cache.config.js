const Redis = require('ioredis');
const { logger } = require('../utils/logger');

let redis = null;
let isClusterMode = false;

const initializeCache = async () => {
  try {
    const nodes = process.env.REDIS_CLUSTER_NODES?.split(',') || ['localhost:6379'];
    isClusterMode = nodes.length > 1;

    if (isClusterMode) {
      // Redis Cluster configuration
      redis = new Redis.Cluster(
        nodes.map(node => {
          const [host, port] = node.split(':');
          return { host, port: parseInt(port) };
        }),
        {
          redisOptions: {
            password: process.env.REDIS_PASSWORD,
            connectTimeout: 10000,
            maxRetriesPerRequest: 3,
          },
          clusterRetryStrategy: (times) => {
            const delay = Math.min(times * 50, 2000);
            return delay;
          },
          enableOfflineQueue: true,
        }
      );
      logger.info('✅ Redis cluster connected');
    } else {
      // Single Redis client configuration
      const [host, port] = nodes[0].split(':');
      redis = new Redis({
        host,
        port: parseInt(port),
        password: process.env.REDIS_PASSWORD,
        connectTimeout: 10000,
        retryStrategy: (times) => {
          const delay = Math.min(times * 50, 2000);
          return delay;
        },
        enableOfflineQueue: true,
      });
      logger.info('✅ Redis client connected');
    }

    // Handle connection events
    redis.on('error', (err) => {
      logger.error(`Redis ${isClusterMode ? 'cluster' : 'client'} error:`, err);
    });

    redis.on('connect', () => {
      logger.info(`Redis ${isClusterMode ? 'cluster' : 'client'} reconnected`);
    });

  } catch (error) {
    logger.error('❌ Cache initialization failed:', error);
    throw error;
  }
};

const getRedis = () => redis;
const prefix = process.env.REDIS_PREFIX || 'default';

const cache = {
  async get(key) {
    try {
      const value = await redis.get(`${prefix}:${key}`);
      return value ? JSON.parse(value) : null;
    } catch (error) {
      logger.error(`Cache get error for key ${key}`, error);
      return null;
    }
  },

  async set(key, value, ttl = 3600) {
    try {
      const serialized = JSON.stringify(value);
      if (ttl) {
        await redis.set(`${prefix}:${key}`, serialized, 'EX', ttl);
      } else {
        await redis.set(`${prefix}:${key}`, serialized);
      }
      return true;
    } catch (error) {
      logger.error(`Cache set error for key ${key}`, error);
      return false;
    }
  },

  async delete(key) {
    try {
      await redis.del(`${prefix}:${key}`);
      return true;
    } catch (error) {
      logger.error(`Cache delete error for key ${key}`, error);
      return false;
    }
  },

  async addStream(fieldKey, key, value) {
    try {
      await redis.xadd(`${prefix}:${fieldKey}`, "*", key, value)
      return true;
    } catch (error) {
      logger.error(`Add stream error for key ${fieldKey}:` + error);
      return false;
    }
  },

  async getStream(fieldKey, from = '-', to = '+') {
    try {
      return await redis.xrange(`${prefix}:${fieldKey}`, from, to);
    } catch (error) {
      logger.error(`Get stream error for key ${fieldKey}` + error);
      return null;
    }
  },

  async setHash(fieldKey, value, ttl = 900) {
    try {
      await redis.hset(`${prefix}:${fieldKey}`, value);
      await redis.expire(`${prefix}:${fieldKey}`, ttl);
      return true
    } catch (error) {
      logger.error(`Cannot set hash for key ${fieldKey}:` + error);
      return null;
    }
  },

  async getHash(fieldKey, value) {
    try {
      return value ? await redis.hget(`${prefix}:${fieldKey}`, value) : await redis.hgetall(`${prefix}:${fieldKey}`);
    } catch (error) {
      logger.error(`Cannot get hash for key ${fieldKey}:` + error);
      return null;
    }
  },

  async incrementHash(fieldKey, valueKey, incrementValue) {
    try {
      await redis.hincrby(`${prefix}:${fieldKey}`, valueKey, incrementValue);
      return true
    } catch (error) {
      logger.error(`Cannot increment hash for key ${fieldKey}:` + error);
      return null;
    }
  },

  async addSet(key, values, ttl = 3600) {
    logger.info('cache.config: Add set started')
    const cacheKey = `${prefix}:${key}`
    try {
      await redis.multi()
        .sadd(cacheKey, ...values)   // add array values
        .expire(cacheKey, ttl) // reset expiry
        .exec();
      logger.info('cache.config: Add set ended')
      return true
    } catch (error) {
      logger.error(`Cannot add set for key ${key}:` + error);
      return null;

    }
  },

  async getSet(key) {
    const cacheKey = `${prefix}:${key}`;
    logger.info('cache.config: getSet started ' + key)
    try {
      logger.info('cache.config: getSet ended')
      return await redis.smembers(cacheKey);
    } catch (error) {
      logger.error(`Cannot get set for key ${key}:` + error);
      return null;
    }
  },

  async intersectSet(keys) {
    const cacheKeys = keys.map(key => `${prefix}:${key}`)
    if (!Array.isArray(keys) || keys.length < 2) {
      logger.error('Intersecting requires at least two keys to compare')
      return null;
    }
    logger.info('cache.config: IntersectSet started')
    try {
      const common = await redis.sinter(...cacheKeys);
      logger.info('cache.config: IntersectSet ended')
      return common;
    } catch (error) {
      logger.error('Failed to intersect the sets ' + keys.join(', '))
      return null;
    }
  },

  async diffSet(keys) {

    logger.info("cache.config: diffSet function started")
    if (!Array.isArray(keys) || keys.length < 2) {
      logger.error('diffSet requires at least two keys to compare')
      return null;
    }

    const cacheKeys = keys.map(key => `${prefix}:${key}`)
    try {
      const diff = await redis.sdiff(...cacheKeys);
      logger.info("cache.config: diffSet function ended")
      return diff;
    } catch (error) {
      logger.error(`Failed to take the difference of sets ${key1} ${key2}`)
      return null
    }

  },

  async replaceSetSafe(key, values, ttlSeconds) {
    logger.info('cache.config: replaceSetSafe started')
    const tempKey = `${prefix}:${key}:temp:${Date.now()}`;

    const tx = redis.multi();
    if (values.length > 0) {
      tx.sadd(tempKey, ...values);
    }
    else logger.warn('No values provided to replaceSetSafe, creating empty set');

    if (ttlSeconds) {
      tx.expire(tempKey, ttlSeconds);
    }
    else logger.warn('No TTL provided to replaceSetSafe, not setting expiration');

    tx.rename(tempKey, prefix + ':' + key); // overwrite atomically
    await tx.exec();
    logger.info('cache.config: replaceSetSafe ended')
  },

  async deletePattern(pattern) {
    try {
      if (isClusterMode) {
        // In cluster mode, use keys command (ioredis handles cluster key distribution)
        const keys = [];
        const nodes = redis.nodes('master');
        for (const node of nodes) {
          const nodeKeys = await node.keys(`${prefix}:${pattern}`);
          keys.push(...nodeKeys);
        }
        if (keys.length > 0) {
          await redis.del(keys);
        }
      } else {
        // In single instance, use SCAN to avoid blocking
        let cursor = '0';
        do {
          const reply = await redis.scan(cursor, 'MATCH', `${prefix}:${pattern}`, 'COUNT', 100);
          cursor = reply[0];
          const foundKeys = reply[1];
          if (foundKeys.length > 0) {
            await redis.del(foundKeys);
          }
        } while (cursor !== '0');
      }
      return true;
    } catch (error) {
      logger.error(`Cache delete pattern error for ${pattern}:`, error);
      return false;
    }
  },

  async flush() {
    try {
      await redis.flushall();
      return true;
    } catch (error) {
      logger.error('Cache flush error:', error);
      return false;
    }
  },

  async changeExpiry(key, ttl) {
    try {
      await redis.expire(`${prefix}:${key}`, ttl);
      return true;
    } catch (error) {
      logger.error(`Cache change expiry error for key ${key}`, error);
      return false;
    }
  }
};


// Graceful shutdown function for Redis connections

const closeRedis = async () => {
  try {
    if (!redis) {
      logger.info('✅ No Redis connection to close');
      return true;
    }

    logger.info('🔄 Closing Redis connection...');

    if (isClusterMode) {
      // Redis Cluster - close all nodes
      const masters = redis.nodes('master') || [];
      const replicas = redis.nodes('replica') || [];
      const allNodes = [...masters, ...replicas];

      const closePromises = allNodes.map(node => {
        return new Promise((resolve) => {
          node.disconnect();
          resolve();
        });
      });

      await Promise.allSettled(closePromises);
      logger.info('✅ Redis cluster connections closed');
    } else {
      // Single Redis instance
      await redis.quit(); // Use quit() for graceful shutdown
      logger.info('✅ Redis client connection closed');
    }

    return true;
  } catch (error) {
    logger.error('❌ Error closing Redis connection:', error);
    return false;
  }
};


module.exports = {
  initializeCache,
  getRedis,
  closeRedis,
  cache,
};