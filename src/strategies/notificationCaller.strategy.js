const { keyBy } = require('lodash')
const createNotificationCallerStrategy = container => {
    const notificationStrategy = container.resolve('notificationStrategy');
    const loggerWrapper = container.resolve('logger');
    const { logger } = loggerWrapper;

    const strategies = {
        async generateMessageNotification(data) {
            const { conversationRepository, conversationService, logger: loggerObj, cache } = container.resolveAll();
            const { logger } = loggerObj
            const { conversationId, organizationId, content, sender } = JSON.parse(data);

            logger.info(`Handling the call of notification with ${JSON.stringify(data)}`)

            logger.debug('Finding conversation meta, unread counts, and pin messages')
            const conversationMeta = await conversationRepository.findConversations(process.env.AI_USER_ID, { conversationId, organizationId });
            const conversationDetails = conversationMeta?.conversations?.[0];
            const unreadCount = await conversationRepository.countUnreadOfAllUsers({ conversationId, organizationId })
            const pinMessages = await conversationRepository.getPinMessages({ conversationId })
            logger.debug('got these pin messages ' + pinMessages?.length)
            const lastMessage = content;
            const payload = { title: conversationDetails.title || 'New Message', body: `${sender?.displayName + ':' || ''}${lastMessage}` || 'You have a new message' };

            const homeMeta = []
            for (const ele of unreadCount) {
                const content = { ...conversationDetails, unreadCount: ele.unreadCount, lastMessage, pinMessages };
                const dataToPass = { roomId: `user:${ele.userId}`, eventName: 'service:home-update', content };
                homeMeta.push({ useId: ele.userId, homePage: content })

                strategies.generateSocketNotification(dataToPass);

            }
            logger.debug('Finding active members so that it can be in cache')
            const activeMembers = await conversationService.getActiveMembers({ conversationId, organizationId })

            logger.debug('Finding inactive members')
            const inActiveMembers = await cache.cache.diffSet([`conversation:${conversationId}:allMembers`, `conversation:${conversationId}:activeMembers`])


            logger.debug(`Found ${inActiveMembers?.length} inactive members`)

            logger.debug('Creating home hash')
            const homeHash = keyBy(homeMeta, 'useId')

            // homePage.creator = data?.homePage?.creator?.toJSON();
            // homePage.pinMessages = JSON.stringify(data?.homePage?.pinMessages || [])
            // data.homePage = JSON.stringify(data?.homePage || {})
            // data.message = JSON.stringify(data?.message || {})

            for (const member of inActiveMembers) {
                logger.debug(`Sending notification to ${member}`)
                const homeMetaData = homeHash[member];
                if (homeMetaData) {
                    const homePage = homeMetaData.homePage;
                    await strategies.generateFcmNotification({ userId: member, payload, data: { homePage: JSON.stringify(homePage), message: JSON.stringify(data) } })

                }
            }


        },
        generateSocketNotification(data) {

            logger.info('Generating socket notification')
            const io = container.resolve('io');
            notificationStrategy.execute('socket', { io, data })
            logger.info('Socket notification generated')

        },
        async generateFcmNotification({ userId, payload, data }) {

            logger.info('Generating FCM notification')
            try {

                logger.debug('Finding user devices for FCM notification')
                const userService = container.resolve('userService');
                const firebase = container.resolve('firebase');
                const userDevices = await userService.getUserDevice({ userId })

                if (!userDevices || userDevices.length === 0) {
                    logger.warn(`No devices found for user ${userId}, skipping FCM notification`)
                    return;
                }

                const tokens = userDevices.map(device => device?.toJSON()?.fcmToken);

                const failedTokens = await firebase.collectivePush({ tokens, payload, data })

                if (failedTokens.length <= 0) logger.debug('notification sent to all tokens')
                else {
                    let errors = '';
                    failedTokens.forEach(ele => errors = errors + ', ' + ele.message)
                    logger.error('Failed to send notifications to these devices ' + failedTokens.length + '\n' + errors)

                }

                logger.info('FCM notification generated')

            } catch (err) {
                logger.error('Error generating FCM notification ' + err)
                throw err
            }
        },
        async generateTestNotification(userId) {
            logger.info(`Generating test notification for user ${userId}`);
            const payload = { title: 'Conclave Things', body: 'Brainstorm with conclavity' };
            await strategies.generateFcmNotification({ userId, payload, data: { content: 'Make the most of your smartest colleague' } });
            logger.info(`Generateddddd test notification for user ${userId}`);

        }
    }

    return strategies;

}

module.exports = { createNotificationCallerStrategy };