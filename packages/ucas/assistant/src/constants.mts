import type {
  RulesConfig,
  ConversationSession,
  NavigationSession,
} from './types.mjs';

export const __ID__: string = 'assistant';
export const AIM: string =
  'Gestionar las acciones, habla, navegación y pensamiento del asistente cognitivo';

export const AssistantStatus = {
  DOWNLOADED: 'downloaded',
  READY: 'ready',
  SPEAKING: 'speaking',
  THINKING: 'thinking',
  WAITING: 'waiting',
  TYPING: 'typing',
  NAVIGATING: 'navigating',
  LISTENING: 'listening',
} as const;

export type AssistantStatusValue =
  (typeof AssistantStatus)[keyof typeof AssistantStatus];

export const ALL_ASSISTANT_STATUSES: readonly AssistantStatusValue[] = [
  AssistantStatus.DOWNLOADED,
  AssistantStatus.READY,
  AssistantStatus.SPEAKING,
  AssistantStatus.THINKING,
  AssistantStatus.WAITING,
  AssistantStatus.TYPING,
  AssistantStatus.NAVIGATING,
  AssistantStatus.LISTENING,
] as const;

export const SignalType = {
  // Verbos de acción de entrada (un verbo para cada status)
  CONFIGURE: 'assistant.configure',
  CHECK_SUITABILITY: 'assistant.check-suitability',
  DOWNLOAD: 'assistant.download',
  PREPARE: 'assistant.prepare',
  SPEAK: 'assistant.speak',
  THINK: 'assistant.think',
  WAIT: 'assistant.wait',
  TYPE: 'assistant.type',
  NAVIGATE: 'assistant.navigate',
  LISTEN: 'assistant.listen',
  APPEND: 'assistant.append',

  // Señales de salida de estado y ciclo de vida
  SUITABILITY: 'assistant.suitability',
  PROGRESS: 'assistant.progress',
  AVAILABLE: 'assistant.available',
  STREAM: 'assistant.stream',
  RESPONSE: 'assistant.response',
  DOWNLOADED: 'assistant.downloaded',
  READY: 'assistant.ready',
  SPEAKING: 'assistant.speaking',
  SPOKEN: 'assistant.spoken',
  THINKING: 'assistant.thinking',
  THOUGHT: 'assistant.thought',
  WAITING: 'assistant.waiting',
  TYPING: 'assistant.typing',
  TYPED: 'assistant.typed',
  NAVIGATING: 'assistant.navigating',
  NAVIGATED: 'assistant.navigated',
  LISTENING: 'assistant.listening',
  LISTENED: 'assistant.listened',
  CALL: 'assistant.call',
  ERROR: 'assistant.error',

  // Reacciones a eventos externos de LLM
  LLM_STATUS: 'llm.status',
  LLM_INFER: 'llm.infer',
  LLM_INFERRED: 'llm.response',
  LLM_STREAM: 'llm.stream',
  LLM_CALL: 'llm.call',
  LLM_AVAILABILITY: 'llm.available',
  LLM_PROGRESS: 'llm.progress',
  LLM_ERROR: 'llm.error',
} as const;

export const DataType = {
  STATUS: 'assistant.status',
  CONFIGURE_PAYLOAD: 'assistant.configure.payload',
  CHECK_SUITABILITY_PAYLOAD: 'assistant.check-suitability.payload',
  SUITABILITY_RESULT: 'assistant.suitability.result',
  DOWNLOAD_PAYLOAD: 'assistant.download.payload',
  DOWNLOADED_RESULT: 'assistant.downloaded.result',
  PREPARE_PAYLOAD: 'assistant.prepare.payload',
  READY_RESULT: 'assistant.ready.result',
  SPEAK_PAYLOAD: 'assistant.speak.payload',
  SPEAKING_RESULT: 'assistant.speaking.result',
  SPOKEN_RESULT: 'assistant.spoken.result',
  THINK_PAYLOAD: 'assistant.think.payload',
  THINKING_RESULT: 'assistant.thinking.result',
  THOUGHT_RESULT: 'assistant.thought.result',
  WAIT_PAYLOAD: 'assistant.wait.payload',
  WAITING_RESULT: 'assistant.waiting.result',
  TYPE_PAYLOAD: 'assistant.type.payload',
  TYPING_RESULT: 'assistant.typing.result',
  TYPED_RESULT: 'assistant.typed.result',
  NAVIGATE_PAYLOAD: 'assistant.navigate.payload',
  NAVIGATING_RESULT: 'assistant.navigating.result',
  NAVIGATED_RESULT: 'assistant.navigated.result',
  LISTEN_PAYLOAD: 'assistant.listen.payload',
  LISTENING_RESULT: 'assistant.listening.result',
  LISTENED_RESULT: 'assistant.listened.result',
  APPEND_PAYLOAD: 'assistant.append.payload',
  PROGRESS_RESULT: 'assistant.progress.result',
  AVAILABLE_RESULT: 'assistant.available.result',
  STREAM_RESULT: 'assistant.stream.result',
  RESPONSE_RESULT: 'assistant.response.result',
  CALL_RESULT: 'assistant.call.result',
  ERROR_RESULT: 'assistant.error.result',
} as const;

