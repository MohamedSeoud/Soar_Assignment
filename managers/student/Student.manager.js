const mongoose  = require('mongoose');
const Student   = require('../../models/Student.model');
const School    = require('../../models/School.model');
const Classroom = require('../../models/Classroom.model');

module.exports = class StudentManager {

    constructor({ config, managers }) {
        this.config      = config;
        this.managers    = managers;
        this.httpExposed = [
            'post=v1_createStudent',
            'get=v1_getStudent',
            'get=v1_getStudents',
            'put=v1_updateStudent',
            'delete=v1_deleteStudent',
            'put=v1_transferStudent',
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

    async v1_createStudent({ __longToken, firstName, lastName, email, age, grade, classroomId, schoolId, res }) {
        if (!this._requireSchoolAdmin(__longToken, res)) return { selfHandleResponse: true };

        const resolvedSchoolId = __longToken.role === 'school_admin' ? __longToken.schoolId : schoolId;
        if (!resolvedSchoolId || !mongoose.Types.ObjectId.isValid(resolvedSchoolId)) {
            this.managers.responseDispatcher.dispatch(res, {
                ok: false, code: 400, errors: 'valid schoolId is required',
            });
            return { selfHandleResponse: true };
        }

        if (!firstName || !lastName) {
            this.managers.responseDispatcher.dispatch(res, {
                ok: false, code: 400, errors: 'firstName and lastName are required',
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

        if (classroomId) {
            if (!mongoose.Types.ObjectId.isValid(classroomId)) {
                this.managers.responseDispatcher.dispatch(res, {
                    ok: false, code: 400, errors: 'invalid classroomId',
                });
                return { selfHandleResponse: true };
            }
            const classroomExists = await Classroom.findOne({ _id: classroomId, schoolId: resolvedSchoolId });
            if (!classroomExists) {
                this.managers.responseDispatcher.dispatch(res, {
                    ok: false, code: 404, errors: 'classroom not found in this school',
                });
                return { selfHandleResponse: true };
            }
        }

        const student = await Student.create({
            firstName,
            lastName,
            email: email || null,
            age: age || null,
            grade: grade || null,
            schoolId: resolvedSchoolId,
            classroomId: classroomId || null,
        });

        return { student };
    }

    async v1_getStudent({ __longToken, __query, res }) {
        if (!this._requireSchoolAdmin(__longToken, res)) return { selfHandleResponse: true };

        const { id } = __query;
        if (!id || !mongoose.Types.ObjectId.isValid(id)) {
            this.managers.responseDispatcher.dispatch(res, {
                ok: false, code: 400, errors: 'valid student id is required',
            });
            return { selfHandleResponse: true };
        }

        const filter = { _id: id };
        if (__longToken.role === 'school_admin') filter.schoolId = __longToken.schoolId;

        const student = await Student.findOne(filter)
            .populate('schoolId', 'name address')
            .populate('classroomId', 'name capacity');

        if (!student) {
            this.managers.responseDispatcher.dispatch(res, {
                ok: false, code: 404, errors: 'student not found',
            });
            return { selfHandleResponse: true };
        }

        return { student };
    }

    async v1_getStudents({ __longToken, __query, res }) {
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
        if (__query.classroomId) filter.classroomId = __query.classroomId;
        if (__query.grade)       filter.grade       = __query.grade;

        const [students, total] = await Promise.all([
            Student.find(filter)
                .populate('schoolId', 'name')
                .populate('classroomId', 'name')
                .skip(skip)
                .limit(limit)
                .sort({ createdAt: -1 }),
            Student.countDocuments(filter),
        ]);

        return { students, total, page, limit };
    }

    async v1_updateStudent({ __longToken, id, firstName, lastName, email, age, grade, classroomId, res }) {
        if (!this._requireSchoolAdmin(__longToken, res)) return { selfHandleResponse: true };

        if (!id || !mongoose.Types.ObjectId.isValid(id)) {
            this.managers.responseDispatcher.dispatch(res, {
                ok: false, code: 400, errors: 'valid student id is required',
            });
            return { selfHandleResponse: true };
        }

        const filter = { _id: id };
        if (__longToken.role === 'school_admin') filter.schoolId = __longToken.schoolId;

        if (classroomId && classroomId !== null) {
            if (!mongoose.Types.ObjectId.isValid(classroomId)) {
                this.managers.responseDispatcher.dispatch(res, {
                    ok: false, code: 400, errors: 'invalid classroomId',
                });
                return { selfHandleResponse: true };
            }

            const student = await Student.findOne(filter);
            if (!student) {
                this.managers.responseDispatcher.dispatch(res, {
                    ok: false, code: 404, errors: 'student not found',
                });
                return { selfHandleResponse: true };
            }

            const classroomExists = await Classroom.findOne({ _id: classroomId, schoolId: student.schoolId });
            if (!classroomExists) {
                this.managers.responseDispatcher.dispatch(res, {
                    ok: false, code: 404, errors: 'classroom not found in this school',
                });
                return { selfHandleResponse: true };
            }
        }

        const updates = {};
        if (firstName !== undefined)   updates.firstName   = firstName;
        if (lastName !== undefined)    updates.lastName    = lastName;
        if (email !== undefined)       updates.email       = email;
        if (age !== undefined)         updates.age         = age;
        if (grade !== undefined)       updates.grade       = grade;
        if (classroomId !== undefined) updates.classroomId = classroomId;

        const student = await Student.findOneAndUpdate(filter, updates, { returnDocument: 'after', runValidators: true });
        if (!student) {
            this.managers.responseDispatcher.dispatch(res, {
                ok: false, code: 404, errors: 'student not found',
            });
            return { selfHandleResponse: true };
        }

        return { student };
    }

    async v1_deleteStudent({ __longToken, __query, res }) {
        if (!this._requireSchoolAdmin(__longToken, res)) return { selfHandleResponse: true };

        const { id } = __query;
        if (!id || !mongoose.Types.ObjectId.isValid(id)) {
            this.managers.responseDispatcher.dispatch(res, {
                ok: false, code: 400, errors: 'valid student id is required',
            });
            return { selfHandleResponse: true };
        }

        const filter = { _id: id };
        if (__longToken.role === 'school_admin') filter.schoolId = __longToken.schoolId;

        const student = await Student.findOneAndDelete(filter);
        if (!student) {
            this.managers.responseDispatcher.dispatch(res, {
                ok: false, code: 404, errors: 'student not found',
            });
            return { selfHandleResponse: true };
        }

        return { message: 'student deleted successfully' };
    }

    async v1_transferStudent({ __longToken, studentId, schoolId, classroomId, res }) {
        if (!__longToken || __longToken.role !== 'superadmin') {
            this.managers.responseDispatcher.dispatch(res, {
                ok: false, code: 403, errors: 'only superadmin can transfer students between schools',
            });
            return { selfHandleResponse: true };
        }

        if (!studentId || !mongoose.Types.ObjectId.isValid(studentId)) {
            this.managers.responseDispatcher.dispatch(res, {
                ok: false, code: 400, errors: 'valid studentId is required',
            });
            return { selfHandleResponse: true };
        }

        if (!schoolId || !mongoose.Types.ObjectId.isValid(schoolId)) {
            this.managers.responseDispatcher.dispatch(res, {
                ok: false, code: 400, errors: 'valid schoolId is required',
            });
            return { selfHandleResponse: true };
        }

        const [student, targetSchool] = await Promise.all([
            Student.findById(studentId),
            School.findById(schoolId),
        ]);

        if (!student) {
            this.managers.responseDispatcher.dispatch(res, {
                ok: false, code: 404, errors: 'student not found',
            });
            return { selfHandleResponse: true };
        }

        if (!targetSchool) {
            this.managers.responseDispatcher.dispatch(res, {
                ok: false, code: 404, errors: 'target school not found',
            });
            return { selfHandleResponse: true };
        }

        const updates = { schoolId, classroomId: null };

        if (classroomId) {
            if (!mongoose.Types.ObjectId.isValid(classroomId)) {
                this.managers.responseDispatcher.dispatch(res, {
                    ok: false, code: 400, errors: 'invalid classroomId',
                });
                return { selfHandleResponse: true };
            }
            const classroomBelongsToSchool = await Classroom.findOne({ _id: classroomId, schoolId });
            if (!classroomBelongsToSchool) {
                this.managers.responseDispatcher.dispatch(res, {
                    ok: false, code: 400, errors: 'classroom does not belong to the target school',
                });
                return { selfHandleResponse: true };
            }
            updates.classroomId = classroomId;
        }

        const updatedStudent = await Student.findByIdAndUpdate(studentId, updates, { returnDocument: 'after' })
            .populate('schoolId', 'name address')
            .populate('classroomId', 'name');

        return { student: updatedStudent };
    }
}
