INSERT INTO "organization" (id, email, name, "avatarUrl", phone, "createdAt","updatedAt")
VALUES
('11111111-1111-1111-1111-111111111111', 'org1@example.com', 'OrgOne', 'https://org1.com/logo.png', '03001234567',NOW(),NOW());

INSERT INTO "Users" (
    id, email, name, "displayName", "avatarUrl", status, "emailVerified",
    "organizationId", bio, "loginAttempts", "createdAt","updatedAt"
) VALUES (
    '22222222-2222-2222-2222-222222222222', 'user1@example.com', 'user1', 'User One',
    'https://user1.com/avatar.png', 'active', true,
    '11111111-1111-1111-1111-111111111111', 'This is user one.', 0,NOW(),NOW()
);

INSERT INTO "conversation" (
    id, title, "isClosed", public, status, "lastMessageAt", "organizationId", "createdBy", "createdAt","updatedAt"
) VALUES (
    '33333333-3333-3333-3333-333333333333', 'ChatRoom', false, false, 'dm', NOW(),
    '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222',NOW(),NOW()
);

INSERT INTO "conversation-participant" (
    "ConversationId", "UserId", "joinedAt", role, "createdAt","updatedAt"
) VALUES (
    '33333333-3333-3333-3333-333333333333', '88dcc47b-da91-455b-9e2a-484c08b95a80', NOW(), 'owner',NOW(),NOW()
);

INSERT INTO "messages" (
    id, content, forwarded, "sentAt", "conversationId", "senderId", "receiverId", "createdAt","updatedAt"
) VALUES (
    '44444444-4444-4444-4444-444444444444', 'Hello, World!', false, NOW(),
    '33333333-3333-3333-3333-333333333333',
    '22222222-2222-2222-2222-222222222222',
    '22222222-2222-2222-2222-222222222222',NOW(),NOW()
);



INSERT INTO "message-read" (
    "messageId", "userId", "readAt", "createdAt", "updatedAt"
) VALUES (
    '44444444-4444-4444-4444-444444444444',
    '22222222-2222-2222-2222-222222222222',
    NOW(), NOW(), NOW()
);

INSERT INTO "message-attachmentss" (
    id, "messageId", "storageUri", "mediaCategory", "mimeType",
    "byteSize", width, height, duration, "createdAt", "updatedAt"
) VALUES 
(
    '55555555-5555-5555-5555-555555555555',
    '44444444-4444-4444-4444-444444444444',
    'https://via.placeholder.com/600x400.png?text=Sample+Image+1',
    'image', 'image/png',
    204800, 600, 400, 0, NOW(), NOW()
),
(
    '66666666-6666-6666-6666-666666666666',
    '44444444-4444-4444-4444-444444444444',
    'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
    'pdf', 'application/pdf',
    102400, 0, 0, 0, NOW(), NOW()
);