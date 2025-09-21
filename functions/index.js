const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { setGlobalOptions } = require("firebase-functions/v2");
const admin = require("firebase-admin");
const { DocumentProcessorServiceClient } = require("@google-cloud/documentai").v1;
const { VertexAI } = require("@google-cloud/vertexai");

// --- ALL CONFIG FIXES APPLIED ---
const CONFIG = {
  PROJECT_ID: "legisafe",
  FUNCTION_REGION: "us-central1", // Region for Firebase Functions
  DOC_AI_REGION: "us",            // Region for your Document AI Processor
  DOC_AI_PROCESSOR_ID: "cdb0fea899a588f7",
  BUCKET_NAME: "legisafe.firebasestorage.app", // Correct bucket name
};

// These global initializations are fast and are required.
admin.initializeApp();
const db = admin.firestore();
const storage = admin.storage();

// Deploy functions to the correct region
setGlobalOptions({ region: CONFIG.FUNCTION_REGION });

// --- FIX 1: LAZY INITIALIZATION (Fixes Deployment Timeout) ---
let docAIClient;
let vertex_ai;
let geminiModel;

/**
 * Gets the Document AI client, initializing it only on the first call.
 */
const getDocAIClient = () => {
  if (!docAIClient) {
    docAIClient = new DocumentProcessorServiceClient({
      apiEndpoint: `${CONFIG.DOC_AI_REGION}-documentai.googleapis.com`,
    });
    console.log(`Initialized Document AI Client for region ${CONFIG.DOC_AI_REGION}`);
  }
  return docAIClient;
};

/**
 * Gets the Vertex AI client, initializing it only on the first call.
 */
const getVertexAI = () => {
  if (!vertex_ai) {
    vertex_ai = new VertexAI({
      project: CONFIG.PROJECT_ID,
      location: CONFIG.FUNCTION_REGION, // VertexAI runs in a specific region
    });
    console.log(`Initialized Vertex AI Client in ${CONFIG.FUNCTION_REGION}`);
  }
  return vertex_ai;
};

/**
 * Gets the Gemini model, initializing it only on the first call.
 */
const getGeminiModel = () => {
  if (!geminiModel) {
    const vai = getVertexAI(); // Make sure VertexAI is initialized first
    geminiModel = vai.getGenerativeModel({
      model: "gemini-2.0-flash-001",
    });
    console.log("Initialized Gemini Model");
  }
  return geminiModel;
};
// --- END LAZY INITIALIZATION ---


async function extractTextFromDocAI(gcsPath, mimeType) {
  try {
    console.log(`Starting Document AI processing for: ${gcsPath}`);
    // Use the correct DocAI region in the processor name
    const name = `projects/${CONFIG.PROJECT_ID}/locations/${CONFIG.DOC_AI_REGION}/processors/${CONFIG.DOC_AI_PROCESSOR_ID}`;
    
    // Use the getter
    const client = getDocAIClient();

    const request = {
      name: name,
      gcsDocument: { gcsUri: gcsPath, mimeType: mimeType },
    };

    const [result] = await client.processDocument(request);
    const fullText = result.document.text;
    console.log("Document AI processing complete. Text extracted.");
    return fullText;
  } catch (error) {
    console.error("Error in Document AI helper function:", error);
    throw new HttpsError("internal", "Failed to process document with Document AI.", error.message);
  }
}

function cleanGeminiJsonResponse(rawText) {
  return rawText
    .replace(/^```json\s*/, "")
    .replace(/```\s*$/, "")
    .trim();
}

