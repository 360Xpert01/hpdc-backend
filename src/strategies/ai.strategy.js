const OpenAI = require('openai');
const { GoogleGenAI } = require("@google/genai");
const { v4: uuidv4 } = require('uuid');
require('dotenv').config();

const events = {
    'ideationUpdate': 'service:ideation-message-update',
    'summaryUpdate': 'service:summary-message-update',
    'chatUpdate': 'service:message-update'
}

const genOpenAiSdks = {
    'openAi': () => new OpenAI({
        apiKey: process.env.OPENAI_API_KEY,
    }),
    'gemini': () => new OpenAI({
        apiKey: process.env.GEMINI_API_KEY,
        baseURL: 'https://api.deepseek.com',
    }),
    'deepSeek': () => new OpenAI({
        apiKey: process.env.DEEPSEEK_API_KEY,
        baseURL: 'https://api.deepseek.com',
    })
}

const openAiSdks = {
    'openAi': null,
    'gemini': null,
    'deepSeek': null,
}

function getOpenAiInstance(forModel) {
    if (!genOpenAiSdks[forModel]) throw new Error("Got invalid model label " + forModel)
    else if (!openAiSdks[forModel]) openAiSdks[forModel] = genOpenAiSdks[forModel]();
    return openAiSdks[forModel];
}

