const mongoose = require('mongoose');

const studentSchema = new mongoose.Schema(
    {
        firstName: {
            type: String,
            required: true,
            trim: true,
        },
        lastName: {
            type: String,
            required: true,
            trim: true,
        },
        email: {
            type: String,
            trim: true,
            lowercase: true,
            default: null,
        },
        age: {
            type: Number,
            min: 1,
            max: 100,
            default: null,
        },
        grade: {
            type: String,
            trim: true,
            default: null,
        },
        schoolId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'School',
            required: true,
        },
        classroomId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Classroom',
            default: null,
        },
    },
    { timestamps: true }
);

module.exports = mongoose.model('Student', studentSchema);
