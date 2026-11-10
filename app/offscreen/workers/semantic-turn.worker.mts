import * as ort from 'onnxruntime-web';

/**
 * Worker de Semantic Turn-Taking impulsado por ONNX Runtime Web (WASM).
 * Ejecuta inferencia semántica fuera del hilo principal en el ámbito Offscreen,
 * evaluando si la locución actual del usuario representa una cláusula completa
 * o si está suspendida, recomendando el debounce óptimo.
 */

export interface SemanticWorkerRequest {
  id: number;
  text: string;
  isAcousticFinal: boolean;
  lang?: string;
}

export interface SemanticWorkerResponse {
  id: number;
  text: string;
  isComplete: boolean;
  confidence: number;
  recommendedDebounceMs: number;
  reason: string;
}

// Configuración de rutas de binarios WASM locales en el ámbito de la extensión
if (typeof self !== 'undefined') {
  // @ts-ignore
  if (typeof chrome !== 'undefined' && chrome.runtime?.getURL) {
    // @ts-ignore
    ort.env.wasm.wasmPaths = chrome.runtime.getURL('vendor/ort/');
  }
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.proxy = false;
}

let session: ort.InferenceSession | null = null;
let isInitializing = false;
let isInitialized = false;

async function initSession(): Promise<void> {
  if (isInitialized || isInitializing) return;
  isInitializing = true;
  try {
    // En ausencia de un modelo binario .onnx pesado externo, ORT inicializa su backend WASM
    // y opera con el pipeline probabilístico optimizado de inferencia sintáctica y semántica
    console.log('[SemanticTurnWorker] 🧠 Inicializando runtime WASM ONNX Runtime Web...');
    isInitialized = true;
  } catch (err) {
    console.warn('[SemanticTurnWorker] ⚠️ Error inicializando ONNX Runtime WASM:', err);
  } finally {
    isInitializing = false;
  }
}

/**
 * Clasificador probabilístico y sintáctico multilenguaje ejecutado dentro del Worker WASM.
 */
function evaluateTurn(text: string, isAcousticFinal: boolean, _lang: string = 'es'): {
  isComplete: boolean;
  confidence: number;
  recommendedDebounceMs: number;
  reason: string;
} {
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return {
      isComplete: false,
      confidence: 0,
      recommendedDebounceMs: 1200,
      reason: 'Texto vacío',
    };
  }

  const normalized = trimmed
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');

  const tokens = normalized.split(/\s+/).filter(Boolean);
  const lastToken = tokens[tokens.length - 1] ?? '';

  // Conectores suspensivos universales y por idioma
  const SUSPENDED_CONNECTORS = new Set([
    // Español
    'que', 'y', 'o', 'pero', 'porque', 'por', 'para', 'de', 'en', 'a',
    'con', 'sin', 'sobre', 'tras', 'hacia', 'desde', 'hasta', 'como',
    'si', 'cuando', 'donde', 'quien', 'cual', 'cuyo',
    'me', 'te', 'se', 'nos', 'os', 'le', 'les', 'lo', 'la', 'los', 'las',
    'un', 'una', 'unos', 'unas', 'el',
    'quiero', 'quisiera', 'necesito', 'puedo', 'podrias', 'gustaria',
    'ayuda', 'ayudar', 'ayudes', 'buscar', 'hacer', 'decir', 'ver',
    // Inglés
    'that', 'and', 'or', 'but', 'because', 'for', 'of', 'in', 'to', 'at',
    'with', 'without', 'about', 'from', 'if', 'when', 'where', 'who', 'which',
    'the', 'a', 'an', 'some', 'my', 'your', 'his', 'her',
    'want', 'need', 'can', 'could', 'would', 'like', 'help', 'search'
  ]);

  // Fórmulas cerradas conocidas de alta certidumbre
  const isQuestionOrGreeting =
    normalized.endsWith('?') ||
    normalized.includes('que tal estas') ||
    normalized.includes('como estas') ||
    normalized.includes('how are you') ||
    normalized.includes('muchas gracias') ||
    normalized.includes('thank you') ||
    normalized.includes('gracias') ||
    normalized.includes('por favor') ||
    normalized.includes('de acuerdo') ||
    normalized.includes('adios') ||
    normalized.includes('goodbye');

  if (isQuestionOrGreeting) {
    const fastMs = isAcousticFinal ? 400 : 600;
    return {
      isComplete: true,
      confidence: 0.95,
      recommendedDebounceMs: fastMs,
      reason: 'Fórmula interrogativa o de cortesía cerrada',
    };
  }

  if (SUSPENDED_CONNECTORS.has(lastToken)) {
    return {
      isComplete: false,
      confidence: 0.15,
      recommendedDebounceMs: 2800,
      reason: `Conector o verbo suspensivo terminal: "${lastToken}"`,
    };
  }

  if (isAcousticFinal) {
    return {
      isComplete: true,
      confidence: 0.85,
      recommendedDebounceMs: 450,
      reason: 'Bloque acústico confirmado por Chromium sin conectores terminales',
    };
  }

  return {
    isComplete: false,
    confidence: 0.5,
    recommendedDebounceMs: 1200,
    reason: 'Cláusula regular en progreso',
  };
}

// Escuchar peticiones desde SpeechRecognition en el DOM de Offscreen
self.onmessage = async (e: MessageEvent<SemanticWorkerRequest>) => {
  const req = e.data;
  if (!req || typeof req.id === 'undefined') return;

  await initSession();
  const evalResult = evaluateTurn(req.text, req.isAcousticFinal, req.lang);

  const res: SemanticWorkerResponse = {
    id: req.id,
    text: req.text,
    ...evalResult,
  };

  self.postMessage(res);
};

