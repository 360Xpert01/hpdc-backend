const fastify = require('fastify');
const cors = require('@fastify/cors');
const cookie = require('@fastify/cookie');
const helmet = require('@fastify/helmet');
const jwt = require('@fastify/jwt');
const rateLimit = require('@fastify/rate-limit');
const swagger = require('@fastify/swagger');
const swaggerUi = require('@fastify/swagger-ui');
const { Server } = require('socket.io');
const { createAdapter } = require('@socket.io/redis-adapter');

const { logger } = require('./utils/logger');
const { authHook } = require('./hooks/auth.hook');
const { errorHook } = require('./hooks/error.hook');
const { loggingHook, contextHook, performanceHook, onSendHook } = require('./hooks/logging.hook');
const { healthRoutes } = require('./monitoring/health');
const { metricsPlugin } = require('./monitoring/prometheus');
const { associateSerializerAndValidator } = require('./validator/index');
const { default: fastifyMultipart } = require('@fastify/multipart');


const createApp = async (container) => {
  const app = fastify({
    loggerInstance: logger,
    trustProxy: true,
    requestIdHeader: 'x-request-id',
    requestIdLogLabel: 'requestId',
    disableRequestLogging: false,
    bodyLimit: 10485760, // 10MB
  });

  // Decorate with custom logger for compatibility with existing code
  app.decorate('customLogger', logger);

  // CORS_ORIGIN is mandatory — refusing to default to '*' which would open
  // the API to any origin. The check in server.js fires before createApp()
  // is called, so this is a belt-and-suspenders guard for direct invocations.
  const corsOrigin = process.env.CORS_ORIGIN;
  if (!corsOrigin) {
    throw new Error('CORS_ORIGIN env var is required (refusing to default to "*")');
  }

  // Register plugins
  await app.register(cors, {
    origin: corsOrigin,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    credentials: true,
  });

  // Register cookie plugin before JWT so request.cookies is populated for any
  // cookie-aware code (auth_token / refresh_token reading in controllers).
  // We reuse JWT_SECRET as the cookie secret unless COOKIE_SECRET is explicitly set.
  await app.register(cookie, {
    secret: process.env.COOKIE_SECRET || process.env.JWT_SECRET,
    parseOptions: {},
  });

  await app.register(helmet, {
    contentSecurityPolicy: false,
  });

  await app.register(jwt, {
    secret: process.env.JWT_SECRET,
  });

  await app.register(rateLimit, {
    max: 100,
    timeWindow: '1 minute',
  });

  // Register multipart plugin for file uploads
  app.register(fastifyMultipart, {
    limits: {
      fileSize: 50 * 1024 * 1024, // 50MB limit
      files: 10, // Single file per request
    },
  });

  // Register Swagger and Swagger UI separately
  await app.register(swagger, {
    openapi: {
      openapi: '3.0.3',
      info: {
        title: 'Enterprise API',
        description: 'Enterprise Node.js API documentation',
        version: '1.0.0',
      },
      servers: [
        { url: `http://localhost:${process.env.PORT || '7000'}`, description: 'Development server' },
      ],
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
          },
        },
      },
      tags: [
        { name: 'users', description: 'User operations' },
        { name: 'auth', description: 'Authentication' },
        { name: 'certificate', description: 'Certificate registry and management' },
        { name: 'application', description: 'Certification application workflow' },
      ],
    },
  });

  // Swagger UI is available in non-production environments only.
  // The machine-readable OpenAPI JSON (registered above) remains unconditional
  // so tooling can generate clients in any environment.
  if (process.env.NODE_ENV !== 'production') {
    await app.register(swaggerUi, {
      routePrefix: '/documentation',
      uiConfig: {
        docExpansion: 'list',
        deepLinking: false,
      },
      staticCSP: true,
      transformStaticCSP: (header) => {
        return header + "; connect-src 'self' http://localhost:7000";
      },
    });
  }

  // Register custom plugins
  await app.register(metricsPlugin);
  await app.register(healthRoutes);

  // Setup hooks
  app.addHook('onRequest', loggingHook);
  app.addHook('onRequest', contextHook);
  app.addHook('onRequest', performanceHook);
  app.addHook('preHandler', authHook);
  app.addHook('onSend', onSendHook);
  app.addHook('onError', errorHook);

  // Decorate with container
  app.decorate('container', container);

  // Inject JWT signer into the container so auth.service can use it without
  // touching the request/reply objects. The container is already loaded by this
  // point; jwt is available after the jwt plugin registers.
  container.register('jwt', app.jwt);

  // Socket.io is disabled for HPDC — HPDC exposes HTTP only.
  // The boilerplate Socket.io handlers do not apply HPDC's RBAC layer.
  // Re-enable here if a real-time surface is added in a future phase.
  //
  // const io = new Server(app.server, { cors: { origin: corsOrigin, methods: ['GET', 'POST'] } });
  // io.jwt = app.jwt;
  // container.register('io', io);
  // ... (Redis adapter + handler wiring goes here)

  associateSerializerAndValidator(app, container.resolve('ajv'), container.resolve('fastJson').fastJson);


  // Register routes
  const routeModules = ['auth', 'users', 'certificate', 'application'];

  for (const module of routeModules) {
    try {
      const routes = require(`./edge/http/routes/${module}.routes`);
      await app.register(routes, { prefix: `/api/v1/${module}` });
      logger.info(`✅ Registered routes for ${module}`);
    } catch (error) {
      logger.error(`Failed to load routes for ${module}: ${error.message}`, { error });
    }
  }

  // 404 handler
  app.setNotFoundHandler((request, reply) => {
    reply.code(404).send({
      error: 'Not Found',
      message: 'Route not found',
      statusCode: 404,
    });
  });

  return app;
};

module.exports = { createApp };