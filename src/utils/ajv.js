const Ajv  = require("ajv");
const addFormats = require("ajv-formats");
const ajvErrors = require("ajv-errors");
const ajvKeywords = require("ajv-keywords");

const ajv = new Ajv({
    allErrors: true,
    $data: true,
    strict: false,
    // coerceTypes: true is required for Fastify to accept query-string values
    // (which arrive as strings) against integer/number schema types.
    // This is safe because Fastify only coerces on incoming request data, not
    // on arbitrary user-supplied JSON bodies.
    coerceTypes: true,
    code: { source: true }
});


addFormats(ajv);
ajvErrors(ajv)
ajvKeywords(ajv, ["transform"]);

module.exports = ajv;