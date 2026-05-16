const fastJson = require('fast-json-stringify');

const stringify = fastJson({
    type: 'object',
    properties: {
        email: { type: 'string', format: 'email' },
        id: { type: 'string', format: 'uuid' },
        age: { type: 'number' }
    }
})

const result = stringify({ name: 'myName', email: 'myEmailgmailcom', age: 3, id: 1 })

console.log(result)