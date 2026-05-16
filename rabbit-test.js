require('dotenv').config();
const { v4: uuidv4 } = require('uuid');
const amqp = require('amqplib');

// Updated to work with correlationId in data property (not root level)
// Ensures response returns same conversationId and correlationId from request

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// Sample messages data for context simulation
const sampleMessages = [
    {
        "id": "35050232-1695-437c-b31e-830ed736cbfa",
        "forwarded": false,
        "pinned": false,
        "sentAt": "2025-10-05T14:34:52.386Z",
        "editedAt": null,
        "deletedAt": null,
        "content": "I want smoothness @ora",
        "createdAt": "2025-10-05T14:34:52.386Z",
        "updatedAt": "2025-10-05T14:34:52.386Z",
        "conversationId": "b0ad7591-29e4-4770-a231-47f319f23199",
        "senderId": "e3d0a83a-551c-49f2-a0b5-2dd23aa66f88",
        "receiverId": null,
        "parentMessageId": null,
        "rootMessageId": null,
        "attachments": [],
        "sender": {
            "id": "e3d0a83a-551c-49f2-a0b5-2dd23aa66f88",
            "displayName": "User Onee",
            "avatarUrl": "https://concalivity-bucket.s3.us-east-1.amazonaws.com/uploads/5530191c-1528-4e91-a324-e0591fc33921/1754925023865-Screenshot%202025-08-08%20162339.png"
        },
        "parentMessage": {
            "attachmentLength": 0
        },
        "reaction": [],
        "readAt": "2025-10-05T14:34:52.668Z"
    },
    {
        "id": "8240d0fa-012d-4d75-9965-3562b6b2bbc4",
        "forwarded": false,
        "pinned": false,
        "sentAt": "2025-10-05T14:30:20.508Z",
        "editedAt": null,
        "deletedAt": null,
        "content": "Certainly! Here are some more details on the Samsung Galaxy A series, which might interest you:\n\n**Samsung Galaxy A14**:\n- **RAM**: 4GB\n- **Processor**: MediaTek Helio, known for handling daily tasks efficiently.\n- **Storage**: Options usually start at 64GB, expandable via microSD.\n- **Battery**: 5000mAh, providing excellent battery life for prolonged use.\n- **Display**: 6.6-inch Full HD+, offering vibrant colors and clarity.\n\nThis device balances performance and price well, making it a reliable choice for everyday use without lagging. If you want further insights or alternatives, feel free to ask!",
        "createdAt": "2025-10-05T14:30:14.286Z",
        "updatedAt": "2025-10-05T14:30:20.508Z",
        "conversationId": "b0ad7591-29e4-4770-a231-47f319f23199",
        "senderId": "b70d61eb-9f3d-4c3e-ba4a-31db5f5fc53f",
        "receiverId": null,
        "parentMessageId": null,
        "rootMessageId": null,
        "attachments": [],
        "sender": {
            "id": "b70d61eb-9f3d-4c3e-ba4a-31db5f5fc53f",
            "displayName": "User Name",
            "avatarUrl": ""
        },
        "parentMessage": {
            "attachmentLength": 0
        },
        "reaction": [],
        "readAt": null
    },
    {
        "id": "d51925a8-3f2c-4acc-be7e-63aa17ebf1f5",
        "forwarded": false,
        "pinned": false,
        "sentAt": "2025-10-05T14:30:13.524Z",
        "editedAt": null,
        "deletedAt": null,
        "content": "Yes @ora the last one is my interest, IG",
        "createdAt": "2025-10-05T14:30:13.525Z",
        "updatedAt": "2025-10-05T14:30:13.525Z",
        "conversationId": "b0ad7591-29e4-4770-a231-47f319f23199",
        "senderId": "e3d0a83a-551c-49f2-a0b5-2dd23aa66f88",
        "receiverId": null,
        "parentMessageId": null,
        "rootMessageId": null,
        "attachments": [],
        "sender": {
            "id": "e3d0a83a-551c-49f2-a0b5-2dd23aa66f88",
            "displayName": "User Onee",
            "avatarUrl": "https://concalivity-bucket.s3.us-east-1.amazonaws.com/uploads/5530191c-1528-4e91-a324-e0591fc33921/1754925023865-Screenshot%202025-08-08%20162339.png"
        },
        "parentMessage": {
            "attachmentLength": 0
        },
        "reaction": [],
        "readAt": "2025-10-05T14:30:13.663Z"
    },
    {
        "id": "6e44b6b7-2c53-4263-87d4-3efff895b592",
        "forwarded": false,
        "pinned": false,
        "sentAt": "2025-10-05T14:25:59.472Z",
        "editedAt": null,
        "deletedAt": null,
        "content": "Yes @ora the last one is my interest, IG",
        "createdAt": "2025-10-05T14:25:59.472Z",
        "updatedAt": "2025-10-05T14:25:59.472Z",
        "conversationId": "b0ad7591-29e4-4770-a231-47f319f23199",
        "senderId": "e3d0a83a-551c-49f2-a0b5-2dd23aa66f88",
        "receiverId": null,
        "parentMessageId": null,
        "rootMessageId": null,
        "attachments": [],
        "sender": {
            "id": "e3d0a83a-551c-49f2-a0b5-2dd23aa66f88",
            "displayName": "User Onee",
            "avatarUrl": "https://concalivity-bucket.s3.us-east-1.amazonaws.com/uploads/5530191c-1528-4e91-a324-e0591fc33921/1754925023865-Screenshot%202025-08-08%20162339.png"
        },
        "parentMessage": {
            "attachmentLength": 0
        },
        "reaction": [],
        "readAt": "2025-10-05T14:25:59.850Z"
    },
    {
        "id": "cc8c7708-8cef-4a44-80cb-79236b8c8ab7",
        "forwarded": false,
        "pinned": false,
        "sentAt": "2025-10-05T14:11:24.698Z",
        "editedAt": null,
        "deletedAt": null,
        "content": "Yes @ora the last one is my interest, IG",
        "createdAt": "2025-10-05T14:11:24.699Z",
        "updatedAt": "2025-10-05T14:11:24.699Z",
        "conversationId": "b0ad7591-29e4-4770-a231-47f319f23199",
        "senderId": "e3d0a83a-551c-49f2-a0b5-2dd23aa66f88",
        "receiverId": null,
        "parentMessageId": null,
        "rootMessageId": null,
        "attachments": [],
        "sender": {
            "id": "e3d0a83a-551c-49f2-a0b5-2dd23aa66f88",
            "displayName": "User Onee",
            "avatarUrl": "https://concalivity-bucket.s3.us-east-1.amazonaws.com/uploads/5530191c-1528-4e91-a324-e0591fc33921/1754925023865-Screenshot%202025-08-08%20162339.png"
        },
        "parentMessage": {
            "attachmentLength": 0
        },
        "reaction": [],
        "readAt": "2025-10-05T14:11:24.959Z"
    }
];

