const jwt        = require('jsonwebtoken');
const { nanoid } = require('nanoid');
const md5        = require('md5');

module.exports = class TokenManager {

    constructor({ config }) {
        this.config             = config;
        this.longTokenExpiresIn = '3y';
        this.shortTokenExpiresIn = '1y';
        this.httpExposed        = ['v1_createShortToken'];
    }

    genLongToken({ userId, userKey, role, schoolId }) {
        return jwt.sign(
            { userId, userKey, role, schoolId: schoolId || null },
            this.config.dotEnv.LONG_TOKEN_SECRET,
            { expiresIn: this.longTokenExpiresIn }
        );
    }

    genShortToken({ userId, userKey, sessionId, deviceId, role, schoolId }) {
        return jwt.sign(
            { userId, userKey, sessionId, deviceId, role, schoolId: schoolId || null },
            this.config.dotEnv.SHORT_TOKEN_SECRET,
            { expiresIn: this.shortTokenExpiresIn }
        );
    }

    _verifyToken({ token, secret }) {
        let decoded = null;
        try {
            decoded = jwt.verify(token, secret);
        } catch (err) {
            console.log('Token verification failed:', err.message);
        }
        return decoded;
    }

    verifyLongToken({ token }) {
        return this._verifyToken({ token, secret: this.config.dotEnv.LONG_TOKEN_SECRET });
    }

    verifyShortToken({ token }) {
        return this._verifyToken({ token, secret: this.config.dotEnv.SHORT_TOKEN_SECRET });
    }

    v1_createShortToken({ __longToken, __device }) {
        if (!__longToken) return { errors: 'unauthorized' };

        const shortToken = this.genShortToken({
            userId: __longToken.userId,
            userKey: __longToken.userKey,
            role: __longToken.role,
            schoolId: __longToken.schoolId,
            sessionId: nanoid(),
            deviceId: md5(JSON.stringify(__device)),
        });

        return { shortToken };
    }
}
