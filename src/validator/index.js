const fs = require('fs');
const path = require('path');
const logger = require("../utils/logger");

function initializeSchemas() {
    const schemaModels = ['user', 'order']; // Keep for reference, but we'll load dynamically
    const schemasDir = path.join(__dirname, '..', 'schemas');
    const allSchemas = {};

    try {
        // Read all files from schemas directory
        const files = fs.readdirSync(schemasDir);

        // Filter for .schema.js files
        const schemaFiles = files.filter(file => file.endsWith('.schema.js'));

        // Load each schema file
        for (const file of schemaFiles) {
            const schemaName = file.replace('.schema.js', '');
            const schemaPath = path.join(schemasDir, file);

            try {
                const schemaModule = require(schemaPath);
                Object.assign(allSchemas, schemaModule);
                console.log(`✓ Loaded schema: ${schemaName}`);
            } catch (error) {
                console.error(`❌ Failed to load schema ${schemaName}:`, error.message);
            }
        }

        console.log(`📋 Total schemas loaded: ${Object.keys(allSchemas).length}`);
        return allSchemas;
    } catch (error) {
        console.error('❌ Failed to read schemas directory:', error.message);
        return {};
    }
}

function initializeValidatorsAndSerializers(ajv, fastJson) {
    const schemas = initializeSchemas();
    const validators = {};
    const serializers = {};

    for (const [key, value] of Object.entries(schemas)) {
        ajv.addSchema(value); // Uses schema.$id internally
        if (!key.endsWith('Response')) {
            validators[key] = ajv.getSchema(key); // Compile and store using $id
            console.log(`Added ${key} as validator`)
        }
        else {
            const { $id, ...other } = value;
            const stringify = fastJson({ ...other })
            serializers[key] = stringify;
            console.log(`Added ${key} as serializer `)
        }
    }
    return { validators, serializers };
}

function associateSerializerAndValidator(app, ajv, fastJson) {

    const externalSchemas = []

    for (const schema of Object.values(initializeSchemas())) {
        app.addSchema(schema)
        externalSchemas.push(schema)
    }
    console.log('schemas defined....')

    app.setSerializerCompiler(({ schema, method, url, httpStatus, contentType }) => {
        return data => fastJson(schema, { schema: externalSchemas })(data)
    })
    app.setValidatorCompiler(({ schema, method, url, httpPart }) => {
        return ajv.compile(schema)
    })
}

module.exports = { initializeSchemas, initializeValidatorsAndSerializers, associateSerializerAndValidator }