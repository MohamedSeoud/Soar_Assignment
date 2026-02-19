const http       = require('http');
const express    = require('express');
const cors       = require('cors');
const helmet     = require('helmet');
const rateLimit  = require('express-rate-limit');
const app        = express();

module.exports = class UserServer {

    constructor({ config, managers }) {
        this.config  = config;
        this.userApi = managers.userApi;
    }

    use(args) {
        app.use(args);
    }

    run() {
        app.use(helmet());
        app.use(cors({ origin: process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',') : '*' }));
        app.use(express.json({ limit: '10mb' }));
        app.use(express.urlencoded({ extended: true, limit: '10mb' }));
        app.use('/static', express.static('public'));

        const globalLimiter = rateLimit({
            windowMs: 15 * 60 * 1000,
            max: 100,
            standardHeaders: true,
            legacyHeaders: false,
            message: { ok: false, errors: 'too many requests, please try again later' },
        });

        const authLimiter = rateLimit({
            windowMs: 15 * 60 * 1000,
            max: 20,
            standardHeaders: true,
            legacyHeaders: false,
            message: { ok: false, errors: 'too many login attempts, please try again later' },
        });

        app.use('/api', globalLimiter);
        app.use('/api/user/v1_login', authLimiter);

        app.all('/api/:moduleName/:fnName', this.userApi.mw);

        app.use((err, req, res, next) => {
            console.error(err.stack);
            res.status(500).send({ ok: false, errors: 'internal server error' });
        });

        const server = http.createServer(app);
        server.listen(this.config.dotEnv.USER_PORT, () => {
            console.log(`${(this.config.dotEnv.SERVICE_NAME).toUpperCase()} running on port: ${this.config.dotEnv.USER_PORT}`);
        });
    }
}
