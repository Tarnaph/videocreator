import { GoogleGenAI, Type, Modality } from "@google/genai";
import { Scene, VideoMetadata, Pace, ImageStyle, ImageModelType } from "../types";

// Audio Utilities
function pcmToWav(pcmData: Int16Array, sampleRate: number = 24000): Blob {
    const numChannels = 1;
    const byteRate = sampleRate * numChannels * 2;
    const blockAlign = numChannels * 2;
    const dataSize = pcmData.byteLength;
    const buffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buffer);
  
    const writeString = (view: DataView, offset: number, string: string) => {
      for (let i = 0; i < string.length; i++) {
        view.setUint8(offset + i, string.charCodeAt(i));
      }
    };

    writeString(view, 0, 'RIFF');
    view.setUint32(4, 36 + dataSize, true);
    writeString(view, 8, 'WAVE');
    writeString(view, 12, 'fmt ');
    view.setUint32(16, 16, true); 
    view.setUint16(20, 1, true); 
    view.setUint16(22, numChannels, true); 
    view.setUint32(24, sampleRate, true); 
    view.setUint32(28, byteRate, true); 
    view.setUint16(32, blockAlign, true); 
    view.setUint16(34, 16, true); 
    writeString(view, 36, 'data');
    view.setUint32(40, dataSize, true);
  
    const pcmBytes = new Uint8Array(pcmData.buffer);
    const dataBytes = new Uint8Array(buffer, 44);
    dataBytes.set(pcmBytes);
  
    return new Blob([buffer], { type: 'audio/wav' });
}

function base64ToPCM(base64: string): Int16Array {
    const binaryString = atob(base64);
    const len = binaryString.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    return new Int16Array(bytes.buffer);
}

// Service Logic
// Initial instance for text tasks (environment key is usually sufficient here, 
// but for mixed usage we should be careful to re-instantiate if keys change dynamically)
let ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

async function retryOperation<T>(operation: () => Promise<T>, maxRetries = 3, initialDelay = 2000): Promise<T> {
    let delay = initialDelay;
    for (let i = 0; i < maxRetries; i++) {
        try {
            // Always refresh the instance before operation to catch any new API keys injected by the UI
            ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
            return await operation();
        } catch (error: any) {
            if (i === maxRetries - 1) throw error;
            console.warn(`Retrying operation... attempt ${i + 1}. Error: ${error.message}`);
            await new Promise(resolve => setTimeout(resolve, delay));
            delay *= 2;
        }
    }
    throw new Error("Operation failed");
}

export const generateScript = async (topic: string, durationMinutes: number, pace: Pace = 'normal') => {
  let scenesPerMinute = 6; // Default
  if (pace === 'dynamic') scenesPerMinute = 12;
  if (pace === 'frenetic') scenesPerMinute = 20;

  const estimatedScenes = Math.max(3, Math.ceil(durationMinutes * scenesPerMinute));
  
  let paceInstruction = "";
  if (pace === 'auto') {
      paceInstruction = "Analyze the topic and choose the most engaging pacing (fast or slow). Adjust scene count accordingly.";
  } else {
      paceInstruction = `The pace is "${pace}", so keep narrations concise to fit the scene count.`;
  }
  
  const prompt = `Write a video script about "${topic}". 
  The video should be approximately ${durationMinutes} minutes long.
  Target approximately ${estimatedScenes} scenes (but adjust if needed for flow). 
  ${paceInstruction}
  Each scene must have a "narration" (the spoken text) and a "visualPrompt".
  IMPORTANT: The "visualPrompt" must be HIGHLY DETAILED, describing the scenery, characters, lighting, camera angle, and context.
  CRITICAL: If the topic involves historical events or a specific timeline, you MUST include the specific Date (Day Month Year) relevant to that scene explicitly within the "visualPrompt".
  Write the "visualPrompt" in the SAME LANGUAGE as the narration.
  Return ONLY a JSON array.`;

  return retryOperation(async () => {
    const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
        config: {
            responseMimeType: "application/json",
            responseSchema: {
                type: Type.ARRAY,
                items: {
                    type: Type.OBJECT,
                    properties: {
                        narration: { type: Type.STRING },
                        visualPrompt: { type: Type.STRING }
                    },
                    required: ["narration", "visualPrompt"]
                }
            }
        }
    });

    const text = response.text;
    return text ? JSON.parse(text) : [];
  });
};

