const bcrypt = require('bcrypt');
const User   = require('../../models/User.model');

module.exports = class UserManager {

    constructor({ config, managers }) {
        this.config      = config;
        this.managers    = managers;
        this.httpExposed = ['post=v1_login', 'post=v1_createAdmin'];
    }

    async v1_login({ username, password, res }) {
        if (!username || !password) {
            this.managers.responseDispatcher.dispatch(res, {
                ok: false, code: 400, errors: 'username and password are required',
            });
            return { selfHandleResponse: true };
        }

        const user = await User.findOne({ username: username.toLowerCase() });
        if (!user) {
            this.managers.responseDispatcher.dispatch(res, {
                ok: false, code: 401, errors: 'invalid credentials',
            });
            return { selfHandleResponse: true };
        }

        const passwordMatch = await bcrypt.compare(password, user.password);
        if (!passwordMatch) {
            this.managers.responseDispatcher.dispatch(res, {
                ok: false, code: 401, errors: 'invalid credentials',
            });
            return { selfHandleResponse: true };
        }

        const token = this.managers.token.genLongToken({
            userId: user._id.toString(),
            userKey: user.username,
            role: user.role,
            schoolId: user.schoolId ? user.schoolId.toString() : null,
        });

        return {
            token,
            user: {
                id: user._id,
                username: user.username,
                email: user.email,
                role: user.role,
                schoolId: user.schoolId,
            },
        };
    }

    async v1_createAdmin({ __longToken, username, email, password, schoolId, res }) {
        if (!__longToken || __longToken.role !== 'superadmin') {
            this.managers.responseDispatcher.dispatch(res, {
                ok: false, code: 403, errors: 'forbidden',
            });
            return { selfHandleResponse: true };
        }

        if (!username || !email || !password || !schoolId) {
            this.managers.responseDispatcher.dispatch(res, {
                ok: false, code: 400, errors: 'username, email, password, and schoolId are required',
            });
            return { selfHandleResponse: true };
        }

        const existing = await User.findOne({ $or: [{ username: username.toLowerCase() }, { email: email.toLowerCase() }] });
        if (existing) {
            this.managers.responseDispatcher.dispatch(res, {
                ok: false, code: 409, errors: 'username or email already in use',
            });
            return { selfHandleResponse: true };
        }

        const hashed = await bcrypt.hash(password, 12);
        const admin  = await User.create({
            username: username.toLowerCase(),
            email: email.toLowerCase(),
            password: hashed,
            role: 'school_admin',
            schoolId,
        });

        return {
            user: {
                id: admin._id,
                username: admin.username,
                email: admin.email,
                role: admin.role,
                schoolId: admin.schoolId,
            },
        };
    }
}
