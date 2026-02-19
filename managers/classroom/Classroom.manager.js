const mongoose  = require('mongoose');
const Classroom = require('../../models/Classroom.model');
const School    = require('../../models/School.model');

module.exports = class ClassroomManager {

    constructor({ config, managers }) {
        this.config      = config;
        this.managers    = managers;
        this.httpExposed = [
            'post=v1_createClassroom',
            'get=v1_getClassroom',
            'get=v1_getClassrooms',
            'put=v1_updateClassroom',
            'delete=v1_deleteClassroom',
        ];
    }

    _requireSchoolAdmin(longToken, res) {
        if (!longToken || !['superadmin', 'school_admin'].includes(longToken.role)) {
            this.managers.responseDispatcher.dispatch(res, {
                ok: false, code: 403, errors: 'forbidden',
            });
            return false;
        }
        return true;
    }

    _resolveSchoolId(longToken, bodySchoolId) {
        if (longToken.role === 'superadmin') return bodySchoolId || null;
        return longToken.schoolId;
    }

    async v1_createClassroom({ __longToken, name, capacity, resources, schoolId, res }) {
        if (!this._requireSchoolAdmin(__longToken, res)) return { selfHandleResponse: true };

        const resolvedSchoolId = this._resolveSchoolId(__longToken, schoolId);
        if (!resolvedSchoolId || !mongoose.Types.ObjectId.isValid(resolvedSchoolId)) {
            this.managers.responseDispatcher.dispatch(res, {
                ok: false, code: 400, errors: 'valid schoolId is required',
            });
            return { selfHandleResponse: true };
        }

        if (!name || !capacity) {
            this.managers.responseDispatcher.dispatch(res, {
                ok: false, code: 400, errors: 'name and capacity are required',
            });
            return { selfHandleResponse: true };
        }

        if (typeof capacity !== 'number' || capacity < 1) {
            this.managers.responseDispatcher.dispatch(res, {
                ok: false, code: 400, errors: 'capacity must be a positive number',
            });
            return { selfHandleResponse: true };
        }

        const schoolExists = await School.findById(resolvedSchoolId);
        if (!schoolExists) {
            this.managers.responseDispatcher.dispatch(res, {
                ok: false, code: 404, errors: 'school not found',
            });
            return { selfHandleResponse: true };
        }

        const classroom = await Classroom.create({
            name,
            capacity,
            resources: Array.isArray(resources) ? resources : [],
            schoolId: resolvedSchoolId,
        });

        return { classroom };
    }

    async v1_getClassroom({ __longToken, __query, res }) {
        if (!this._requireSchoolAdmin(__longToken, res)) return { selfHandleResponse: true };

        const { id } = __query;
        if (!id || !mongoose.Types.ObjectId.isValid(id)) {
            this.managers.responseDispatcher.dispatch(res, {
                ok: false, code: 400, errors: 'valid classroom id is required',
            });
            return { selfHandleResponse: true };
        }

        const filter = { _id: id };
        if (__longToken.role === 'school_admin') filter.schoolId = __longToken.schoolId;

        const classroom = await Classroom.findOne(filter).populate('schoolId', 'name address');
        if (!classroom) {
            this.managers.responseDispatcher.dispatch(res, {
                ok: false, code: 404, errors: 'classroom not found',
            });
            return { selfHandleResponse: true };
        }

        return { classroom };
    }

    async v1_getClassrooms({ __longToken, __query, res }) {
        if (!this._requireSchoolAdmin(__longToken, res)) return { selfHandleResponse: true };

        const page  = parseInt(__query.page) || 1;
        const limit = parseInt(__query.limit) || 20;
        const skip  = (page - 1) * limit;

        const filter = {};
        if (__longToken.role === 'school_admin') {
            filter.schoolId = __longToken.schoolId;
        } else if (__query.schoolId) {
            filter.schoolId = __query.schoolId;
        }

        const [classrooms, total] = await Promise.all([
            Classroom.find(filter).populate('schoolId', 'name').skip(skip).limit(limit).sort({ createdAt: -1 }),
            Classroom.countDocuments(filter),
        ]);

        return { classrooms, total, page, limit };
    }

    async v1_updateClassroom({ __longToken, id, name, capacity, resources, res }) {
        if (!this._requireSchoolAdmin(__longToken, res)) return { selfHandleResponse: true };

        if (!id || !mongoose.Types.ObjectId.isValid(id)) {
            this.managers.responseDispatcher.dispatch(res, {
                ok: false, code: 400, errors: 'valid classroom id is required',
            });
            return { selfHandleResponse: true };
        }

        const filter = { _id: id };
        if (__longToken.role === 'school_admin') filter.schoolId = __longToken.schoolId;

        const updates = {};
        if (name !== undefined)      updates.name      = name;
        if (capacity !== undefined)  updates.capacity  = capacity;
        if (resources !== undefined) updates.resources = resources;

        const classroom = await Classroom.findOneAndUpdate(filter, updates, { returnDocument: 'after', runValidators: true });
        if (!classroom) {
            this.managers.responseDispatcher.dispatch(res, {
                ok: false, code: 404, errors: 'classroom not found',
            });
            return { selfHandleResponse: true };
        }

        return { classroom };
    }

    async v1_deleteClassroom({ __longToken, __query, res }) {
        if (!this._requireSchoolAdmin(__longToken, res)) return { selfHandleResponse: true };

        const { id } = __query;
        if (!id || !mongoose.Types.ObjectId.isValid(id)) {
            this.managers.responseDispatcher.dispatch(res, {
                ok: false, code: 400, errors: 'valid classroom id is required',
            });
            return { selfHandleResponse: true };
        }

        const filter = { _id: id };
        if (__longToken.role === 'school_admin') filter.schoolId = __longToken.schoolId;

        const classroom = await Classroom.findOneAndDelete(filter);
        if (!classroom) {
            this.managers.responseDispatcher.dispatch(res, {
                ok: false, code: 404, errors: 'classroom not found',
            });
            return { selfHandleResponse: true };
        }

        return { message: 'classroom deleted successfully' };
    }
}
