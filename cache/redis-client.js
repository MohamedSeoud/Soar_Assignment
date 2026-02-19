const Redis     = require('ioredis');
const RedisMock = require('ioredis-mock');

const createClient = ({ prefix, url }) => {
    console.log({ prefix, url });

    if (process.env.MOCK_REDIS === 'true') {
        console.warn(`[Cache] Using in-memory Redis mock — data will not persist across restarts`);
        return new RedisMock({ keyPrefix: prefix + ':' });
    }

    const redis = new Redis(url, {
        keyPrefix:   prefix + ':',
        retryStrategy: (times) => {
            if (times > 3) return null;
            return Math.min(times * 200, 1000);
        },
        maxRetriesPerRequest:  3,
        enableOfflineQueue:    false,
        lazyConnect:           false,
    });

    redis.on('error', (err) => {
        console.error(`[Cache] Redis error: ${err.message}`);
    });

    redis.on('ready', () => {
        console.log(`[Cache] Redis connected at ${url}`);
    });

    return redis;
};

exports.createClient = createClient;