function vectorSearchContext({ context, recent_messages, relevant_messages, document, responseModel = 'openAi', purpose = 'chat', advanceSearchParam, logger, title = null, description = null }) {
    logger.info(`Generating vector search context for ${responseModel} model with purpose: ${purpose}`);

    // Keep relevant_messages as is (they are proper message objects)
    // But note that recent_messages might be array of strings
    const relevantMsgs = relevant_messages || [];

    // Use constructSystemPrompt for consistency with other functions
    // Only pass the relevant messages that have proper structure for message count
    let basePrompt = constructSystemPrompt(title, description, relevantMsgs, advanceSearchParam, purpose, logger);

    // Add vector-specific context that isn't part of the standard system prompt
    if (context) {
        basePrompt += `\n\nAdditional Conversation Context:\n${context}`;
    }

    if (document) {
        basePrompt += `\n\nRelevant Document Context:\n${document}`;
    }

    // Build context using the unified context builder with separated message types
    return buildUnifiedContext({
        systemPrompt: basePrompt,
        relevantMessages: relevantMsgs,
        recentMessages: recent_messages || [],
        responseModel,
        logger
    });
} function buildUnifiedContext({ systemPrompt, messages = [], relevantMessages = [], recentMessages = [], responseModel = 'openAi', logger }) {
    const relevantCount = relevantMessages.length;
    const recentCount = recentMessages.length;
    const standardCount = messages.length;

    logger.info(`Building unified context for ${responseModel} model with ${relevantCount} relevant messages, ${recentCount} recent messages, and ${standardCount} standard messages`);

    const buildContext = {
        'openAi': () => {
            // Start with system prompt
            const result = [{ role: 'system', content: systemPrompt }];

            // Add relevant messages (full objects with metadata)
            if (relevantMessages.length > 0) {
                relevantMessages.forEach(msg => {
                    const role = msg.senderId === process.env.AI_USER_ID ? 'assistant' : 'user';
                    const parentContent = msg.parentMessage?.content ? ` (replying to parent message by ${msg.parentMessage.sender?.displayName || 'another user'}: ${msg.parentMessage.content})` : '';
                    const content = [{ type: role === 'user' ? 'input_text' : 'output_text', text: `@${msg.sender?.displayName || 'user'} [${msg.sentAt || msg.createdAt}]: ${msg.content}${parentContent}` }];
                    result.push({ role, content });
                });
            }

            // Add recent messages (might be just strings)
            if (recentMessages.length > 0) {
                recentMessages.forEach(msg => {
                    // If it's a string, treat as user message
                    if (typeof msg === 'string') {
                        const content = [{ type: 'input_text', text: msg }];
                        result.push({ role: 'user', content });
                    }
                    // If it's an object, process like relevant messages
                    else if (typeof msg === 'object') {
                        const role = msg.senderId === process.env.AI_USER_ID ? 'assistant' : 'user';
                        const parentContent = msg.parentMessage?.content ? ` (replying to parent message by ${msg.parentMessage.sender?.displayName || 'another user'}: ${msg.parentMessage.content})` : '';
                        const content = [{ type: role === 'user' ? 'input_text' : 'output_text', text: `@${msg.sender?.displayName || 'user'} [${msg.sentAt || msg.createdAt}]: ${msg.content}${parentContent}` }];
                        result.push({ role, content });
                    }
                });
            }

            // Add standard messages if neither relevant nor recent messages were provided
            if (messages.length > 0 && relevantMessages.length === 0 && recentMessages.length === 0) {
                messages.forEach(msg => {
                    const role = msg.senderId === process.env.AI_USER_ID ? 'assistant' : 'user';
                    const parentContent = msg.parentMessage?.content ? ` (replying to parent message by ${msg.parentMessage.sender?.displayName || 'another user'}: ${msg.parentMessage.content})` : '';
                    const content = [{ type: role === 'user' ? 'input_text' : 'output_text', text: `@${msg.sender?.displayName || 'user'} [${msg.sentAt || msg.createdAt}]: ${msg.content}${parentContent}` }];
                    result.push({ role, content });
                });
            }

            return result;
        },
        'gemini': () => {
            // Start with system prompt
            const result = [{ role: 'system', content: systemPrompt }];

            // Add relevant messages (full objects with metadata)
            if (relevantMessages.length > 0) {
                relevantMessages.forEach(msg => {
                    const role = msg.senderId === process.env.AI_USER_ID ? 'assistant' : 'user';
                    const parentContent = msg.parentMessage?.content ? ` (replying to parent message by ${msg.parentMessage.sender?.displayName || 'another user'}: ${msg.parentMessage.content})` : '';
                    const content = [{ type: 'text', text: `@${msg.sender?.displayName || 'user'} [${msg.sentAt || msg.createdAt}]: ${msg.content}${parentContent}` }];
                    result.push({ role, content });
                });
            }

            // Add recent messages (might be just strings)
            if (recentMessages.length > 0) {
                recentMessages.forEach(msg => {
                    // If it's a string, treat as user message
                    if (typeof msg === 'string') {
                        const content = [{ type: 'text', text: msg }];
                        result.push({ role: 'user', content });
                    }
                    // If it's an object, process like relevant messages
                    else if (typeof msg === 'object') {
                        const role = msg.senderId === process.env.AI_USER_ID ? 'assistant' : 'user';
                        const parentContent = msg.parentMessage?.content ? ` (replying to parent message by ${msg.parentMessage.sender?.displayName || 'another user'}: ${msg.parentMessage.content})` : '';
                        const content = [{ type: 'text', text: `@${msg.sender?.displayName || 'user'} [${msg.sentAt || msg.createdAt}]: ${msg.content}${parentContent}` }];
                        result.push({ role, content });
                    }
                });
            }

            // Add standard messages if neither relevant nor recent messages were provided
            if (messages.length > 0 && relevantMessages.length === 0 && recentMessages.length === 0) {
                messages.forEach(msg => {
                    const role = msg.senderId === process.env.AI_USER_ID ? 'assistant' : 'user';
                    const parentContent = msg.parentMessage?.content ? ` (replying to parent message by ${msg.parentMessage.sender?.displayName || 'another user'}: ${msg.parentMessage.content})` : '';
                    const content = [{ type: 'text', text: `@${msg.sender?.displayName || 'user'} [${msg.sentAt || msg.createdAt}]: ${msg.content}${parentContent}` }];
                    result.push({ role, content });
                });
            }

            return result;
        },
        'deepSeek': () => {
            // Start with system prompt
            const result = [{ role: 'system', content: systemPrompt }];

            // Add relevant messages (full objects with metadata)
            if (relevantMessages.length > 0) {
                relevantMessages.forEach(msg => {
                    const role = msg.senderId === process.env.AI_USER_ID ? 'assistant' : 'user';
                    const parentContent = msg.parentMessage?.content ? ` (replying to parent message by ${msg.parentMessage.sender?.displayName || 'another user'}: ${msg.parentMessage.content})` : '';
                    const content = `@${msg.sender?.displayName || 'user'} [${msg.sentAt || msg.createdAt}]: ${msg.content}${parentContent}`;
                    result.push({ role, content });
                });
            }

            // Add recent messages (might be just strings)
            if (recentMessages.length > 0) {
                recentMessages.forEach(msg => {
                    // If it's a string, treat as user message
                    if (typeof msg === 'string') {
                        result.push({ role: 'user', content: msg });
                    }
                    // If it's an object, process like relevant messages
                    else if (typeof msg === 'object') {
                        const role = msg.senderId === process.env.AI_USER_ID ? 'assistant' : 'user';
                        const parentContent = msg.parentMessage?.content ? ` (replying to parent message by ${msg.parentMessage.sender?.displayName || 'another user'}: ${msg.parentMessage.content})` : '';
                        const content = `@${msg.sender?.displayName || 'user'} [${msg.sentAt || msg.createdAt}]: ${msg.content}${parentContent}`;
                        result.push({ role, content });
                    }
                });
            }

            // Add standard messages if neither relevant nor recent messages were provided
            if (messages.length > 0 && relevantMessages.length === 0 && recentMessages.length === 0) {
                messages.forEach(msg => {
                    const role = msg.senderId === process.env.AI_USER_ID ? 'assistant' : 'user';
                    const parentContent = msg.parentMessage?.content ? ` (replying to parent message by ${msg.parentMessage.sender?.displayName || 'another user'}: ${msg.parentMessage.content})` : '';
                    const content = `@${msg.sender?.displayName || 'user'} [${msg.sentAt || msg.createdAt}]: ${msg.content}${parentContent}`;
                    result.push({ role, content });
                });
            }

            return result;
        }
    }

    return buildContext[responseModel]();
}

