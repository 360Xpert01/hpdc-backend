const axios = require('axios');
const io = require('socket.io-client');
const { v4: uuidv4 } = require('uuid');
const Ajv = require('ajv');
const readline = require('readline-sync');
require('dotenv').config();
const ajv = new Ajv({ allErrors: true });

async function main() {
    // Get user input
    const baseUrl = 'http://localhost:7000/api/v1';
    const socketUrl = 'http://localhost:7000';

    // Prompt for two tokens
    const token1 = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6ImUzZDBhODNhLTU1MWMtNDlmMi1hMGI1LTJkZDIzYWE2NmY4OCIsImVtYWlsIjoidXNlcjFAZXhhbXBsZS5jb20iLCJpYXQiOjE3NTM2ODUwNTV9.USenCNaqlV1fPOvonJPLJH1MhUrpdhtg-_xA-U2-KPY';
    const token2 = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjI4NDc2MzFjLWI3MTktNDdlYy04MTQyLWVjYjcxYzRmYTUxYSIsImVtYWlsIjoiaGFzaGVkRW1haWxlZEBleGFtcGxlLmNvbSIsImlhdCI6MTc1NjkxNDg5M30.1ckiMbLnb3B9-0X1qoaeaASBUAc5eiSlmpNRbDztrhU';
    const AI_USER_ID = process.env.AI_USER_ID;


    // Create two axios instances for two users
    const api1 = axios.create({
        baseURL: baseUrl,
        headers: { Authorization: `Bearer ${token1}` }
    });
    const api2 = axios.create({
        baseURL: baseUrl,
        headers: { Authorization: `Bearer ${token2}` }
    });


    // 1. Fetch user1 info
    console.log('Fetching user 1...');
    const meRes1 = await api1.get('/users');
    const userData1 = meRes1.data?.data?.data || meRes1.data.data;
    const { id: user1Id, displayName: displayName1 } = userData1;
    console.log('Fetched user 1:', user1Id, 'Display Name', displayName1);

    // 1b. Fetch user2 info
    console.log('Fetching user 2...');
    const meRes2 = await api2.get('/users');
    const userData2 = meRes2.data?.data?.data || meRes2.data.data;
    const { id: user2Id, displayName: displayName2 } = userData2;
    console.log('Fetched user 2:', user2Id, 'Display Name', displayName2);


    // 2. Fetch all users (from user1's perspective)
    console.log('Fetching all users...');
    const usersRes = await api1.get('/service/members');
    const allUsers = usersRes.data.members || usersRes.data.data || usersRes.data;
    console.log(`Fetched ${allUsers.length} users.`);

    // 3. Exclude user1 and AI user
    let filteredUsers = allUsers.filter(
        u => u.id !== user1Id && u.id !== AI_USER_ID
    );
    if (filteredUsers.length === 0) throw new Error('No users available to add to conversation');
    else if (filteredUsers.length >= 2) filteredUsers = filteredUsers.slice(1, -1);

    console.log(`Filtered users (excluding user1 and AI): ${filteredUsers.length}`);

    // 4. Fetch already included members using excludedConversation (none yet, so just get org members)
    const limit = 3;
    console.log(`Fetching ${limit} organization members...`);
    const membersRes = await api1.get('/service/members?limit=3');
    const orgMembers = membersRes.data.members;
    console.log(`Fetched ${orgMembers.length} org members.`);

    if (orgMembers.length > limit) throw new Error('Limit not working')

    // 5. Prepare members for conversation (exclude current and AI user)
    const membersToAdd = orgMembers.filter(
        m => m.id !== user1Id && m.id !== AI_USER_ID
    ).map(m => ({ id: m.id }));

    if (membersToAdd.length == 0) throw new Error('Failed to create the conclave, no members tp add');


    // 6. Create a 'conclave' conversation
    const createConvPayload = {
        type: 'conclave',
        title: ('Test Conclave ' + uuidv4()).slice(0, 20),
        public: false,
        description: 'Conclave with script',
        members: membersToAdd
    };
    console.log('Creating conversation with payload:', createConvPayload);
    const convRes = await api1.post('/service/conversation', createConvPayload);
    const conversation = convRes.data.conversation || convRes.data.data;
    const conversationId = conversation.id;
    console.log('Created conversation:', conversationId);

    // Ensure both users are in the conversation
    // Fetch conversation details (assuming endpoint exists)
    let convDetails;
    try {
        const convDetailsRes = await api1.get(`/service/conversation/${conversationId}`);
        convDetails = convDetailsRes || convDetailsRes.data.data;
    } catch (e) {
        console.warn('Could not fetch conversation details, skipping membership check.');
    }

    let user2InConversation = false;
    if (convDetails && Array.isArray(convDetails.members)) {
        user2InConversation = convDetails.members.some(m => m.id === user2Id);
    }

    if (!user2InConversation) {
        console.log('User 2 is not in the conversation. Adding user 2...');
        await api1.post('/service/addMembers', {
            conversationId,
            members: [user2Id]
        });
        console.log('User 2 added to the conversation.');
    } else {
        console.log('Both users are in the conversation.');
    }

    // 7. Connect to socket.io
    console.log('Connecting to socket...');

    // Connect two sockets
    console.log('Connecting socket for user 1...');
    const socket1 = io(socketUrl, {
        transports: ['websocket'],
        extraHeaders: {
            Authorization: `Bearer ${token1}`
        }
    });
    console.log('Connecting socket for user 2...');
    const socket2 = io(socketUrl, {
        transports: ['websocket'],
        extraHeaders: {
            Authorization: `Bearer ${token2}`
        }
    });

    let socket1Connected = false;
    let socket2Connected = false;
    let messageReceived = false;
    let messageTimeout;

    socket1.on('connect', () => {
        socket1Connected = true;
        console.log('Socket 1 connected.');
        socket1.emit('service:join-conversation', { conversationId });
    });
    socket2.on('connect', () => {
        socket2Connected = true;
        console.log('Socket 2 connected.');
        socket2.emit('service:join-conversation', { conversationId });
    });

    socket2.on('service:message', (msg) => {
        if (messageTimeout) clearTimeout(messageTimeout);
        messageReceived = true;
        console.log('User 2 received message:', msg.content, 'from', msg.sender?.displayName);
    });

    socket1.on('disconnect', (reason) => {
        console.error('Socket 1 disconnected. Reason:', reason);
        process.exit(1);
    });
    socket2.on('disconnect', (reason) => {
        console.error('Socket 2 disconnected. Reason:', reason);
        process.exit(1);
    });

    const sockets = [socket1, socket2];
    sockets.forEach(sock => sock.on('service:home-update', (data) => {
        console.log('Home update:', data);
    }));

    sockets.forEach(socket => socket.on('service:new-conversation', (data) => {
        console.log('Added to new conversation:', data);
        if (data.conversationId) {
            socket.emit('service:join', { conversationId: data.conversationId || data.id });
        }
    }));

    sockets.forEach(socket =>
        socket.on('service:message', (msg) => {
            console.log('Received message:', msg.content, 'from', msg.sender?.displayName);
        })
    )

    sockets.forEach(socket =>

        socket.on('disconnect', (reason) => {
            console.error('Socket disconnected. Reason:', reason);
            throw new Error('Socket disconnected: ' + reason);
        })

    )



    // 8. Start chat loop
    // Wait for both sockets to connect
    while (!socket1Connected || !socket2Connected) {
        console.log('strill int his loop')
        await new Promise(res => setTimeout(res, 100));
    }

    // User 1 sends a message, User 2 must receive within 3000ms, retry up to 3 times if not acknowledged
    const testMessage = 'Hello from user 1';
    let attempts = 0;
    let acknowledged = false;
    const socketPayLoad = JSON.stringify({
        conversationId,
        content: testMessage,
        forwarded: false
    })

    while (attempts < 3 && !acknowledged) {
        attempts++;
        console.log(`User 1 sending message (attempt ${attempts}):`, socketPayLoad);
        await new Promise((resolve) => {
            let ackTimeout = setTimeout(() => {
                if (!acknowledged) {
                    console.error(`No ack for message after 3000ms (attempt ${attempts})`);
                    resolve();
                }
            }, 3000);


            socket1.emit('service:message', socketPayLoad, (ack) => {
                clearTimeout(ackTimeout);
                if (ack && ack.success) {
                    acknowledged = true;
                    console.log('Message delivery acknowledged by server:', ack);
                    resolve();
                } else {
                    console.error('Message delivery not acknowledged:', ack && ack.error);
                    resolve();
                }
            });
        });
    }
    if (!acknowledged) {
        throw new Error('Message delivery not acknowledged after 3 attempts');
    }

    // Wait for message to be received or timeout
    messageTimeout = setTimeout(() => {
        if (!messageReceived) {
            console.error('User 2 did not receive the message within 3000ms');
            process.exit(1);
        }
    }, 3000);

    while (!messageReceived) {
        await new Promise(res => setTimeout(res, 100));
    }

    // Clean up
    socket1.disconnect();
    socket2.disconnect();
    console.log('Test complete. Both users connected and message delivered.');
}

main().catch(err => {
    console.error('Error:', err.response?.data || err.message || err);
    process.exit(1);
});