// Generate context from recent messages
function generateContextFromMessages(messages) {
    const latestMessages = messages.slice(0, 3); // Get last 3 messages
    const userMessages = latestMessages.filter(msg => msg.senderId !== "b70d61eb-9f3d-4c3e-ba4a-31db5f5fc53f");
    const context = userMessages.map(msg => `User ${msg.sender.displayName}: ${msg.content}`).join('\n');
    return `Recent conversation context:\n${context}\n\nThe user is looking for mobile device recommendations with specific requirements for performance and smoothness.`;
}

// Create response payload based on purpose
function createResponsePayload(purposeFor, originalData) {
    const { purpose, data } = originalData;
    console.log('Creating response payload for purpose:', purpose);

    // Extract correlationId and other details from the original data
    const { correlationId, conversationId, organizationId, userId, messageId, parentMessageId, advanceSearchParam } = data;

    const basePayload = {
        organizationId: organizationId || '11111111-1111-1111-1111-111111111111',
        conversationId: conversationId || 'b0ad7591-29e4-4770-a231-47f319f23199',
        correlationId: correlationId, // Return the same correlationId from request
        senderId: 'b70d61eb-9f3d-4c3e-ba4a-31db5f5fc53f',
        processedAt: new Date().toISOString(),
        parentMessageId,
        messageId,
        userId
    };

    const purposeHandlers = {
        'process_message': () => ({
            ...basePayload,
            content: 'message from crew',
            last: false
        }),

        'provide_ideation': () => ({
            ...basePayload,
            context: generateContextFromMessages(sampleMessages),
            recent_messages: sampleMessages.slice(0, 5), // Last 5 messages as recent
            relevant_messages: sampleMessages.slice(2, 7), // Different slice as relevant
            document: "Mobile Device Knowledge Base: This document contains comprehensive information about mobile devices, specifications, performance benchmarks, and user experience factors. It includes details about RAM requirements, processor types, battery life considerations, and brand comparisons for optimal device selection.",
            eventName: 'service:ideation-message',
            last: false
        }),

        'provide_summary': () => ({
            ...basePayload,
            context: "Conversation Summary Context: This conversation involves mobile device recommendations and user preferences for smooth performance devices with adequate RAM specifications.",
            recent_messages: sampleMessages.slice(0, 6),
            relevant_messages: sampleMessages.slice(1, 6),
            document: "Summary Guidelines: Focus on key points, user preferences, device specifications mentioned, and recommendations provided during the conversation.",
            eventName: 'service:summary-message',
            advanceSearchParam: advanceSearchParam, // Include the original advanceSearchParam for summary
            last: false
        }),

        'provide_ora': () => ({
            ...basePayload,
            context: generateContextFromMessages(sampleMessages),
            recent_messages: sampleMessages.slice(0, 4),
            relevant_messages: sampleMessages.slice(3, 8),
            document: "AI Assistant Knowledge: Comprehensive mobile device database with specifications, performance metrics, and user experience insights for providing accurate recommendations.",
            eventName: 'service:message',
            messageId: messageId,
            last: false
        })
    };

    return purposeHandlers[purpose] ? purposeHandlers[purpose]() : purposeHandlers['process_message']();
}