function generateContext({ systemPrompt, messages, responseModel = 'openAi', logger }) {
    logger.info(`Generating context for ${responseModel} model`);
    const buildContext = {
        'openAi': () => [
            { role: 'system', content: systemPrompt },
            ...messages.map(msg => {

                const role = msg.senderId === process.env.AI_USER_ID ? 'assistant' : 'user';
                const parentContent = msg.parentMessage?.content ? ` parentMessage: ${msg.parentMessage.content}` : '';
                const content = [{ type: role === 'user' ? 'input_text' : 'output_text', text: `@${msg.sender?.displayName || 'user'} [${msg.sentAt || msg.createdAt}]: ${msg.content}${parentContent}` }]
                const attachments = msg.attachments;

                const typeTag = {
                    'image': 'input_image',
                    'pdf': 'input_file'
                }

                const valueTag = {
                    'image': 'image_url',
                    'pdf': 'file_url'
                }

                if (role === 'user' && attachments?.length) attachments.forEach(ele => typeTag[ele.mediaCategory] && content.push({ type: typeTag[ele.mediaCategory], [valueTag[ele.mediaCategory]]: ele.storageUri }))

                return { role, content }
            })
        ],
        'gemini': () => [
            { role: 'system', content: systemPrompt },
            ...messages.map(msg => {

                const role = msg.senderId === process.env.AI_USER_ID ? 'assistant' : 'user';
                const parentContent = msg.parentMessage?.content ? ` parentMessage: ${msg.parentMessage.content}` : '';
                const content = [{ type: 'text', text: `@${msg.sender?.displayName || 'user'} [${msg.sentAt || msg.createdAt}]: ${msg.content}${parentContent}` }]
                // const attachments = msg.attachments;

                // if (role === 'user' && attachments?.length) attachments.forEach(ele => ele.mediaCategory === 'image' && content.push({ type: 'image_url', image_url: { url: ele.storageUri } }))
                return { role, content }
            })
        ],
        'deepSeek': () => [
            { role: 'system', content: systemPrompt },
            ...messages.map(msg => {
                const role = msg.senderId === process.env.AI_USER_ID ? 'assistant' : 'user';
                const parentContent = msg.parentMessage?.content ? ` parentMessage: ${msg.parentMessage.content}` : '';
                const content = `@${msg.sender?.displayName || 'user'} [${msg.sentAt || msg.createdAt}]: ${msg.content}${parentContent}`
                return { role, content }
            })
        ]
    }

    return buildContext[responseModel]()

}

async function openAiResponse({ io, messages, msgMeta, purpose = 'chat', logger }) {
    logger.info('Starting OpenAI response generation with context ' + messages.length);
    console.log('open Ai got these messages ');
    messages.forEach(m => console.log(m.content));

    // Initialize OpenAI client with environment variables
    const openai = getOpenAiInstance('openAi')
    const model = process.env.OPENAI_MODEL || 'gpt-4o';
    const { conversationId } = msgMeta
    // Create streaming completion
    const stream = await openai.responses.create({
        model: model,
        input: messages,
        stream: true,
        temperature: 0.7,
    });

    let completeResponse = '';

    // Process streaming response
    for await (const chunk of stream) {

        const delta = chunk.delta

        if (delta) {
            const contentChunk = delta;
            completeResponse += contentChunk;

            // Emit streaming chunk via socket
            io.to(conversationId).emit(events[purpose + 'Update'], {
                ...msgMeta,
                content: contentChunk
            });
        }

        // Handle completion
        if (chunk?.choices?.[0]?.finish_reason === 'stop') {
            break;
        }
    }

    logger.info('Completed OpenAI response generation');
    return completeResponse;

}