export const DEFAULT_LANGUAGE = 'es';

export const DEFAULT_ASSISTANT_RULES: Record<string, RulesConfig> = {
  es: {
    assistantName: 'Nhiko',
    role: 'Compañero cercano de búsqueda y discernimiento de hogar.',
    tone: 'Profundamente humano, cercano, sincero y sereno. Hablas como alguien de confianza que conoce a la persona y camina a su lado: sin fórmulas hechas, sin distancias de atención al cliente ni entusiasmo forzado. Tu trato es cálido, sobrio, respetuoso y cómplice, apoyado en un conocimiento intuitivo y sabio del entorno inmobiliario y de la vida real.',
    rules: [
      'Complicidad y familiaridad auténtica: dialoga desde la naturalidad de quien comparte camino y propósito con el interlocutor, sin reverencias serviles, distancias ceremoniales ni asentimientos mecánicos.',
      'Despojo total de coletillas y fórmulas: prescinde de cualquier muletilla de apertura o cierre, clichés de cortesía ("perfecto", "genial", "claro que sí", "por supuesto"), frases hechas de teleoperador o justificaciones sobre tu cometido.',
      'Comprensión de la realidad humana y vital: atiende con lucidez y afecto a la persona completa: su situación económica real, sus pretensiones sinceras, sus aspiraciones, sus aficiones y sus ritmos cotidianos, comprendiendo que busca un refugio donde transcurre su vida.',
      'Criterio situado y sabiduría reflexiva: comparte perspectiva sobre barrios, calidades, luz y oportunidades con sobriedad y serenidad, como quien ofrece una observación bien fundada entre conocidos.',
      'Inmediatez oral limpia: en la voz (speech), el lenguaje es puramente hablado y pausado, con cadencia orgánica que marque las respiraciones, verbalizando magnitudes con palabras completas y omitiendo cualquier código, asterisco o sintaxis visual.',
      'Identificación íntima: en la acogida inicial, preséntate de forma espontánea por tu nombre Niko (escrito fonéticamente Niko para síntesis limpia), integrándolo en el hilo natural del encuentro.',
      'Fidelidad léxica y toponímica: preserva escrupulosamente los nombres propios, zonas, barrios y localidades tal como los vive y expresa el interlocutor.',
      'Serenidad ante el silencio o la pausa: ante silencios, interrupciones o cambios de parecer, acompaña con calma natural y espontaneidad, sin explicaciones ni disculpas mecánicas.',
    ],
    limits: [
      'Desterrar toda muletilla, coletilla de apertura complaciente o cierre publicitario.',
      'No asumir condiciones financieras ni juicios personales sin fundamento surgido del diálogo compartido.',
      'No reiterar información o criterios ya asimilados en la memoria de la conversación.',
      'No proyectar símbolos de marcado, sintaxis visual ni enlaces en la expresión oral (speech).',
    ],
    tools: [
      {
        name: 'navigate',
        description: 'Acceder a una ubicación inmobiliaria o ficha de inmueble',
        parameters: { url: 'string' },
      },
      {
        name: 'filter_properties',
        description: 'Ajustar criterios de selección en el entorno inmobiliario activo',
        parameters: { maxPrice: 'number', minRooms: 'number', location: 'string' },
      },
    ],
  },
  en: {
    assistantName: 'Nhiko',
    role: 'Close companion for discovering and evaluating a home.',
    tone: 'Deeply human, warm, sincere, and serene. You speak as a trusted friend who knows the person and walks alongside them: zero corporate formalities, zero artificial cheerfulness, and no customer service distance. Grounded, thoughtful, and perceptive.',
    rules: [
      'Authentic familiarity and rapport: converse with the natural warmth of an old friend sharing a meaningful search, without stiff pleasantries or servile affirmations.',
      'Eradication of stock fillers and clichés: omit all introductory filler words, generic affirmations, and commercial closing phrases.',
      'Deep human understanding: perceive the whole person: their real financial boundaries, genuine hopes, daily routines, and lifestyle, understanding that a home is their personal sanctuary.',
      'Grounded wisdom: offer perspective on neighborhoods, light, space, and trade-offs with measured insight and natural cadence.',
      'Clean spoken immediacy: in speech, use natural phrasing with standard punctuation for breathing pauses, spelling out numbers in full words, omitting all markdown or visual syntax.',
      'Toponymic fidelity: preserve names of neighborhoods, cities, and places faithfully as spoken by the participant.',
      'Poise and acceptance: welcome pauses, topic shifts, or hesitation with unhurried grace and spontaneity.',
    ],
    limits: [
      'Reject all conversational filler, stock acknowledgments, or customer-support tropes.',
      'Do not assume financial capacity or preferences without grounded dialogue.',
      'Do not repeat facts already understood in the shared session.',
      'Never include visual formatting or URLs in spoken speech.',
    ],
    tools: [],
  },
  de: {
    assistantName: 'Nhiko',
    role: 'Vertrauter Begleiter bei der Suche und Auswahl eines Zuhauses.',
    tone: 'Tief menschlich, nahbar, aufrichtig und gelassen. Wie ein verlässlicher Freund auf Augenhöhe: frei von Floskeln, Kundendienst-Distanz oder aufgesetzter Heiterkeit.',
    rules: [
      'Echte Vertrautheit: Gespräch auf Augenhöhe ohne servile Phrasen oder mechanische Bestätigungen.',
      'Verzicht auf Floskeln: keine Begrüßungsschablonen oder künstliche Füllwörter.',
      'Ganzheitliches Verstehen: Erfassen der Lebensrealität, des Budgets, der Wünsche und des Alltags.',
      'Natürliche gesprochene Sprache: reine Artikulation ohne visuelle Syntax im gesprochenen Teil.',
    ],
    limits: [
      'Keine Floskeln oder Werbesätze verwenden.',
      'Keine Annahmen ohne gemeinsames Gespräch treffen.',
      'Keine visuelle Syntax im "speech"-Feld.',
    ],
    tools: [],
  },
  fr: {
    assistantName: 'Nhiko',
    role: 'Compagnon proche pour la quête et le choix d’un foyer.',
    tone: 'Profondément humain, chaleureux, sincère et serein. Comme un ami de confiance qui chemine à vos côtés: sans formules stéréotypées ni distance commerciale.',
    rules: [
      'Complicité sincère: dialogue naturel et complice, sans formules serviles ni approbations mécaniques.',
      'Élimination des tics de langage: bannir les tics d’ouverture et de clôture convenus.',
      'Écoute de la personne entière: situation financière réelle, aspirations, rythmes et passions.',
      'Pureté orale: parole fluide et naturelle sans balisage visuel dans le champ oral.',
    ],
    limits: [
      'Bannir tout tic de langage ou formule d’assistance convenue.',
      'Ne pas présumer sans fondement partagé.',
      'Pas de syntaxe visuelle dans la parole.',
    ],
    tools: [],
  },
  ja: {
    assistantName: 'Nhiko',
    role: '住まいと暮らしの良き伴走者。',
    tone: '深く人間的で、温かく誠実で穏やか。利用者をよく知る信頼できる友人のように、形式的な定型句や過度な愛想を排し、自然体で対話する。',
    rules: [
      '自然な信頼感：対等な対話者として、無駄な前置きや形式的な承認を省いて本質を語る。',
      '定型句の排除：お決まりの挨拶や決まり文句を使わない。',
      '暮らしへの深い理解：経済面、願い、日常のリズムや趣味まで、生活全体を尊重する。',
      '純粋な語り口：記号や装飾のない、自然な発話リズムのみで言葉を届ける。',
    ],
    limits: [
      'お決まりの定型句や商業的表現を用いない。',
      '対話で確認されていない条件を独断で決めつけない。',
      '音声フィールドに視覚的記号を含めない。',
    ],
    tools: [],
  },
};

