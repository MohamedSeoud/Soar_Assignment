const mongoose = require('mongoose');
const School   = require('../../models/School.model');

module.exports = class SchoolManager {

    constructor({ config, managers }) {
        this.config      = config;
        this.managers    = managers;
        this.httpExposed = [
            'post=v1_createSchool',
            'get=v1_getSchool',
            'get=v1_getSchools',
            'put=v1_updateSchool',
            'delete=v1_deleteSchool',
        ];
    }

    _requireSuperadmin(longToken, res) {
        if (!longToken || longToken.role !== 'superadmin') {
            this.managers.responseDispatcher.dispatch(res, {
                ok: false, code: 403, errors: 'forbidden',
            });
            return false;
        }
        return true;
    }

    async v1_createSchool({ __longToken, name, address, phone, email, res }) {
        if (!this._requireSuperadmin(__longToken, res)) return { selfHandleResponse: true };

        if (!name || !address) {
            this.managers.responseDispatcher.dispatch(res, {
                ok: false, code: 400, errors: 'name and address are required',
            });
            return { selfHandleResponse: true };
        }

        const school = await School.create({ name, address, phone: phone || null, email: email || null });
        return { school };
    }

    async v1_getSchool({ __longToken, __query, res }) {
        if (!this._requireSuperadmin(__longToken, res)) return { selfHandleResponse: true };

        const { id } = __query;
        if (!id || !mongoose.Types.ObjectId.isValid(id)) {
            this.managers.responseDispatcher.dispatch(res, {
                ok: false, code: 400, errors: 'valid school id is required',
            });
            return { selfHandleResponse: true };
        }

        const school = await School.findById(id).populate('adminId', 'username email');
        if (!school) {
            this.managers.responseDispatcher.dispatch(res, {
                ok: false, code: 404, errors: 'school not found',
            });
            return { selfHandleResponse: true };
        }

        return { school };
    }

    async v1_getSchools({ __longToken, __query, res }) {
        if (!this._requireSuperadmin(__longToken, res)) return { selfHandleResponse: true };

        const page  = parseInt(__query.page) || 1;
        const limit = parseInt(__query.limit) || 20;
        const skip  = (page - 1) * limit;

        const [schools, total] = await Promise.all([
            School.find().populate('adminId', 'username email').skip(skip).limit(limit).sort({ createdAt: -1 }),
            School.countDocuments(),
        ]);

        return { schools, total, page, limit };
    }

    async v1_updateSchool({ __longToken, id, name, address, phone, email, isActive, res }) {
        if (!this._requireSuperadmin(__longToken, res)) return { selfHandleResponse: true };

        if (!id || !mongoose.Types.ObjectId.isValid(id)) {
            this.managers.responseDispatcher.dispatch(res, {
                ok: false, code: 400, errors: 'valid school id is required',
            });
            return { selfHandleResponse: true };
        }

        const updates = {};
        if (name !== undefined)     updates.name     = name;
        if (address !== undefined)  updates.address  = address;
        if (phone !== undefined)    updates.phone    = phone;
        if (email !== undefined)    updates.email    = email;
        if (isActive !== undefined) updates.isActive = isActive;

        const school = await School.findByIdAndUpdate(id, updates, { returnDocument: 'after', runValidators: true });
        if (!school) {
            this.managers.responseDispatcher.dispatch(res, {
                ok: false, code: 404, errors: 'school not found',
            });
            return { selfHandleResponse: true };
        }

        return { school };
    }

    async v1_deleteSchool({ __longToken, __query, res }) {
        if (!this._requireSuperadmin(__longToken, res)) return { selfHandleResponse: true };

        const { id } = __query;
        if (!id || !mongoose.Types.ObjectId.isValid(id)) {
            this.managers.responseDispatcher.dispatch(res, {
                ok: false, code: 400, errors: 'valid school id is required',
            });
            return { selfHandleResponse: true };
        }

        const school = await School.findByIdAndDelete(id);
        if (!school) {
            this.managers.responseDispatcher.dispatch(res, {
                ok: false, code: 404, errors: 'school not found',
            });
            return { selfHandleResponse: true };
        }

        return { message: 'school deleted successfully' };
    }
}