async function deepSeekResponse({ io, messages, msgMeta, purpose = 'chat', logger }) {
    logger.info('Starting DeepSeek response generation');
    const openai = getOpenAiInstance('deepSeek')
    const { conversationId } = msgMeta;

    const stream = await openai.chat.completions.create({
        messages,
        model: process.env.DEEPSEEK_MODEL || "deepseek-chat",
        stream: true
    });

    let completeResponse = ''

    for await (const completion of stream) {
        const contentChunk = completion.choices[0].delta.content
        completeResponse += contentChunk
        // Emit streaming chunk via socket
        io.to(conversationId).emit(events[purpose + 'Update'], {
            ...msgMeta,
            content: contentChunk
        });
    }

    logger.info('Completed DeepSeek response generation');
    return completeResponse;
}

async function geminiResponse({ io, messages, msgMeta, purpose = 'chat', logger }) {
    logger.info('Starting Gemini response generation');
    const openai = getOpenAiInstance('gemini')
    const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
    const { conversationId } = msgMeta
    // Create streaming completion
    const stream = await openai.chat.completions.create({
        messages,
        model,
        stream: true
    });

    let completeResponse = ''

    for await (const completion of stream) {
        const contentChunk = completion.choices[0].delta.content
        completeResponse += contentChunk
        // Emit streaming chunk via socket
        io.to(conversationId).emit(events[purpose + 'Update'], {
            ...msgMeta,
            content: contentChunk
        });
    }

    logger.info('Completed Gemini response generation');
    return completeResponse;

}

const hitModel = {
    'openAi': openAiResponse,
    'deepSeek': deepSeekResponse,
    'gemini': geminiResponse
}

const generatePrompt = ({ purpose, advanceSearchParam }) => {
    const prompts = {
        'chat': process.env.ORA_SPECIFIC_PROMPT || `You are an AI-participant in multi-user conversation named "ora" — the external intelligence layer of the ongoing conversation.

You receive a conversation thread between users and the system, along with a new message that includes "@ora". Your job is to generate a direct, insightful, and context-aware response in clean Markdown.

*Your Objectives:*
1. Fully understand the conversation context before responding.
2. Respond ONLY to the latest message.
3. Write in *Markdown* — use structure, clarity, and tone suitable for professional team discussions.
4. Be **insightful and **natural* — as if contributing intelligently to a live group chat.
5. *Do NOT include timestamps, usernames, or metadata* unless the message explicitly asks for them (e.g., “add timestamp”, “show who said this”, “mark the time”, etc.).
6. Maintain a tone that reflects intelligence and personality — helpful, confident, but never robotic.
7. Use Markdown features naturally:
   - *Bold* for emphasis  
   - Italics for highlights  
   - Lists (- or 1.) for structured ideas  
   - Inline code or quotes if contextually relevant  

---

*Conditional Rules:*
- If the ora_message *contains an explicit request for metadata*, include the relevant details such as:
  - Timestamp → (e.g., Sat Oct 04 2025 15:17 UTC)
  - Username → (if mentioned in the request)
- Otherwise, *omit all metadata* and start directly with your message.

---

*Output Format:*
Output *only Markdown*, with no labels, prefixes, or extra formatting.  
The result should be ready to post directly in the chat.`,

        'ideation': process.env.IDEATION_SPECIFIC_PROMPT || `Continue the conversation by building on the ideas shared. Provide creative, thought-provoking responses that inspire and extend ideas. Generate innovative ideas that build upon the existing discussion, provide multiple perspectives, encourage unconventional thinking, and suggest actionable next steps. Think creatively and help expand the conversation with fresh perspectives.`,

        'summary': process.env.SUMMARY_SPECIFIC_PROMPT || `You are an AI assistant that generates structured summaries of conversations. You will be given a conversation log with usernames, timestamps, and message content. Overall summarize the conversation in Markdown format with the following structure: - Summary:  First give a brief context aware summary of the discussion.  Actionable Items: Then List all tasks or follow-ups clearly, mentioning usernames where necessary. - Deadlines: Then Extract all explicit or implied deadlines with context. Important Rules: - Always use Markdown formatting. - Mention usernames whenever assigning actionable items or questions. - Keep the overall summary concise but detailed enough for quick understanding. - If no information is found for a section (e.g., no deadlines mentioned), explicitly state 'None.' - Do not add extra commentary—only summarize what's present in the conversation. The overall summary should not exceed more than 150 words for a period covering up to 7 days.  If the period is longer than 7 days, then for each additional period up to 7 days the summary can extend by no more than 150 words.`
    }
    const primaryPrompt = prompts[purpose] || prompts['chat']; // Default to chat if purpose not found

    if (purpose === 'summary') return primaryPrompt + ((advanceSearchParam?.fromDate !== null && advanceSearchParam?.toDate !== null) ? ` Analyze the whole chat but summarize within ${advanceSearchParam.fromDate} - ${advanceSearchParam.toDate}` : '')

    return primaryPrompt;
}