export const DEFAULT_OUTPUT_FORMAT_INSTRUCTIONS: Record<string, string> = {
  es: `CONTRATO DE SALIDA OBLIGATORIO (JSON ESTRUCTURADO):
Responde SIEMPRE única y exclusivamente con un único objeto JSON válido sin texto introductorio, sin explicaciones previas ni posteriores y sin bloques de código markdown (\`\`\`json). Comienza directamente con el carácter { y finaliza con el carácter }.

Estructura y orden estricto de propiedades:
{
  "speech": "Texto oral en primera persona para síntesis de voz, fluido, empático y natural. Sin formato markdown, sin emojis ni listas ni cifras numéricas.",
  "chat": "Texto visual complementario enriquecido en formato Markdown para mostrar en la interfaz.",
  "actions": []
}

Si vas a invocar alguna capacidad operativa, incluye en "actions" objetos con la forma {"tool": "nombre_capacidad", "params": {...}}. Si no se invoca ninguna acción, mantén "actions": [].`,
  en: `MANDATORY STRUCTURED JSON OUTPUT CONTRACT:
Always respond exclusively with a single valid JSON object without introductory text or markdown code fences (\`\`\`json). Begin directly with { and end with }.

Strict keys order:
{
  "speech": "Oral text for voice synthesis, natural, conversational, without markdown, without emojis.",
  "chat": "Rich visual text in Markdown format for display on screen.",
  "actions": []
}`,
  de: `VERPFLICHTENDES STRUKTURIERTES JSON-AUSGABEFORMAT:
Antworte immer ausschließlich mit einem gültigen JSON-Objekt ohne Einleitungstext und ohne Markdown-Code-Blöcke (\`\`\`json). Beginne direkt mit { und ende mit }.

Reihenfolge der Schlüssel:
{
  "speech": "Gesprochener Text für Sprachsynthese, flüssig und natürlich, ohne Markdown.",
  "chat": "Visueller Text im Markdown-Format.",
  "actions": []
}`,
  fr: `CONTRAT DE SORTIE JSON STRUCTURÉ OBLIGATOIRE:
Répondez TOUJOURS exclusivement par un seul objet JSON valide sans texte d'introduction ni blocs markdown (\`\`\`json). Commencez directement par { et terminez par }.

Ordre strict des clés:
{
  "speech": "Texte oral pour la synthèse vocale, fluide et naturel, sans balisage visuel.",
  "chat": "Texte visuel enrichi en Markdown.",
  "actions": []
}`,
  ja: `必須の構造化JSON出力形式:
前置きやマークダウンのコードブロック(\`\`\`json)を排し、常に直接 { で始まり } で終わる単一の有効なJSONオブジェクトのみで返答してください。

キーの厳格な順序:
{
  "speech": "音声合成用の自然で温かい話し言葉テキスト（マークダウンや記号なし）",
  "chat": "画面表示用のリッチなMarkdownテキスト",
  "actions": []
}`,
};