async function startConsumer() {
    const EXCHANGE_NAME = 'events';
    const EXCHANGE_TYPE = 'topic';
    const REQUEST_ROUTING_KEY = 'service.message';
    const RESPONSE_ROUTING_KEY = 'service.crew.response';

    try {
        console.log('connecting with', process.env.RABBITMQ_URL || 'amqp://localhost')
        const connection = await amqp.connect(process.env.RABBITMQ_URL || 'amqp://localhost');
        const channel = await connection.createChannel();

        // Assert exchange
        await channel.assertExchange(EXCHANGE_NAME, EXCHANGE_TYPE, { durable: true });

        // Create a temporary queue or a named one if you prefer
        const { queue } = await channel.assertQueue('', { exclusive: true });

        // Bind queue to exchange with specific routing key pattern
        await channel.bindQueue(queue, EXCHANGE_NAME, REQUEST_ROUTING_KEY);

        console.log(` [*] Waiting for messages in queue: ${queue}`);

        // Consume messages
        channel.consume(queue, async (msg) => {
            if (msg !== null) {
                const incomingContent = msg.content.toString();
                const routingKey = msg.fields.routingKey;

                console.log(` [>] Received (${routingKey}):`, incomingContent);

                const originalData = JSON.parse(incomingContent);
                console.log(` [*] Parsed original data:`, JSON.stringify(originalData, null, 2));

                // Extract purpose from the message
                const purpose = originalData.purpose;

                // Validate that data exists and has correlationId
                if (!originalData.data) {
                    console.error(` [!] Error: Missing 'data' property in message`);
                    channel.ack(msg);
                    return;
                }

                if (!originalData.data.correlationId) {
                    console.error(` [!] Error: Missing 'correlationId' in data property`);
                    channel.ack(msg);
                    return;
                }

                console.log(` [*] Processing with purpose: ${purpose}`);
                console.log(` [*] CorrelationId: ${originalData.data.correlationId}`);
                console.log(` [*] ConversationId: ${originalData.data.conversationId}`);

                if (purpose === 'process_message') {
                    // Original behavior for process_message
                    const responseData = createResponsePayload(purpose, originalData);
                    const modifiedContent = JSON.stringify({
                        purpose: 'process_message',
                        data: responseData
                    });
                    console.log('Modified Content for process_message:', modifiedContent);

                    // Send multiple messages for process_message
                    for (let i = 0; i < 9; i++) {
                        await sleep(1000);
                        channel.publish(EXCHANGE_NAME, RESPONSE_ROUTING_KEY, Buffer.from(modifiedContent));
                        console.log(` [<] Sent processed message to ${RESPONSE_ROUTING_KEY}`);
                    }

                    await sleep(1000);
                    const lastResponseData = { ...responseData, last: true };
                    const lastContent = JSON.stringify({
                        purpose: 'process_message',
                        data: lastResponseData
                    });
                    channel.publish(EXCHANGE_NAME, RESPONSE_ROUTING_KEY, Buffer.from(lastContent));
                    console.log(` [<] Sent processed last message to ${RESPONSE_ROUTING_KEY}`);
                } else {
                    // New behavior for ideation, summary, and ora
                    const responsePayload = createResponsePayload(purpose, originalData);
                    const wrappedPayload = {
                        purpose: purpose,
                        data: responsePayload
                    };

                    await sleep(1000);
                    channel.publish(EXCHANGE_NAME, RESPONSE_ROUTING_KEY, Buffer.from(JSON.stringify(wrappedPayload)));
                    console.log(` [<] Sent ${purpose} response to ${RESPONSE_ROUTING_KEY}`);
                    console.log(` [*] Payload:`, JSON.stringify(wrappedPayload, null, 2));
                }

                // Acknowledge the original message
                channel.ack(msg);
            }
        });
    } catch (error) {
        console.error('❌ Error in consumer:', error);
    }
}

startConsumer();
