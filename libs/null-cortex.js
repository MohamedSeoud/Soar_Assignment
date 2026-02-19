const EventEmitter = require('events');

module.exports = class NullCortex extends EventEmitter {
    constructor() {
        super();
        console.warn('[Cortex] Running in no-op mode — inter-service messaging disabled');
    }
    sub()   {}
    pub()   { return Promise.resolve(); }
    AsyncEmitter() {}
};
