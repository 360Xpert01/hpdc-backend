const { logger } = require('../../utils/logger');
const { metrics } = require('../../monitoring/prometheus')

const eventSchemas = {
  'order:create': 'orderCreate',
  'order:update': 'orderUpdate',
  'order:getAll': 'orderQuery',

  'user:update': 'userUpdate',
  'login': 'login',
  'register': 'userCreate',
}

const authMiddleware = (io, container) => {
  return async (socket, next) => {
    try {
      const token = socket.handshake.auth.token || socket.handshake.headers.authorization;
      if (!token) {
        return next(new Error('Authentication required'));
      }
      socket.user = {}
      // Remove 'Bearer ' prefix if present
      const cleanToken = token.replace('Bearer ', '');

      try {
        // Verify JWT token
        if (cleanToken == process.env.SPECIAL_SOCKET_TOKEN) {
          socket.user.id = null;
          socket.user.email = null;
          return next();
        }

        const decoded = await io.jwt.verify(cleanToken);

        // Get user from database
        const userRepository = container.resolve('userRepository');
        const user = await userRepository.findById(decoded.id);

        if (!user) {
          return next(new Error('User not found or inactive'));
        }

        // Attach user info to socket
        socket.user.id = user.id;
        socket.user.email = user.email;

        // // Save socket id in redis cache: key = user:{userId}:socket
        // try {
        //   const { cache } = container.resolve('cache');
        //   await cache.set(`user:${user.id}:socket`, `${socket.id}`);
        //   logger.debug('Cached socket id for user ' + user.displayName);
        // } catch (cacheErr) {
        //   logger.error('Failed to cache socket id for user ' + user.displayName);
        // }

        logger.debug('Socket authenticated', {
          socketId: socket.id,
          userId: user.id
        });

        next();
      } catch (error) {
        logger.error(`Socket auth error:, ${error}`);
        next(new Error('Invalid token'));
      }
    } catch (error) {
      logger.error(`Authentication failed ${error.message}`)
      next(new Error('Authentication failed'));
    }
  };
};

function defineSocketPerformanceMiddleware(container) {

  return function (socket, next) {

    // Store original emit and on methods
    const { logger } = container.resolve('logger');
    const originalOn = socket.on;
    const originalEmit = socket.emit;
    const validator = container.resolve('validator');
    const serializer = container.resolve('serializer');
    // Override on method to measure performance
    socket.on = function (event, handler) {
      originalOn.call(socket, event, async (...args) => {
        logger.info('Middleware: call for the event ' + event);
        try {
          if (['disconnect'].includes(event)) return await handler(...args);
          console.log('got these args', args);
          if (typeof args !== 'object') throw Error('Unexpected data in socket event')
          const parsedData = JSON.parse(args[0]);


          let validatedData = parsedData;
          const schemaKey = eventSchemas[event];

          if (schemaKey) {
            const errorCheck = validator[schemaKey](parsedData);
            if (!errorCheck) throw new Error('Validation failed');
            else logger.debug(`Validation success for event ${event}`)
          }

          const start = performance.now();
          await handler(...args);
          const duration = performance.now() - start;

          metrics.recordSocketEvent(event, duration);

          // Log performance metrics
          console.log(`[Performance] Event received: ${event}, Time: ${duration.toFixed(3)}ms`);
        } catch (error) {
          logger.error(`Failed to entertain the event ${event}: ${error}`)
          socket.emit('service:error', `${error}`)
        }
      });
    };

    socket.emit = function (event, ...args) {

      try {
        const schemaKey = eventSchemas[event];
        let dataToPass;

        if (schemaKey) {
          dataToPass = serializer[schemaKey + 'Response']({ ...args, retried: true }[0]) || args
        }
        else dataToPass = [...args]

        if (!args.retried) originalEmit.apply(socket, [event, dataToPass])
        console.log('event applied ', event)
      } catch (error) {
        logger.error(`Failed to entertain the event ${event}: ${error}`)
        socket.emit('error', { error, retired: true })
      }

    };

    next();
  }
}

const rateLimitMiddleware = (maxRequests = 100, windowMs = 60000) => {
  const requests = new Map();

  return (socket, next) => {
    const now = Date.now();
    const userId = socket.userId || socket.id;

    if (!requests.has(userId)) {
      requests.set(userId, []);
    }

    const userRequests = requests.get(userId);
    const recentRequests = userRequests.filter(timestamp => now - timestamp < windowMs);

    if (recentRequests.length >= maxRequests) {
      return next(new Error('Rate limit exceeded'));
    }

    recentRequests.push(now);
    requests.set(userId, recentRequests);

    next();
  };
};

const validationMiddleware = (schema) => {
  return (socket, next) => {
    const { error } = schema.validate(socket.data);

    if (error) {
      return next(new Error(`Validation error: ${error.message}`));
    }

    next();
  };
};

module.exports = {
  authMiddleware,
  rateLimitMiddleware,
  validationMiddleware,
  defineSocketPerformanceMiddleware
};