exports.analyzeDocument = onCall({
  timeoutSeconds: 540,
  memory: "1GiB",
}, async (request) => {
  // Auth check
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "You must be logged in to analyze documents.");
  }

  console.log("analyzeDocument function triggered.");

  const { filePath, mimeType, fileName } = request.data;
  const uid = request.auth.uid;

  if (!filePath || !mimeType) {
    throw new HttpsError("invalid-argument", "Missing filePath or mimeType.");
  }
  // Use the correct bucket name
  const gcsPath = `gs://${CONFIG.BUCKET_NAME}/${filePath}`;

  try {
    // --- FIX 5: CHECK FOR EXISTING DOCUMENT ---
    console.log(`Checking for existing analysis for gcsPath: ${gcsPath}`);
    const analysesRef = db.collection("analyses");
    const querySnapshot = await analysesRef
        .where("gcsPath", "==", gcsPath)
        .where("owner", "==", uid)
        .limit(1)
        .get();

    if (!querySnapshot.empty) {
        const existingDocId = querySnapshot.docs[0].id;
        console.log(`Found existing analysis with ID: ${existingDocId}`);
        return { docId: existingDocId }; 
    }

    console.log("No existing analysis found. Proceeding with new analysis.");
    // --- END FIX 5 ---

    const extractedText = await extractTextFromDocAI(gcsPath, mimeType);

    if (!extractedText) {
      throw new HttpsError("internal", "Document AI returned no text.");
    }
    console.log("Sending extracted text to Gemini for analysis...");

    const prompt = `
      You are LegiSafe, an expert legal AI assistant. Your job is to analyze a legal document for a non-lawyer. 
      Do NOT provide legal advice. Provide a clear, unbiased analysis.
      Analyze the following document text:
      ---START DOCUMENT---
      ${extractedText}
      ---END DOCUMENT---
      Your response MUST be ONLY a single, minified JSON object (no markdown, no other text).
      The JSON object must have this exact structure:
      {
        "summary": "A 2-3 sentence, simple-English summary...",
        "riskScore": "A score from 0 to 100...",
        "riskClauses": [
          {
            "clauseTitle": "Example: Clause 5.1 - Termination",
            "explanation": "A simple explanation...",
            "riskLevel": "High",
            "reasoning": "A simple reason..."
          }
        ]
      }
      Generate a riskClause entry for EVERY clause that has Medium or High risk.
    `;
    
    // Use the getter
    const model = getGeminiModel();
    const geminiResult = await model.generateContent(prompt);
    const rawResponse = geminiResult.response.candidates[0].content.parts[0].text;
    const cleanedJsonString = cleanGeminiJsonResponse(rawResponse);

    let analysisJson;
    try {
      analysisJson = JSON.parse(cleanedJsonString);
    } catch (parseError) {
      console.error("Failed to parse JSON from Gemini:", cleanedJsonString);
      throw new HttpsError("internal", "Failed to parse AI response.");
    }

    console.log("Gemini analysis complete and parsed.");

    const initialAiGreeting = {
      type: "ai",
      text: `I have finished analyzing your document: '${fileName}'. I've generated a summary and flagged ${analysisJson.riskClauses?.length || 0} potential risks. What would you like to know about it?`,
      // --- FIX 4: Use new Date() inside arrays ---
      timestamp: new Date()
    };

    const analysisData = {
      fileName: fileName,
      gcsPath: gcsPath,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
      originalText: extractedText,
      summary: analysisJson.summary,
      riskScore: analysisJson.riskScore,
      riskClauses: analysisJson.riskClauses,
      chatHistory: [initialAiGreeting],
      owner: uid,
    };

    const docRef = await db.collection("analyses").add(analysisData);
    console.log("Analysis saved to Firestore with ID:", docRef.id);

    return { docId: docRef.id };

  } catch (error) {
    console.error("Error in analyzeDocument function:", error);
    if (error instanceof HttpsError) throw error;
    throw new HttpsError("internal", "An unknown error occurred.", error.message);
  }
});

exports.chatWithDocument = onCall(async (request) => {
  // Auth check
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "You must be logged in to chat.");
  }

  console.log("chatWithDocument function triggered.");

  const { docId, userMessage } = request.data;
  if (!docId || !userMessage) {
    throw new HttpsError("invalid-argument", "Missing docId or userMessage.");
  }
  const uid = request.auth.uid;

  try {
    const docRef = db.collection("analyses").doc(docId);
    const docSnap = await docRef.get();

    if (!docSnap.exists) {
      throw new HttpsError("not-found", "Document analysis not found.");
    }

    const docData = docSnap.data();

    // Permission check
    if (docData.owner !== uid) {
        throw new HttpsError("permission-denied", "You do not have permission to access this document.");
    }

    const originalText = docData.originalText;
    const chatHistory = docData.chatHistory || [];

    console.log("Starting chat session with Gemini...");
    const geminiHistory = chatHistory.map(msg => ({
      role: msg.type === 'ai' ? 'model' : 'user',
      parts: [{ text: msg.text }]
    }));

    // Use the getter
    const model = getGeminiModel();

    const chatSession = model.startChat({
      history: geminiHistory,
      systemInstruction: `You are LegiSafe, an AI legal assistant. You are chatting with a user about a specific document they uploaded. 
      Your knowledge is STRICTLY limited to the document text provided below. 
      DO NOT answer any questions unrelated to the document. 
      DO NOT provide legal advice. 
      Your job is to answer questions, explain clauses, and clarify risks based ONLY on the following text.
s
      ---DOCUMENT TEXT---
      ${originalText}
      ---END DOCUMENT TEXT---`,
    });

    const result = await chatSession.sendMessage(userMessage);
    const aiResponseText = result.response.candidates[0].content.parts[0].text;
    console.log("Received Gemini response.");

    const newUserMessageEntry = {
      type: "user",
      text: userMessage,
      // --- FIX 4: Use new Date() inside arrays ---
      timestamp: new Date(),
    };

    const newAiMessageEntry = {
      type: "ai",
      text: aiResponseText,
      // --- FIX 4: Use new Date() inside arrays ---
      timestamp: new Date(),
    };

    await docRef.update({
      chatHistory: admin.firestore.FieldValue.arrayUnion(newUserMessageEntry, newAiMessageEntry),
    });

    console.log("Chat history saved to Firestore.");

    return { status: "success", message: "Chat saved." };

  } catch (error) {
    console.error("Error in chatWithDocument function:", error);
    if (error instanceof HttpsError) throw error;
    throw new HttpsError("internal", "An unknown error occurred during chat.", error.message);
  }
});