export const formatScript = async (text: string, pace: Pace = 'normal') => {
    let paceInstruction = "Analyze the text and split it into logical video scenes.";
    if (pace === 'frenetic') paceInstruction = "Split the text into many short, fast-paced scenes (approx 3-5 seconds each) for high energy.";
    else if (pace === 'dynamic') paceInstruction = "Split the text into engaging, dynamic scenes (approx 5-8 seconds each).";
    else if (pace === 'normal') paceInstruction = "Split the text into standard paced scenes (approx 10-15 seconds each).";
    else if (pace === 'auto') paceInstruction = "Analyze the text tone and content. Automatically decide the best scene density.";

    const prompt = `${paceInstruction}
    For each scene, provide the "narration" (the text exactly as written in that part) and generate a "visualPrompt".
    IMPORTANT: The "visualPrompt" must be HIGHLY DETAILED, describing the environment, lighting, camera angle, and specific details of the scene.
    CRITICAL: If the text refers to historical events, explicitly include the specific Date (Day Month Year) in the "visualPrompt" text.
    Write the "visualPrompt" in the SAME LANGUAGE as the narration.
    
    Raw Text: "${text}"
    
    Return ONLY a JSON array.`;

    return retryOperation(async () => {
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: prompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.ARRAY,
                    items: {
                        type: Type.OBJECT,
                        properties: {
                            narration: { type: Type.STRING },
                            visualPrompt: { type: Type.STRING }
                        },
                        required: ["narration", "visualPrompt"]
                    }
                }
            }
        });

        const resultText = response.text;
        return resultText ? JSON.parse(resultText) : [];
    });
};

export const generateMetadata = async (scenes: Scene[]) => {
    const fullScript = scenes.map(s => s.narration).join(' ');
    const prompt = `Analyze the following video script and generate optimized metadata for social media (YouTube/TikTok).
    
    Script: "${fullScript}"
    
    Return a JSON object with:
    - "title": A catchy, clickbaity title (max 60 chars).
    - "description": A compelling video description (max 300 chars).
    - "hashtags": An array of 5-8 relevant hashtags (e.g. #AI, #Tech).
    `;

    return retryOperation(async () => {
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: prompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        title: { type: Type.STRING },
                        description: { type: Type.STRING },
                        hashtags: { type: Type.ARRAY, items: { type: Type.STRING } }
                    },
                    required: ["title", "description", "hashtags"]
                }
            }
        });
        
        const text = response.text;
        return text ? JSON.parse(text) : null;
    });
};

export const rewriteNarrations = async (scenes: Scene[], tone: string) => {
    const simplifiedScenes = scenes.map(s => ({ id: s.id, text: s.narration }));
    const prompt = `Rewrite the narration for each scene in the following list to match a "${tone}" tone. 
    Keep the length roughly the same. 
    Return ONLY a JSON array of objects with "id" (matching input) and "newText" (the rewritten narration).
    
    Input: ${JSON.stringify(simplifiedScenes)}`;

    return retryOperation(async () => {
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: prompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.ARRAY,
                    items: {
                        type: Type.OBJECT,
                        properties: {
                            id: { type: Type.STRING },
                            newText: { type: Type.STRING }
                        },
                        required: ["id", "newText"]
                    }
                }
            }
        });
        
        const text = response.text;
        return text ? JSON.parse(text) : [];
    });
};

