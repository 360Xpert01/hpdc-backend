const path = require('path');
const mode = process.env.NODE_ENV || 'development'
require('dotenv').config({
  path: process.env.NODE_ENV === 'production' ? '.env.production' : '.env.development'
});

// Security boot-fail guards — must run immediately after dotenv so env vars
// are available, but before any infrastructure init so nothing is left open
// if we need to abort.

// Guard 1: CORS_ORIGIN must be explicit — never allow the fallback '*' to
// silently pass in production or any other environment.
if (!process.env.CORS_ORIGIN) {
  console.error('[FATAL] CORS_ORIGIN env var is required (refusing to default to "*")');
  process.exit(1);
}

// Guard 2: DEV_SKIP_EMAIL_VERIFY=true must never reach production — it bypasses
// the entire email verification flow and marks accounts verified on registration.
if (process.env.NODE_ENV === 'production' && process.env.DEV_SKIP_EMAIL_VERIFY === 'true') {
  console.error('[FATAL] DEV_SKIP_EMAIL_VERIFY=true is forbidden in production');
  process.exit(1);
}

// Guard 3: Refuse to boot in production if any secret is still set to a known
// development default value. These are committed to .env.development for convenience;
// production deployments MUST rotate them before going live.
if (process.env.NODE_ENV === 'production') {
  const FORBIDDEN_DEV_VALUES = {
    JWT_SECRET: 'dev-only-not-for-prod-replace-me',
    SEED_ADMIN_PASSWORD: 'CXWrvc2XWyGLH8fXSJpu',
    SPECIAL_SOCKET_TOKEN: 'dev-socket-token',
  };
  for (const [key, devValue] of Object.entries(FORBIDDEN_DEV_VALUES)) {
    if (process.env[key] === devValue) {
      console.error(`[FATAL] ${key} is set to its development default. Refusing to boot in production.`);
      process.exit(1);
    }
  }
}

const { createApp } = require('./app');
const { logger } = require('./utils/logger');
const { initializeDatabase, closeDBConnection } = require('./config/database.config');
const { initializeCache, closeRedis } = require('./config/cache.config');
const { initializeQueues, closeRabbitMQ } = require('./config/queue.config');
const { loadDependencies } = require('./di');
// gRPC and MQTT are disabled for HPDC (HTTP-only surface).
// const { startGrpcServer } = require('./edge/grpc/server');
// const { startMqttClient } = require('./edge/mqtt/client');
const { setupPrometheus } = require('./monitoring/prometheus');
const { monitoring } = require('./config/appConfig');
const { initializeFirebase } = require('./config/firebase.config');
const { startScheduler } = require('./jobs/scheduler');



let globalContainer = null;
let scheduler = null;