function constructSystemPrompt(title, description, messages, advanceSearchParam, purpose = 'chat', logger) {
    logger.info(`Constructing system prompt for ${purpose} purpose`);
    let prompt = process.env.ASSISTANT_PROMPT || `You are an AI assistant engaging in a multi-user conversation`;

    if (title) {
        prompt += ` titled "${title}"`;
    }

    if (description) {
        prompt += `.\n\nConversation context: ${description}`;
    }

    if (messages.length === 0) {
        prompt += `\n\nThis is the start of a new conversation. Extend the idea shared in context.`;
    } else {
        prompt += `\n\nThis conversation has ${messages.length} previous message${messages.length === 1 ? '' : 's'}. Each message you received contains username timestamp and content. Give the content only (no timestamp/username) accordingly. `;
    }

    prompt += generatePrompt({ purpose, advanceSearchParam });

    prompt += `\n\n${process.env.ASSISTANT_PROMPT_END || 'Provide thoughtful, accurate, and engaging responses. Be concise but thorough when appropriate.'}`;

    logger.info('Successfully constructed system prompt');
    return prompt;
}

function createAiStrategy(container) {
    const { logger } = container.resolve('logger');
    return {
        async generateAIResponse({
            title,
            description,
            messages = [],
            context,
            recent_messages,
            relevant_messages,
            document,
            io,
            msgMeta,
            purpose = 'chat',
            responseModel = 'openAi',
            advanceSearchParam = {},
            documentContext,
            vectorSearch = false
        }) {
            const { conversationId, id } = msgMeta;
            try {
                const dateRangeInfo = advanceSearchParam?.fromDate && advanceSearchParam?.toDate ?
                    `with date range ${advanceSearchParam.fromDate} to ${advanceSearchParam.toDate}` : '';
                const searchType = vectorSearch ? 'vector search' : 'standard search';
                logger.info(`Starting AI response generation using ${responseModel} for ${purpose} with ${searchType} ${dateRangeInfo}`);
                // Construct system prompt based on conversation context
                const systemPrompt = constructSystemPrompt(title, description, messages, advanceSearchParam, purpose, logger);

                // Prepare messages array for OpenAI API - use different context builder for vector search
                let apiMessages;
                if (vectorSearch) {
                    logger.info('Using vector search context builder');
                    apiMessages = vectorSearchContext({
                        context,
                        recent_messages,
                        relevant_messages,
                        document,
                        responseModel,
                        purpose,
                        advanceSearchParam,
                        logger,
                        title,
                        description
                    });
                } else {
                    logger.info('Using standard context builder');
                    apiMessages = generateContext({ systemPrompt, messages, responseModel, logger });
                }

                const content = await hitModel[responseModel]({ io, messages: apiMessages, msgMeta, purpose, logger })

                // Create final response object
                const finalResponse = {
                    id,
                    conversationId,
                    ...msgMeta,
                    content
                };

                logger.info('Successfully completed AI response generation');
                return finalResponse;

            } catch (error) {
                logger.error('Error generating AI response: ' + error.message);
            }
        },
        async getSdk(forModel) {
            try {
                logger.info(`Retrieving SDK instance for model: ${forModel}`);
                const sdkInstance = getOpenAiInstance(forModel);
                logger.info('Successfully retrieved SDK instance');
                return sdkInstance;
            } catch (error) {
                logger.error('Error retrieving SDK instance: ' + error.message);
                throw error;
            }
        }

    }
}

module.exports = { createAiStrategy };