export const generateImage = async (
    prompt: string, 
    aspectRatio: '16:9' | '9:16', 
    style: ImageStyle, 
    modelType: ImageModelType = 'standard',
    referenceImage?: string | null
) => {
    let stylePrompt = '';
    
    if (style === ImageStyle.DOCUMENTARY_MILITARY_BR) {
        // Specific complex prompt for the requested style with Strict Date handling
        const suffix = "Fotografia no estilo documental militar brasileiro anos 70/80, com cores desbotadas, textura granulada de filme analógico, luz central de flash, ambiente de madeira rústica, uniformes verdes tradicionais, atmosfera nostálgica e realista, como foto de revista histórica das Forças Armadas do Brasil. Inclua carimbo de data analógica no canto inferior direito da imagem qunado uma data for mencionada, com números em fonte digital típica dos anos 70/80 (vermelho, laranja ou amarelo). IMPORTANTE: Se o prompt mencionar uma data (dia/mês/ano), use EXATAMENTE essa data no carimbo. NÃO invente datas se uma específica for fornecida.";
        stylePrompt = `${prompt}. ${suffix}`;
    } else if (style === ImageStyle.VINTAGE_BW) {
        // Vintage Black & White style
        const suffix = "Fotografia em preto-e-branco (P&B) autêntica, estilo início do século XX ou vintage retrô. Apenas tons de cinza, sem cor. Granulação natural de filme, textura de papel envelhecido, iluminação de época e atmosfera nostálgica. Alta resolução.";
        stylePrompt = `${prompt}. ${suffix}`;
    } else {
        stylePrompt = `Style: ${style}. ${prompt}, high quality, detailed`;
    }

    if (referenceImage) {
        stylePrompt = `Use the attached image as the visual reference for the main character/person/subject in this scene. Maintain facial features, clothing style, and general appearance of the reference person. Scene Context: ${stylePrompt}`;
    }
    
    // Determine model name based on selection
    const modelName = modelType === 'pro' 
        ? 'gemini-3-pro-image-preview'  // Nano Banana Pro
        : 'gemini-2.5-flash-image';     // Standard

    return retryOperation(async () => {
        // IMPORTANT: Create a new instance right before the call to ensure 
        // it picks up the user-selected API key if they just switched to Pro.
        const currentAi = new GoogleGenAI({ apiKey: process.env.API_KEY });

        const config: any = {
            imageConfig: {
                aspectRatio: aspectRatio,
            }
        };

        // Only Pro supports imageSize configuration
        if (modelType === 'pro') {
            config.imageConfig.imageSize = '1K';
        }

        const parts: any[] = [];
        
        // Handle Reference Image
        if (referenceImage) {
             const matches = referenceImage.match(/^data:(.+);base64,(.+)$/);
             if (matches) {
                 const mimeType = matches[1];
                 const data = matches[2];
                 parts.push({
                     inlineData: {
                         mimeType: mimeType,
                         data: data
                     }
                 });
             }
        }

        // Add text prompt
        parts.push({ text: stylePrompt });

        const response = await currentAi.models.generateContent({
            model: modelName,
            contents: { parts: parts },
            config: config
        });
        
        for (const part of response.candidates?.[0]?.content?.parts || []) {
            if (part.inlineData) {
                const base64EncodeString = part.inlineData.data;
                return `data:image/png;base64,${base64EncodeString}`;
            }
        }
        throw new Error("No image generated in response");
    }, 3, 4000);
};

export const generateSpeech = async (text: string, voiceName: string) => {
    return retryOperation(async () => {
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash-preview-tts',
            contents: { parts: [{ text }] },
            config: {
                responseModalities: [Modality.AUDIO],
                speechConfig: {
                    voiceConfig: {
                        prebuiltVoiceConfig: { voiceName }
                    }
                }
            }
        });

        const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        
        if (!base64Audio) throw new Error("No audio generated");

        const pcmData = base64ToPCM(base64Audio);
        const wavBlob = pcmToWav(pcmData, 24000); // 24kHz is standard for Gemini TTS
        return URL.createObjectURL(wavBlob);
    });
};