require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt   = require('bcrypt');
const User     = require('../models/User.model');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/school-management-system';

async function seed() {
    await mongoose.connect(MONGO_URI);

    const existing = await User.findOne({ role: 'superadmin' });
    if (existing) {
        console.log('Superadmin already exists:', existing.username);
        await mongoose.disconnect();
        process.exit(0);
    }

    const password = process.env.SUPERADMIN_PASSWORD || 'Admin@1234';
    const hashed   = await bcrypt.hash(password, 12);

    const superadmin = await User.create({
        username: 'superadmin',
        email:    'superadmin@school.com',
        password: hashed,
        role:     'superadmin',
        schoolId: null,
    });

    console.log('Superadmin created successfully');
    console.log('Username:', superadmin.username);
    console.log('Email:   ', superadmin.email);
    console.log('Password:', password);

    await mongoose.disconnect();
    process.exit(0);
}

seed().catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
});
