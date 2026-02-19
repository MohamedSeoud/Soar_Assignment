const mongoose = require('mongoose');

module.exports = ({ uri }) => {
    mongoose.connect(uri);

    mongoose.connection.on('connected', () => {
        console.log('MongoDB connected');
    });

    mongoose.connection.on('error', (err) => {
        console.error('MongoDB connection error:', err);
        process.exit(1);
    });

    mongoose.connection.on('disconnected', () => {
        console.log('MongoDB disconnected');
    });

    return mongoose.connection;
};
