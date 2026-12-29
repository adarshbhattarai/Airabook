// functions/utils/embeddingsClient.js
// Gemini embeddings client for generating text embeddings

const { googleAI } = require('@genkit-ai/googleai');
const { ai } = require('../genkitClient');

// Spring's page search (VectorSearchService) must use the same model and dimensions.
const EMBEDDING_MODEL = 'gemini-embedding-001';
const EMBEDDING_DIMENSIONS = 768;

/**
 * Extract plain text from HTML content
 * @param {string} html - HTML content
 * @returns {string} Plain text
 */
function extractTextFromHtml(html = '') {
    if (!html || typeof html !== 'string') return '';

    return html
        .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
        .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
        .replace(/<\/(p|div|br|li|h[1-6])>/gi, ' ')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&#039;/gi, "'")
        .replace(/\s+/g, ' ')
        .trim();
}

/**
 * generateEmbeddings(input, options)
 *
 * input can be:
 *  - string
 *  - Genkit Document: { content: [{ text: "..." }, ...] }
 *  - array of parts: [{ text: "..." }, ...]
 */
async function generateEmbeddings(input, options = {}) {
    let text = "";

    // Case 1: simple string
    if (typeof input === "string") {
        text = input.trim();
    }

    // Case 2: full Document { content: [...] }
    else if (input && typeof input === "object" && Array.isArray(input.content)) {
        const texts = input.content
            .filter((part) => typeof part.text === "string" && part.text.trim())
            .map((part) => part.text.trim());

        text = texts.join("\n\n"); // handles multi-content
    }

    // Case 3: direct parts array [{ text }]
    else if (Array.isArray(input)) {
        const texts = input
            .filter((part) => typeof part.text === "string" && part.text.trim())
            .map((part) => part.text.trim());

        text = texts.join("\n\n");
    }

    if (!text) {
        throw new Error("Text is required for embeddings generation.");
    }

    const taskType = options.taskType || "RETRIEVAL_DOCUMENT";

    const result = await ai.embed({
        embedder: googleAI.embedder(EMBEDDING_MODEL),
        content: text,
        options: { taskType, outputDimensionality: EMBEDDING_DIMENSIONS },
    });

    return result[0].embedding; // number[]
}

module.exports = {
    EMBEDDING_MODEL,
    extractTextFromHtml,
    generateEmbeddings,
};
