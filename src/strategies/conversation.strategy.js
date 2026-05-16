const createConversationStrategy = container => {
    const { replicaModels } = container.resolve('models');
    return {
        async validateParticipation(params) {
            const { data, userId } = params;
            const conversationRepository = container.resolve('conversationRepository')

            // checking if all members are of the same organization
            const rawMembers = await conversationRepository.findMembers({ ...data, limit: null }) || [];
            const members = new Set(rawMembers.members.map(ele => ele.id))
            const membersToAdd = data.members;

            if (data.type !== 'ideation' && !membersToAdd.every(mem => members.has(mem.id))) throw new Error("Cannot add members of other organization");
        },

        async createConversation(params) {
            const { data, userId } = params;
            const conversationRepository = container.resolve('conversationRepository')
            const membersToAdd = data.members;

            const action = {
                'dm': async () => {
                    if (membersToAdd.length != 1) throw new Error('DM(s) should contain exactly 2 members, including user')
                    const existingDm = await conversationRepository.checkExistingDM(userId, data.members[0].id);
                    if (existingDm) {
                        throw new Error('A direct message conversation already exists.');
                    }
                    return await conversationRepository.createConversation(userId, data);
                },
                'conclave': async () => await conversationRepository.createConversation(userId, data),
                'ideation': async () => await conversationRepository.createConversation(userId, data)
            }

            return action;
        },

        async getHomePage(params) {
            const { data, userId } = params;
            const { filter = 'threads', limit = 10, offset = 0, sortedBy } = data;
            const conversationService = container.resolve('conversationService')

            const filterActions = {
                'threads': async () => {
                    if (!limit) return await conversationService.getConversations(userId, data)
                    else {
                        const rawDataConclave = await conversationService.getConversations(userId, { ...data, type: 'conclave', limit: limit / 2, sortedBy: sortedBy || '-lastMessageAt' })
                        const rawDataIdeation = await conversationService.getConversations(userId, { ...data, type: 'ideation', limit: limit / 2, sortedBy: sortedBy || '-lastMessageAt' })

                        const conversations = [...rawDataConclave?.conversations, ...rawDataIdeation?.conversations]

                        return { conversations, total: 1, page: 1 }
                    }
                },
                'media': async () => await conversationService.getMedia(userId, data),
                'savedAndDrafts': async () => await conversationService.getMessages(userId, { ...data, limit, offset, type: filter })
            }

            return filterActions;
        },

        async validateAssociation(params) {
            const { messageId, conversationId, userId } = params;
            const { ConversationParticipant, Conversation } = replicaModels;

            const conversationRepository = container.resolve('conversationRepository')

            const { rows } = await conversationRepository.findMessages('message', {
                include: [
                    { model: Conversation, as: 'conversation', include: [{ model: ConversationParticipant, as: 'members', where: { userId } }] }
                ],
                where: { id: messageId },
                userId
            })
            if (!rows || rows.length <= 0) throw new Error('Corresponding message not found')

            const messageDetails = rows[0];

            if (messageDetails.conversation.members[0].userId !== userId || messageDetails.conversation.id !== conversationId) throw new Error('Unauthorized');
        },

        async getMessageForMeta(params) {
            const { messageId, messageDetails, findMessages } = params;
            if (!messageDetails) {
                const { rows } = await findMessages('message', { where: { id: messageId } })

                if (!rows || rows.length <= 0) throw new Error("No such message found");
                return rows[0].toJSON();
            }
            else return { ...messageDetails }
        },

        async validateAndGiveMembers(data) {
            const { adminRights } = require('../helpers/validation.helper');
            const { conversationId, organizationId } = data;

            const conversationRepository = container.resolve('conversationRepository')
            const membersData = await conversationRepository.findMembers({ conversationId, organizationId, limit: null, offset: 0 });
            const members = membersData.members;

            adminRights({ ...data, members });

            return members;
        },

        async createNewAdmin(data) {
            const { members, newAdminId } = data;

            const updatedMember = members.find(member => member.id === newAdminId);
            if (!updatedMember) throw new Error('Member not found to create admin')

            const { joinedAt, role } = updatedMember?.participationDetails;
            if (role === 'admin') throw new Error('User already admin');

            const conversationRepository = await container.resolve('conversationRepository');
            const result = await conversationRepository.createNewAdmin(data);

            if (result !== 1) throw new Error('failed to create admin, corresponding member not found')
            else return { ...updatedMember, joinedAt }
        },

        async removeAdmin(data) {
            const { members, adminId } = data;
            const adminToRemove = members.find(member => member.id === adminId);
            if (!adminToRemove) throw new Error('Member not found to remove as admin')

            const { joinedAt, role } = adminToRemove?.participationDetails;

            if (role === 'member') throw new Error('User already member');

            const conversationRepository = await container.resolve('conversationRepository');

            const result = await conversationRepository.removeAdmin(data);
            if (result !== 1) throw new Error("No admin removed, corresponding user not found")

            return { ...adminToRemove, joinedAt }
        },

        async removeMember(data) {
            const { members, memberId } = data;
            const memberToRemove = members.find(member => member.id === memberId);
            if (!memberToRemove) throw new Error('Member not found to remove');

            const { joinedAt } = memberToRemove?.participationDetails;
            const conversationRepository = await container.resolve('conversationRepository');

            const result = await conversationRepository.removeMember(data);
            if (result !== 1) throw new Error("No member removed, corresponding user not found")

            return { ...memberToRemove, joinedAt };
        },

        async associateMessageMetas({ messages }) {
            const conversationService = container.resolve('conversationService');
            const msgMetas = await conversationService.getMessageMetaInBulk({
                messages
            });
            // Build a dictionary for quick lookup
            const metaMap = new Map(msgMetas.map(meta => [meta.id, meta]));
            // Merge each message with its corresponding meta
            return messages.map(message => ({
                ...message,
                metaData: metaMap.get(message.id) || {}
            }));
        }
    }
}

module.exports = { createConversationStrategy }