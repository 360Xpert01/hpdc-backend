require('dotenv').config();
const { logger } = require('../../utils/logger');
const { authMiddleware, defineSocketPerformanceMiddleware } = require('./middleware');
const { createHandlers } = require('./handlers');
const setupSocketServer = async (io, container) => {
  // Apply authentication middleware
  io.use(authMiddleware(io, container)); // pass io here to deal with
  io.use(defineSocketPerformanceMiddleware(container)); // pass io here to deal with



  // Get handlers
  const handlers = createHandlers(io, container);

  // Main namespace
  io.on('connection', async (socket) => {
    const { id, organizatoinId } = socket.user;
    logger.info(`Client connected: ${socket.id}`, {
      userId: id,
      organizatoinId
    });

    // this was designed to join a user when new conversation is created but it won't work
    // await consumeFromRabbit('service.server.new-conversation', data => {
    //   logger.info('conversation-join event received', data)
    //   const { conversationId, userId } = JSON.parse(data);
    //   if (socket.user.id === userId) socket.join(conversationId)
    // })

    const conversationMediator = container.resolve('conversationMediator')
    const conversationMeta = await conversationMediator.getConversations(id, { limit: null, organizatoinId })

    conversationMeta.conversations.forEach(ele => socket.join(ele.id))

    // Join user room
    if (socket.user?.id) {
      logger.info(`${socket.user?.displayName || 'user'} joinde in user:${socket.user.id}`)
      socket.join(`user:${socket.user.id}`);
    }


    // Register event handlers
    socket.on('subscribe', (data) => handlers.handleSubscribe(socket, data));
    socket.on('unsubscribe', (data) => handlers.handleUnsubscribe(socket, data));
    socket.on('register', (data) => handlers.handleCreateUser(socket, data));
    socket.on('login', (data) => handlers.handleUserLogin(socket, data));

    // User events
    socket.on('user:status', (data) => handlers.handleUserStatus(socket, data));
    socket.on('user:get', (data) => handlers.handleGetUser(socket, data));
    socket.on('user:update', (data) => handlers.handleUpdateUser(socket, data));
    socket.on('user:delete', (data) => handlers.handleDeleteUser(socket, data));

    socket.on('test:connect', (data) => socket.emit('connect', { status: true }));


    // Notification events
    socket.on('notification:mark-read', async (data) => {
      try {
        await handlers.handleNotificationRead(socket, data);
        socket.emit('notification:marked-read', { notificationId: data.notificationId });
      } catch (error) {
        socket.emit('error', { message: error.message });
      }
    });

    socket.on('notification:mark-all-read', async () => {
      try {
        await handlers.handleMarkAllNotificationsRead(socket);
        socket.emit('notification:all-marked-read');
      } catch (error) {
        socket.emit('error', { message: error.message });
      }
    });

    // Handle disconnection
    socket.on('disconnect', (reason) => {
      logger.info(`${socket.user?.displayName || 'Client'} disconnected: ${socket.id}` + reason);
      handlers.handleDisconnect(socket);
    });

    // Error handling
    socket.on('error', (error) => {
      logger.error(`Socket error for ${socket.id}:`, error);
    });
  });







  // Subscribe to Redis pub/sub for cross-instance communication
  setupRedisPubSub(io, container);

  return { io, handlers };
};

const setupRedisPubSub = (io, container) => {
  const { getRedis } = require('../../config/cache.config');
  const subscriber = getRedis().duplicate();

  subscriber.subscribe('socket:broadcast');

  subscriber.on('message', (channel, message) => {
    try {
      const data = JSON.parse(message);

      switch (data.type) {
        case 'order:status-changed':
          io.to(`user:${data.userId}`).emit('order:status-changed', data.payload);
          break;

        case 'notification:new':
          io.to(`user:${data.userId}`).emit('notification:new', data.payload);
          break;

        case 'user:updated':
          io.to(`user:${data.userId}`).emit('user:updated', data.payload);
          break;

        default:
          logger.warn(`Unknown broadcast type: ${data.type}`);
      }
    } catch (error) {
      logger.error('Redis pub/sub error:', error);
    }
  });
};

module.exports = setupSocketServer;