const startServer = async () => {
  try {
    logger.info('Starting HPDC Certificate Backend...');

    // Initialize infrastructure
    logger.info('📦 Initializing infrastructure...');
    await initializeDatabase();
    await initializeCache();
    initializeFirebase();
    await initializeQueues();

    // Initialize email transporter
    logger.info('📧 Initializing email transporter...');
    const { initialize } = require('./config/emailTransporter.config');
    initialize();

    const envVars = ["DB_MASTER_HOST", "DB_MASTER_PORT", "DB_MASTER_USERNAME", "DB_MASTER_PASSWORD", "DB_MASTER_DATABASE", "DB_REPLICA_HOST", "DB_REPLICA_PORT", "DB_REPLICA_USERNAME", "DB_REPLICA_PASSWORD", "DB_REPLICA_DATABASE", "RABBITMQ_URL", "JWT_SECRET", "NODE_ENV", "SPECIAL_SOCKET_TOKEN", "SMTP_HOST", "SMTP_PORT", "NODE_MAILER_USER", "NODE_MAILER_PASSWORD", "OTP_EXPIRATION_MS", "OTP_EXPIRATION_S", "AI_USER_ID", "AI_DISPLAY_NAME", "ORGANIZATION_ID", "OPENAI_API_KEY", "DEEPSEEK_API_KEY", "GEMINI_API_KEY", "CURRENT_MODEL", "OPENAI_MODEL", "GEMINI_MODEL", "DEEPSEEK_MODEL", "ASSISTANT_PROMPT", "ASSISTANT_PROMPT_END", "CHAT_SPECIFIC_PROMPT", "SUMMARY_SPECIFIC_PROMPT", "REDIS_CLUSTER_NODES", "REDIS_PREFIX", "BLOCK_LOGIN_TILL_MS", "AWS_REGION", "AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "S3_BUCKET", "PORT"];
    
    const SECRET_VARS = new Set([
      'JWT_SECRET',
      'DB_MASTER_PASSWORD',
      'DB_REPLICA_PASSWORD',
      'SPECIAL_SOCKET_TOKEN',
      'NODE_MAILER_PASSWORD',
      'AWS_SECRET_ACCESS_KEY',
      'SEED_ADMIN_PASSWORD',
      'CRASH_ALERT_EMAIL',
      'OPENAI_API_KEY',
      'DEEPSEEK_API_KEY',
      'GEMINI_API_KEY',
    ]);

    if (process.env.LOG_ENV_VARS === 'true') {
      logger.info('****** Environment variables *******');
      envVars.forEach(varName => {
        const value = SECRET_VARS.has(varName) ? '[REDACTED]' : process.env[varName];
        logger.info(`${varName}: ${value}`);
      });
    }

    // Load dependencies
    logger.info('🔧 Loading dependencies...');
    const container = await loadDependencies();
    globalContainer = container; // Store reference for error handlers

    // Setup monitoring
    logger.info('📊 Setting up monitoring...');
    setupPrometheus();

    // Create Fastify app
    logger.info('🌐 Creating Fastify application...');
    const app = await createApp(container);

    // gRPC, Socket.io, and MQTT are disabled for HPDC.
    // HPDC is an HTTP-only service and the boilerplate handlers do not
    // carry HPDC's RBAC layer. Re-enable individually when a real surface
    // is scoped and audited.
    logger.info('[startup] gRPC, Socket.io, MQTT disabled — HPDC uses HTTP only');
    // await startGrpcServer(container, app.jwt);
    // await startMqttClient(container);


    // Start HTTP server
    const port = process.env.PORT || 7000;
    await app.listen({ port, host: '0.0.0.0' });

    logger.info(`Server running on port ${port}`);
    logger.info(`API Documentation: http://localhost:${port}/documentation`);
    logger.info(`Metrics: http://localhost:${port}/metrics`);

    // Start background job scheduler now that the DI container and all
    // infrastructure (DB, Redis, RabbitMQ) are confirmed ready.
    scheduler = startScheduler(container);

    // Graceful shutdown
    const gracefulShutdown = async (signal) => {
      logger.info(`${signal} received, shutting down gracefully...`);

      // Stop the cron scheduler first so no new job starts during shutdown
      if (scheduler) {
        scheduler.stop();
      }

      await Promise.race([
        Promise.allSettled([
          closeDBConnection(),
          closeRedis(),
          closeRabbitMQ()
        ]),
        new Promise(resolve => setTimeout(resolve, 10000)) // 10 second timeout
      ]);

      await app.close();
      process.exit(0);
    };

    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));

    // Handle unhandled rejections
    process.on('unhandledRejection', async (err) => {
      logger.error(`Unhandled rejection: ${err}`);

      if (monitoring?.alert?.enabled && container) {
        try {
          // Check if emailTransporter is available
          if (container.resolve('emailTransporter')) {
            const notificationStrategy = container.resolve('notificationStrategy');
            await notificationStrategy.sendServerAlert(err.message || err.toString(), process.env.CRASH_ALERT_EMAIL);
          }
        } catch (alertError) {
          logger.error('Failed to send alert email:', alertError);
        }
      }

      await Promise.race([
        Promise.allSettled([
          closeDBConnection(),
          closeRedis(),
          closeRabbitMQ()
        ]),
        new Promise(resolve => setTimeout(resolve, 10000)) // 10 second timeout
      ]);

      process.exit(1);
    });

    // Handle uncaught exceptions
    process.on('uncaughtException', async (err) => {
      logger.error(`Uncaught exception:, ${err}`);

      if (monitoring?.alert?.enabled && container) {
        try {
          // Check if emailTransporter is available
          if (container.resolve('emailTransporter')) {
            const notificationStrategy = container.resolve('notificationStrategy');
            await notificationStrategy.sendServerAlert(err.message || err.toString(), process.env.CRASH_ALERT_EMAIL);
          }
        } catch (alertError) {
          logger.error('Failed to send alert email:', alertError);
        }
      }

      await Promise.race([
        Promise.allSettled([
          closeDBConnection(),
          closeRedis(),
          closeRabbitMQ()
        ]),
        new Promise(resolve => setTimeout(resolve, 10000)) // 10 second timeout
      ]);
      process.exit(1);
    });

  } catch (error) {
    logger.error('Failed to start server:', error);
    console.error('Failed to start server', error)
    process.exit(1);
  }
};



// Start the server
startServer();