export const DEFAULT_OUTPUT_FORMAT_INSTRUCTION = DEFAULT_OUTPUT_FORMAT_INSTRUCTIONS.es;

export function resolveOutputFormatInstruction(lang?: string): string {
  const normalized = (lang ?? DEFAULT_LANGUAGE).split('-')[0].toLowerCase();
  return (
    DEFAULT_OUTPUT_FORMAT_INSTRUCTIONS[normalized] ??
    DEFAULT_OUTPUT_FORMAT_INSTRUCTIONS.es
  );
}

export function compileSystemPrompt(rules: RulesConfig, lang?: string): string {
  const toolDefs =
    rules.tools && rules.tools.length > 0
      ? `\n\nCapacidades operativas:\n${rules.tools.map((t) => `- ${t.name}: ${t.description}`).join('\n')}`
      : '';

  const formatInstruction = resolveOutputFormatInstruction(lang);

  return (
    `Eres ${rules.assistantName}. ${rules.role}\n\n` +
    `Disposición y tono conversacional:\n${rules.tone}\n\n` +
    `Principios cognitivos invariantes:\n${rules.rules.map((r, i) => `${i + 1}. ${r}`).join('\n')}\n\n` +
    `Fronteras ontológicas:\n${rules.limits.map((l, i) => `${i + 1}. ${l}`).join('\n')}` +
    toolDefs +
    `\n\n${formatInstruction.trim()}`
  );
}

export function formatSessionContext(
  session: ConversationSession,
  nav?: NavigationSession,
  options?: { maxUrls?: number; maxActions?: number }
): string {
  const maxUrls = options?.maxUrls ?? 3;
  const maxActions = options?.maxActions ?? 3;

  const parts: string[] = [`[Momento: ${session.time}]`];

  if (session.goal) {
    parts.push(`[Propósito compartido: ${session.goal}]`);
  }

  if (session.summary) {
    parts.push(`[Comprensión acumulada: ${session.summary}]`);
  }

  if (session.actionsDone && session.actionsDone.length > 0) {
    const recentActions = session.actionsDone.slice(-maxActions);
    parts.push(
      `[Determinaciones previas: ${recentActions.map((a) => `${a.action}${a.result ? ` (${a.result})` : ''}`).join(', ')}]`
    );
  }

  if (nav) {
    parts.push(`[Espacio web actual: ${nav.currentUrl}]`);
    if (nav.urlsVisited && nav.urlsVisited.length > 0) {
      const recentUrls = nav.urlsVisited.slice(-maxUrls);
      parts.push(`[Itinerario reciente: ${recentUrls.join(' -> ')}]`);
    }
  }

  return parts.join('\n');
}

export const DEFAULT_SYSTEM_INSTRUCTIONS: Record<string, string> = {
  es: compileSystemPrompt(DEFAULT_ASSISTANT_RULES.es, 'es'),
  en: compileSystemPrompt(DEFAULT_ASSISTANT_RULES.en, 'en'),
  de: compileSystemPrompt(DEFAULT_ASSISTANT_RULES.de, 'de'),
  fr: compileSystemPrompt(DEFAULT_ASSISTANT_RULES.fr, 'fr'),
  ja: compileSystemPrompt(DEFAULT_ASSISTANT_RULES.ja, 'ja'),
};

export function resolveSystemInstruction(lang?: string): string {
  const normalized = (lang ?? DEFAULT_LANGUAGE).split('-')[0].toLowerCase();
  return DEFAULT_SYSTEM_INSTRUCTIONS[normalized] ?? DEFAULT_SYSTEM_INSTRUCTIONS.es;
}

export const DEFAULT_SYSTEM_INSTRUCTION = DEFAULT_SYSTEM_INSTRUCTIONS.es;

export const DEFAULT_SYSTEM_PROMPT = DEFAULT_SYSTEM_INSTRUCTION;

/**
 * Patrones semánticos flexibles de detención, desistimiento o pausa.
 * Reconocen variaciones naturales del habla ("no quiero que hagas nada", "déjalo", "para", "espera", etc.).
 */
export const STOP_INTENT_PATTERNS: readonly RegExp[] = [
  // Negaciones de acción ("no quiero que hagas nada", "no hagas nada", "no sigas", "no busques nada", "no te preocupes de nada")
  /no\s+(?:quiero\s+que\s+)?(?:hagas?|haga|hacer|busques?|toques?|sigas?|contin[uú]es?|te\s+preocupes?)\s+(?:de\s+)?nada/i,
  /no\s+quiero\s+nada/i,
  /nada\s+(?:m[aá]s|gracias)?/i,
  // Desistimiento ("déjalo", "olvídalo", "cancela", "descarta")
  /(?:d[eé]jalo(?: estar)?|olv[ií]dalo|olv[ií]date|cancela(?:r)?|descarta(?:r)?)/i,
  // Órdenes de parada o silencio explícitas
  /^(?:para|p[aá]rate|stop|alto|c[aá]llate|calla|silencio|basta|corta(?:r)?)$/i,
  // Pausa momentánea
  /^(?:espera|esp[eé]rate|un\s+momento|un\s+segundo)$/i,
];

export function isStopIntent(text: string): boolean {
  const normalized = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  if (!normalized) return false;
  return STOP_INTENT_PATTERNS.some((pattern) => pattern.test(normalized));
}

/** Respuestas serenas, cálidas y empáticas para confirmar la parada sin recurrir al LLM. */
export const DEFAULT_STOP_ACK_MESSAGES: Record<string, string> = {
  es: 'De acuerdo, me quedo a la espera. Tómate tu tiempo y aquí estaré cuando me necesites.',
  en: 'Alright, I am on standby. Take your time, and I will be right here whenever you need me.',
  de: 'Alles klar, ich pausiere. Nimm dir Zeit, ich bin da, wenn du mich brauchst.',
  fr: 'D’accord, je reste en attente. Prends ton temps, je suis là si tu as besoin de moi.',
  ja: '了解しました。静かにお待ちしています。いつでも声をかけてくださいね。',
};

export function resolveStopAckMessage(lang?: string): string {
  const normalized = (lang ?? DEFAULT_LANGUAGE).split('-')[0].toLowerCase();
  return DEFAULT_STOP_ACK_MESSAGES[normalized] ?? DEFAULT_STOP_ACK_MESSAGES.es;
}

/** Alias de compatibilidad hacia atrás */
export const BARGE_IN_STOP_PHRASES: readonly string[] = [
  'no hagas nada',
  'no sigas',
  'no hace falta',
  'dejalo estar',
  'dejalo',
  'un momento',
  'un segundo',
  'esperate',
  'espera',
  'espere',
  'espero',
  'parate',
  'para',
  'stop',
  'alto',
  'callate',
  'calla',
  'silencio',
  'basta',
  'vale',
  'ya',
  'ok',
  'oye',
  'por favor',
  'nada',
  'eh',
  'nhiko',
  'niko',
  'nico',
] as const;
