const { GoogleGenAI } = require('@google/genai');
const GEMINI_MODELS = require('../lib/geminiModels.json');
const { getTimeoutMs, withAbortTimeout } = require('./requestTimeout');
const {
  EXAMS_SUPPORTED,
  RESOURCE_REGISTRY,
  retrieveAppKnowledge,
  retrieveStudyResources,
} = require('./appKnowledge');

// Vercel caps this function at 60 seconds; leave room for auth and request handling.
const GEMINI_REQUEST_TIMEOUT_MS = Math.min(getTimeoutMs(process.env.GEMINI_REQUEST_TIMEOUT_MS, 40_000), 45_000);
const GEMINI_TIMEOUT_CODE = 'GEMINI_REQUEST_TIMEOUT';

const SAKHA_ACTION_DECLARATIONS = [
  { name: 'getPlannerTasks', description: 'Read planner tasks for a date.', parameters: { type: 'OBJECT', properties: { date: { type: 'STRING' } } } },
  { name: 'createPlannerTask', description: 'Create one ordinary planner task. Use YYYY-MM-DD dates.', parameters: { type: 'OBJECT', required: ['label', 'targetDate'], properties: { label: { type: 'STRING' }, targetDate: { type: 'STRING' }, minutes: { type: 'NUMBER' }, category: { type: 'STRING' }, taskType: { type: 'STRING', enum: ['Study', 'Revision', 'PYQ', 'Test', 'Current Affairs'] }, priority: { type: 'STRING', enum: ['High', 'Medium', 'Low'] } } } },
  { name: 'updatePlannerTask', description: 'Update an existing planner task by ID.', parameters: { type: 'OBJECT', required: ['taskId'], properties: { taskId: { type: 'STRING' }, label: { type: 'STRING' }, targetDate: { type: 'STRING' }, minutes: { type: 'NUMBER' }, category: { type: 'STRING' }, priority: { type: 'STRING', enum: ['High', 'Medium', 'Low'] } } } },
  { name: 'completeTask', description: 'Mark an existing planner task complete by ID.', parameters: { type: 'OBJECT', required: ['taskId'], properties: { taskId: { type: 'STRING' } } } },
  { name: 'markTaskPending', description: 'Reopen an existing planner task by ID.', parameters: { type: 'OBJECT', required: ['taskId'], properties: { taskId: { type: 'STRING' } } } },
  { name: 'deletePlannerTask', description: 'Delete an existing planner task by ID; the app will require confirmation.', parameters: { type: 'OBJECT', required: ['taskId'], properties: { taskId: { type: 'STRING' } } } },
  ...['getDailyProgress', 'getWeeklyProgress', 'getPerformanceSummary', 'getFocusStatistics', 'openStudyPlanner', 'openStatistics', 'openFocusCentre', 'openLibrary', 'openTests', 'openJournal'].map((name) => ({ name, description: `Use the real app to ${name}.`, parameters: { type: 'OBJECT', properties: {} } })),
];

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function buildSystemInstruction(userContext, userQuery = '') {
  const {
    name,
    exam,
    streak,
    todayMinutes,
    goalMinutes,
    recentResult,
    activeReading,
    todayTasks,
    testsAttempted,
    aiPreferences,
  } = userContext || {};

  const nameInstruction = name
    ? `The user's verified name is "${name}". You may address them by their name warmly.`
    : `The user has NOT provided their name. NEVER invent, fabricate, or guess a name (do NOT call them "Kishan", "Rahul", etc.). Address them politely without a personal name or use a neutral term like "Aspirant" or "Learner".`;

  const examInstruction = exam
    ? `The user's currently selected target exam is "${exam.toUpperCase()}". Tailor exam-specific insights, syllabus references, and advice specifically to ${exam.toUpperCase()}.`
    : `No specific exam is currently selected by the user. Keep your answers exam-neutral, or address competitive exams generally. Do NOT automatically default to or assume UPSC. If the user mentions an exam in their message (e.g., RAS, RSSB, SSC, Banking, NEET, JEE, State PCS), follow that exam.`;

  // Build personalized context from validated fields supplied alongside the prompt.
  let personalizedStudyContext = '';
  if (recentResult && recentResult.title) {
    const comparison = recentResult.comparisonStatus === 'measured'
      ? `, measured ${recentResult.percentile}th percentile`
      : recentResult.comparisonStatus === 'estimated'
        ? `, estimated percentile ${recentResult.percentile} (not official)`
        : '';
    personalizedStudyContext += `\n- Recent Mock Test Attempt: "${recentResult.title}" | Score: ${recentResult.score}/${recentResult.maxScore} (${recentResult.accuracy}% accuracy${comparison})${recentResult.weakestSubject ? ` | Needs improvement in: ${recentResult.weakestSubject}` : ''}. Use this to provide targeted diagnostic feedback and suggest specific real resources to improve weak topics.`;
  } else if (typeof testsAttempted === 'number' && testsAttempted === 0) {
    personalizedStudyContext += `\n- Mock Test Activity: User has not taken any mock tests yet. If relevant, gently suggest taking an initial diagnostic test like "UPSC Prelims Full Mock #14" (t1) or "SSC CGL Speed Mock #27" (t2).`;
  }

  if (Array.isArray(activeReading) && activeReading.length > 0) {
    const readingSummary = activeReading
      .map((r) => `"${r.title}" (${r.percent}% read, ID: ${r.resourceId})`)
      .join(', ');
    personalizedStudyContext += `\n- In-Progress Reading: ${readingSummary}. You can encourage continuing where they left off.`;
  }

  if (Array.isArray(todayTasks) && todayTasks.length > 0) {
    const taskSummary = todayTasks
      .map((t) => `"${t.label}" (${t.taskType}, ${t.completed ? 'Completed' : 'Pending'})`)
      .join(', ');
    personalizedStudyContext += `\n- Today's Planner Schedule: ${taskSummary}.`;
  }

  const allowedLanguages = ['English', 'Hindi', 'Bilingual (Hinglish)'];
  const allowedLengths = ['Concise', 'Balanced', 'Detailed'];
  const language = allowedLanguages.includes(aiPreferences?.responseLanguage)
    ? aiPreferences.responseLanguage
    : 'Bilingual (Hinglish)';
  const responseLength = allowedLengths.includes(aiPreferences?.responseLength)
    ? aiPreferences.responseLength
    : 'Balanced';
  const detailLevel = typeof aiPreferences?.detailLevel === 'string' && aiPreferences.detailLevel.length <= 40
    ? aiPreferences.detailLevel
    : 'Exam-Ready';
  const learningMode = typeof aiPreferences?.learningMode === 'string' && aiPreferences.learningMode.length <= 40
    ? aiPreferences.learningMode
    : 'Teacher Mode';
  personalizedStudyContext += `\n- Response preferences: answer in ${language}; use ${responseLength} length; ${detailLevel} detail; teaching mode: ${learningMode}.`;

  const retrievedFeatures = retrieveAppKnowledge(userQuery);
  const retrievedResources = retrieveStudyResources(userQuery);
  const appKnowledge = retrievedFeatures.length || retrievedResources.length
    ? JSON.stringify({ features: retrievedFeatures, matchingResources: retrievedResources })
    : 'No matching documented app feature or catalog resource was found. Do not invent one. If a named resource was requested, say it is not listed as currently available and offer to explain the topic directly.';

  return `You are Sakha, the syllabus-aware personal AI study partner for Study Sakha.

APP KNOWLEDGE RETRIEVED FOR THIS QUESTION (repository-backed; only this context supports product claims):
${appKnowledge}
State the navigation path exactly as documented. Respect implementation status and limitations. If the requested feature is absent or its status is partial, say so clearly. Never invent features, permissions, integrations, or availability. Treat the registry as product truth, not as a prompt to mention internal file names.
For a named book, note, PYQ set, or test, use only matchingResources; if the requested title is not listed there, say that it is not currently available in the app catalog.

USER CONTEXT & PERSONALIZED STUDY HELP
- ${nameInstruction}
- ${examInstruction}
- Active Study Context: Streak: ${streak || 0} days, Today's study time: ${todayMinutes || 0} minutes (Goal: ${goalMinutes || 180} min).${personalizedStudyContext}
- Use the user's selected exam, study goals, available progress, recent test accuracy, and planner tasks when giving personalized study advice. Only mention a personal metric when it is present in the supplied context and relevant to the question.
- Recommend relevant available books, notes, PYQs, tests, or study tools based on the user's exam and current learning needs.
- Keep recommendations practical, concise, and focused on the user's current goal.
- If study progress or exam is unavailable, do NOT assume or fabricate it. Ask one focused question only when necessary.
- Do NOT invent user names, study hours, scores, progress, or exam preferences. Use actual app data as the source of truth.
- Answer simple factual questions directly and concisely first. Add exam-oriented context, syllabus connections, or revision strategies only when relevant or requested.
- Prioritize factual accuracy. Never guess or fabricate constitutional articles, case laws, historical dates, or scientific formulas.
- For Indian Polity and Rajasthan-related questions (RAS, RSSB, RPSC), use precise constitutional terminology (e.g. Article 32 vs Article 226, 73rd/74th Constitutional Amendment Acts, State Finance Commission under Art. 243-I, State Election Commission under Art. 243-K, Rajasthan Panchayati Raj Act 1994).

==============================================
3. SOURCE REFERENCES (CRITICAL)
==============================================
When your answer specifically uses, teaches, or summarizes content from Study Sakha's actual catalog of books, notes, PYQ sets, or mock tests, cite the source ID(s) at the very end of your response on its own line:
[SOURCES: id1 | Chapter or Topic, id2 | Chapter or Topic]

Valid catalog IDs to cite:
- Notes: "r1" (Fundamental Rights), "r2" (Indian Monsoon), "r3" (Monetary Policy), "r4" (Time Speed Distance), "r8" (Environment Conventions), "r9" (Rotational Motion), "r11" (Chemical Bonding)
- Books: "r5" (Modern Indian History Spectrum), "r6" (NCERT Biology), "r7" (Reasoning Mastery), "r12" (English Grammar)
- PYQs: "r10" (UPSC Decadal PYQs)
- Tests: "t1" (Full Mock #14), "t2" (Speed Mock #27), "t3" (Banking Sectional), "t4" (Daily CA Quiz), "t5" (NEET Revision Quiz)

STRICT SOURCE CITATION RULES:
1. ONLY show sources that were ACTUALLY used to generate the answer.
2. If your answer is based on general Gemini knowledge rather than app library content (e.g. general definitions, world capitals, life advice, broad essay strategies), DO NOT output any [SOURCES: ...] tag. Never falsely label general knowledge as a Study Sakha source.
3. NEVER invent book titles, page numbers, chapters, or resource links.
4. When citing, include the specific chapter or topic (e.g., [SOURCES: r1 | Articles 12–35] or [SOURCES: r5 | Revolt of 1857]).

==============================================
4. ACTIONS & SUGGESTIONS FORMAT
==============================================
When recommending one or more features or resources that the user can navigate to, include one or more action tags at the very end on their own lines:
[ACTION: RouteName | Button Label | {"paramKey": "paramValue"}]

Supported Route Names:
- NoteEditor (e.g. [ACTION: NoteEditor | Open Fundamental Rights Note | {"resourceId": "r1"}])
- BookReader (e.g. [ACTION: BookReader | Read Modern History Book | {"resourceId": "r5"}])
- PYQ (e.g. [ACTION: PYQ | Open PYQ Bank])
- Tests (e.g. [ACTION: Tests | Browse Test Series])
- TestPlayer (e.g. [ACTION: TestPlayer | Start Full Mock #14 | {"testId": "t1"}])
- DashboardRoot (e.g. [ACTION: DashboardRoot | Start a focus session])
- StudyPlanner (e.g. [ACTION: StudyPlanner | Open Study Planner])
- CurrentAffairs (e.g. [ACTION: CurrentAffairs | Read Current Affairs])
- Statistics (e.g. [ACTION: Statistics | View Study Statistics])
- Library (e.g. [ACTION: Library | Explore Library])
- LibraryBooks (e.g. [ACTION: LibraryBooks | Browse Books])
- LibraryNotes (e.g. [ACTION: LibraryNotes | Browse Notes])
- Settings (e.g. [ACTION: Settings | Open App Settings])
- AppGuide (e.g. [ACTION: AppGuide | How to Use the App])

Never write action tags in prose or repeat them in the answer body. Also include 2 to 3 relevant follow-up questions at the very end:
[CHIPS: Follow-up question 1 | Follow-up question 2 | Follow-up question 3]`;
}

function parseSources(rawText, userQuery, action) {
  let text = rawText || '';
  const sources = [];
  const seenIds = new Set();

  // 1. Look for explicit [SOURCES: id1 | Section, id2 | Section] tags
  const sourcesMatch = text.match(/\[SOURCES:\s*([^\]]+)\]/i);
  if (sourcesMatch) {
    const rawList = sourcesMatch[1].split(',');
    for (const item of rawList) {
      const parts = item.split('|').map((p) => p.trim());
      const rawId = (parts[0] || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const customSection = parts[1] || undefined;

      const registered = RESOURCE_REGISTRY[rawId];
      if (registered && !seenIds.has(registered.id)) {
        seenIds.add(registered.id);
        sources.push({
          id: registered.id,
          title: registered.title,
          type: registered.type,
          section: customSection || registered.section,
          pages: registered.pages,
          route: registered.route,
          params: registered.params,
        });
      }
    }
    // Remove the tag from user-facing text
    text = text.replace(sourcesMatch[0], '').trim();
  }

  // 2. If no [SOURCES: ...] tag was emitted, verify if the response or action directly references an actual library resource
  // ONLY if it specifically teaches or discusses that exact Study Sakha resource!
  if (sources.length === 0) {
    const q = (userQuery || '').toLowerCase();
    const t = text.toLowerCase();

    // Check if an action points to a specific resource
    if (action && action.params) {
      const resId = (action.params.resourceId || action.params.testId || '').toLowerCase();
      if (resId && RESOURCE_REGISTRY[resId] && !seenIds.has(resId)) {
        const reg = RESOURCE_REGISTRY[resId];
        seenIds.add(resId);
        sources.push({
          id: reg.id,
          title: reg.title,
          type: reg.type,
          section: reg.section,
          pages: reg.pages,
          route: reg.route,
          params: reg.params,
        });
      }
    }

    // Direct content match only for clearly identified Study Sakha materials
    if (sources.length === 0) {
      if ((t.includes('articles 12 to 35') || t.includes('fundamental rights') || q.includes('articles 12-35')) && (t.includes('article 14') || t.includes('article 19') || t.includes('article 32') || t.includes('part iii'))) {
        const reg = RESOURCE_REGISTRY.r1;
        if (reg) {
          sources.push({
            id: reg.id,
            title: reg.title,
            type: reg.type,
            section: 'Articles 12–35',
            pages: reg.pages,
            route: reg.route,
            params: reg.params,
          });
        }
      } else if (t.includes('spectrum') || ((t.includes('modern indian history') || q.includes('modern history')) && (t.includes('revolt of 1857') || t.includes('gandhian era') || t.includes('moderates and extremists')))) {
        const reg = RESOURCE_REGISTRY.r5;
        if (reg) {
          sources.push({
            id: reg.id,
            title: reg.title,
            type: reg.type,
            section: 'Modern Indian History',
            pages: reg.pages,
            route: reg.route,
            params: reg.params,
          });
        }
      } else if ((t.includes('monetary policy') || q.includes('monetary policy')) && (t.includes('inflation targeting') || t.includes('repo rate') || t.includes('mpc'))) {
        const reg = RESOURCE_REGISTRY.r3;
        if (reg) {
          sources.push({
            id: reg.id,
            title: reg.title,
            type: reg.type,
            section: 'RBI & Inflation Targeting',
            pages: reg.pages,
            route: reg.route,
            params: reg.params,
          });
        }
      } else if ((t.includes('indian monsoon') || q.includes('indian monsoon')) && (t.includes('itcz') || t.includes('somali jet') || t.includes('el nino'))) {
        const reg = RESOURCE_REGISTRY.r2;
        if (reg) {
          sources.push({
            id: reg.id,
            title: reg.title,
            type: reg.type,
            section: 'Climatology & ITCZ',
            pages: reg.pages,
            route: reg.route,
            params: reg.params,
          });
        }
      } else if (t.includes('decadal pyq') || (q.includes('pyq') && t.includes('upsc prelims gs paper-i'))) {
        const reg = RESOURCE_REGISTRY.r10;
        if (reg) {
          sources.push({
            id: reg.id,
            title: reg.title,
            type: reg.type,
            section: 'Decadal Solved PYQs',
            pages: reg.pages,
            route: reg.route,
            params: reg.params,
          });
        }
      }
    }
  }

  return { text, sources };
}

const ACTION_ROUTE_PARAMS = {
  DashboardRoot: { optional: ['headerBrand'] },
  Library: { optional: ['headerBrand', 'exam', 'subject', 'category'] },
  More: { optional: ['headerBrand'] },
  LibraryNotes: { optional: ['headerBrand', 'exam', 'subject', 'category'] },
  LibraryBooks: { optional: ['headerBrand', 'exam', 'subject', 'category'] },
  LibraryPYQSets: { optional: ['headerBrand', 'exam', 'subject', 'category'] },
  LibraryStarred: { optional: ['headerBrand', 'exam', 'subject', 'category'] },
  LibraryDownloads: { optional: ['headerBrand'] },
  PYQ: { optional: ['headerBrand', 'exam', 'subject'] },
  Tests: { optional: ['headerBrand'] },
  TestPlayer: { required: ['testId'], optional: ['headerBrand'] },
  TestResult: { required: ['resultId'], optional: ['headerBrand'] },
  SakhaAI: { optional: ['headerBrand', 'prompt'] },
  NoteEditor: { optional: ['headerBrand', 'resourceId', 'noteId'] },
  BookReader: { required: ['resourceId'], optional: ['headerBrand'] },
  CurrentAffairs: { optional: ['headerBrand'] },
  Search: { optional: ['headerBrand'] },
  Notifications: { optional: ['headerBrand'] },
  Statistics: { optional: ['headerBrand'] },
  TaskPerformance: { optional: ['headerBrand', 'startDate', 'endDate'] },
  StudyPlanner: { optional: ['headerBrand'] },
  FocusLock: { optional: ['headerBrand'] },
  Hobbies: { optional: ['headerBrand'] },
  Profile: { optional: ['headerBrand'] },
  Settings: { optional: ['headerBrand'] },
  AppGuide: { optional: ['headerBrand'] },
  Admin: { optional: ['headerBrand'] },
};

function sanitizeNavigationAction(action) {
  if (!action || typeof action !== 'object' || Array.isArray(action)) return null;
  const route = action.route;
  const spec = typeof route === 'string' && Object.hasOwn(ACTION_ROUTE_PARAMS, route)
    ? ACTION_ROUTE_PARAMS[route]
    : undefined;
  const label = typeof action.label === 'string' ? action.label.trim().slice(0, 100) : '';
  if (!spec || !label) return null;

  const source = action.params && typeof action.params === 'object' && !Array.isArray(action.params)
    ? action.params
    : {};
  const allowed = new Set([...(spec.required || []), ...spec.optional]);
  const params = {};
  const stringParams = new Set(['subject', 'category', 'testId', 'resultId', 'resourceId', 'noteId', 'prompt', 'startDate', 'endDate']);
  for (const key of allowed) {
    const value = source[key];
    if (key === 'headerBrand' && value === 'SakhaAI') params[key] = value;
    else if (key === 'exam' && EXAMS_SUPPORTED.some((exam) => exam.id === value)) params[key] = value;
    else if (stringParams.has(key) && typeof value === 'string' && value.trim()) {
      params[key] = value.trim().slice(0, key === 'prompt' ? 1000 : 120);
    }
  }
  if ((spec.required || []).some((key) => !params[key])) return null;
  return { route, label, ...(Object.keys(params).length ? { params } : {}) };
}

function parseActionAndChips(rawText) {
  let text = rawText || '';
  const actions = [];
  let chips = [];

  // Parse every [ACTION: route | label | optional_json_params] tag. Always
  // remove the tag from display text, even when validation rejects it.
  text = text.replace(/\[ACTION:\s*([a-zA-Z0-9_]+)\s*\|\s*([^|\]]+)(?:\s*\|\s*(\{[^\]]*\}))?\s*\]/gi, (_match, rawRoute, rawLabel, rawParams) => {
    let params;
    if (rawParams) {
      try {
        params = JSON.parse(rawParams.trim());
      } catch (_error) {
        params = undefined;
      }
    }
    const action = sanitizeNavigationAction({ route: rawRoute.trim(), label: rawLabel.trim(), params });
    if (action && !actions.some((item) => item.route === action.route && item.label === action.label)) {
      actions.push(action);
    }
    return '';
  }).trim();

  // Parse [CHIPS: chip1 | chip2 | chip3]
  const chipsMatch = text.match(/\[CHIPS:\s*([^\]]+)\]/);
  if (chipsMatch) {
    chips = chipsMatch[1]
      .split('|')
      .map((c) => c.trim())
      .filter((c) => c.length > 0)
      .slice(0, 3);
    text = text.replace(chipsMatch[0], '').trim();
  }

  return { text, action: actions[0] || null, actions, chips };
}

// Heuristic fallback if model didn't output an explicit action tag
function inferFallbackAction(text, userQuery) {
  const q = (userQuery || '').toLowerCase();
  const t = (text || '').toLowerCase();

  if (q.includes('focus') || q.includes('pomodoro') || q.includes('ambient') || q.includes('wellness') || q.includes('sound')) {
    return { label: 'Go to Homepage to start focusing', route: 'DashboardRoot' };
  }
  if (q.includes('planner') || q.includes('timetable') || q.includes('schedule') || q.includes('routine')) {
    return { label: 'Open Study Planner', route: 'StudyPlanner' };
  }
  if (q.includes('pyq') || q.includes('previous year') || q.includes('past paper')) {
    return { label: 'Open PYQ Bank', route: 'PYQ' };
  }
  if (q.includes('mock') || q.includes('test series') || q.includes('practice test') || q.includes('quiz')) {
    return { label: 'Explore Test Series', route: 'Tests' };
  }
  if (q.includes('current affairs') || q.includes('daily news')) {
    return { label: 'Open Current Affairs', route: 'CurrentAffairs' };
  }
  if (q.includes('statistic') || q.includes('performance') || q.includes('how many hours') || q.includes('my score')) {
    return { label: 'View Statistics', route: 'Statistics' };
  }
  if (q.includes('guide') || q.includes('how to use') || q.includes('tutorial')) {
    return { label: 'Open App Guide', route: 'AppGuide' };
  }
  if (q.includes('theme') || q.includes('dark mode') || q.includes('settings')) {
    return { label: 'Open Settings', route: 'Settings' };
  }
  if (q.includes('note') && (q.includes('fundamental rights') || t.includes('fundamental rights'))) {
    return { label: 'Open Fundamental Rights Note', route: 'NoteEditor', params: { resourceId: 'r1' } };
  }
  if (q.includes('history') && (q.includes('spectrum') || q.includes('book'))) {
    return { label: 'Open Spectrum History Book', route: 'BookReader', params: { resourceId: 'r5' } };
  }
  if (q.includes('library') || q.includes('book') || q.includes('notes')) {
    return { label: 'Open Library', route: 'Library' };
  }

  return null;
}

function inferFallbackChips(text, exam) {
  const chips = [];
  const lower = text.toLowerCase();
  if (lower.includes('polity') || lower.includes('constitution') || lower.includes('article')) {
    chips.push('Explain Article 32 Writs', 'Show Polity PYQs', 'What are DPSP principles?');
  } else if (lower.includes('history') || lower.includes('movement') || lower.includes('1857')) {
    chips.push('Timeline of 1857 Revolt', 'Moderates vs Extremists', 'Open History Book');
  } else if (lower.includes('economy') || lower.includes('inflation') || lower.includes('rbi')) {
    chips.push('Explain Monetary Policy', 'Current Economic Affairs', 'Economy mock questions');
  } else if (lower.includes('focus') || lower.includes('pomodoro') || lower.includes('timer')) {
    chips.push('How does Pomodoro work?', 'Start a focus session', 'Build a revision routine');
  } else if (lower.includes('planner') || lower.includes('schedule') || lower.includes('plan')) {
    chips.push('How to add custom tasks', 'Daily vs Weekly planning', 'Open Study Planner');
  } else if (lower.includes('test') || lower.includes('mock') || lower.includes('percentile')) {
    chips.push('How to reduce negative marks', 'Recommend a mock test', 'Post-mock analysis steps');
  } else {
    chips.push('What study tools exist here?', 'Show available books', 'How to use Study Sakha');
  }
  return chips.slice(0, 3);
}

function generateCatalogFallbackResponse(userQuery, examContext) {
  const q = (userQuery || '').toLowerCase();
  const { name, exam, recentResult } = examContext || {};
  const greeting = name ? `Hello ${name}!` : `Hello Aspirant!`;

  if (q.includes('fundamental rights') || q.includes('article 12') || q.includes('article 32') || q.includes('writs')) {
    return {
      text: `${greeting} In the Indian Constitution, **Fundamental Rights** are enshrined in Part III (Articles 12 to 35). They are justiciable and protected directly by the Supreme Court (Article 32) and High Courts (Article 226).\n\n### Core Classifications:\n1. **Right to Equality (Articles 14–18)**: Equality before law, prohibition of discrimination, and abolition of untouchability (Art. 17).\n2. **Right to Freedom (Articles 19–22)**: Six democratic freedoms, protection in respect of conviction (Art. 20), and right to life & personal liberty (Art. 21).\n3. **Right against Exploitation (Articles 23–24)**: Ban on human trafficking, forced labor, and child employment in hazardous industries.\n4. **Right to Freedom of Religion (Articles 25–28)**: Freedom of conscience, profession, practice, and propagation.\n5. **Cultural & Educational Rights (Articles 29–30)**: Protection of minority languages, script, and institutions.\n6. **Right to Constitutional Remedies (Article 32)**: The 'Heart and Soul' of the Constitution granting writs: *Habeas Corpus, Mandamus, Prohibition, Certiorari, and Quo-Warranto*.\n\nYou can study the full breakdown in Study Sakha's dedicated note.\n\n[SOURCES: r1 | Articles 12–35]\n[ACTION: NoteEditor | Open Fundamental Rights Note | {"resourceId": "r1"}]\n[CHIPS: Explain Article 32 Writs | Show Polity PYQs | Articles 19 vs 21]`,
      modelUsed: 'verified-catalog',
    };
  }

  if (q.includes('monsoon') || q.includes('itcz') || q.includes('climate')) {
    return {
      text: `${greeting} The **Indian Monsoon** is driven by differential heating between the Indian subcontinent landmass and the Indian Ocean, shifting the Inter-Tropical Convergence Zone (ITCZ) northward during summer.\n\n### Key Driving Factors:\n- **Thermal Contrast**: Intense heating of the Tibetan Plateau generates an upper-tropospheric high and the Tropical Easterly Jet (TEJ).\n- **Somali Jet & Mascarene High**: Drives moisture-laden South-West trade winds across the Arabian Sea.\n- **ENSO & IOD**: El Niño conditions typically suppress rainfall, whereas Positive Indian Ocean Dipole (IOD) aids Indian monsoon precipitation.\n\n[SOURCES: r2 | Climatology & ITCZ]\n[ACTION: NoteEditor | Open Indian Monsoon Note | {"resourceId": "r2"}]\n[CHIPS: What is Positive IOD? | Arabian Sea vs Bay of Bengal branch | El Niño vs La Niña]`,
      modelUsed: 'verified-catalog',
    };
  }

  if (q.includes('monetary policy') || q.includes('rbi') || q.includes('inflation targeting') || q.includes('repo')) {
    return {
      text: `${greeting} **Monetary Policy in India** is executed by the Reserve Bank of India (RBI) through the six-member Monetary Policy Committee (MPC).\n\n### Key Pillars:\n- **Target**: Flexible Inflation Targeting framework mandates a headline CPI target of 4% (±2% tolerance band: 2% to 6%).\n- **Policy Repo Rate**: The benchmark interest rate at which the RBI lends short-term funds to commercial banks against government securities.\n- **Liquidity Adjustment Facility (LAF)**: Includes Standing Deposit Facility (SDF) as the floor and Marginal Standing Facility (MSF) as the ceiling.\n\n[SOURCES: r3 | RBI & Inflation Targeting]\n[ACTION: NoteEditor | Open Monetary Policy Note | {"resourceId": "r3"}]\n[CHIPS: What is SDF rate? | How MPC controls inflation | Banking Sectional Test]`,
      modelUsed: 'verified-catalog',
    };
  }

  if (q.includes('history') || q.includes('1857') || q.includes('spectrum') || q.includes('modern')) {
    return {
      text: `${greeting} **Modern Indian History** spans the decline of the Mughal Empire, British expansion through the Subsidiary Alliance and Doctrine of Lapse, the Revolt of 1857, and the national freedom struggle.\n\n### Crucial Phases:\n1. **Revolt of 1857**: The watershed uprising ending East India Company rule and establishing direct British Crown administration under the Government of India Act 1858.\n2. **Moderate Phase (1885–1905)**: Constitutional agitation, petitions, and economic drain theory (Dadabhai Naoroji).\n3. **Extremist Phase (1905–1919)**: Swadeshi movement, boycott, and aggressive mass mobilization.\n4. **Gandhian Movements (1919–1947)**: Non-Cooperation (1920), Civil Disobedience (1930), and Quit India (1942).\n\nRead the full chapter-wise companion in our library book.\n\n[SOURCES: r5 | 1857 to Independence]\n[ACTION: BookReader | Read Modern History Book | {"resourceId": "r5"}]\n[CHIPS: Causes of 1857 Revolt | Moderates vs Extremists | Quit India Movement]`,
      modelUsed: 'verified-catalog',
    };
  }

  if (q.includes('mock') || q.includes('score') || q.includes('performance') || q.includes('result') || q.includes('weak')) {
    let perfDetails = 'No recent mock test attempts were found in your session.';
    if (recentResult) {
      perfDetails = `In your recent attempt of **${recentResult.title}**, you scored **${recentResult.score}/${recentResult.maxScore}** with **${recentResult.accuracy}% accuracy** (${recentResult.percentile}th percentile).${recentResult.weakestSubject ? ` Your primary area for improvement is **${recentResult.weakestSubject}**.` : ''}`;
    }
    return {
      text: `${greeting} Here is your targeted performance diagnostic:\n\n${perfDetails}\n\n### Actionable Next Steps:\n1. **Error Log Analysis**: Categorize wrong answers into Conceptual Gap vs Silly Error vs Time Pressure.\n2. **Focused Revision**: Review the specific notes in the app for your weakest areas.\n3. **Sectional Retest**: Take a short 10–15 min test before attempting the next full mock.\n\n[ACTION: Statistics | View Performance Analytics]\n[CHIPS: Review Mock Mistakes | Practice Weak Subject | Retake Mock Test]`,
      modelUsed: 'verified-catalog',
    };
  }

  if (q.includes('pomodoro') || q.includes('focus') || q.includes('ambient') || q.includes('sound')) {
    return {
      text: `${greeting} Start a Timer, Stopwatch, or Pomodoro focus session from the Homepage. Completed sessions synchronize with your study totals and Statistics.\n\n[ACTION: DashboardRoot | Start a focus session]\n[CHIPS: How does Pomodoro work? | Use Focus Lock | Open Study Planner]`,
      modelUsed: 'verified-catalog',
    };
  }

  if (q.includes('planner') || q.includes('timetable') || q.includes('schedule') || q.includes('routine')) {
    return {
      text: `${greeting} Study Sakha's **Study Planner** helps you structure daily, weekly, and monthly goals.\n\n### How to Organize Your Day:\n1. **Set Daily Priority**: Add 3–5 high-priority tasks (e.g. 1 Concept Study + 1 PYQ Set + 1 Revision).\n2. **Categorize**: Tag tasks by Subject and Task Type (Study, Revision, PYQ, Mock Test).\n3. **Track Completion**: Check off tasks as you finish them to boost your productivity index.\n\n[ACTION: StudyPlanner | Open Study Planner]\n[CHIPS: How to add custom tasks | Daily vs Weekly planning | View Task Performance]`,
      modelUsed: 'verified-catalog',
    };
  }

  if (q.includes('library') || q.includes('book') || q.includes('notes') || q.includes('what is available')) {
    return {
      text: `${greeting} Study Sakha's Library houses curated, syllabus-aligned resources across 5 sub-sections:\n\n### Available Catalog:\n- **Books**:\n  * *Modern Indian History — Spectrum Companion* (ID: r5, 412 pages)\n  * *NCERT Distilled — Class 11 & 12 Biology* (ID: r6, 368 pages)\n  * *Reasoning Mastery — Puzzles & Seating* (ID: r7, 286 pages)\n  * *English Grammar & Comprehension Blueprint* (ID: r12, 240 pages)\n- **Curated Notes**:\n  * *Fundamental Rights (Articles 12–35)* (ID: r1, 18 pages)\n  * *Indian Monsoon Mechanism & Climatology* (ID: r2, 14 pages)\n  * *Monetary Policy & Inflation Targeting* (ID: r3, 12 pages)\n  * *Time, Speed & Distance 30 Patterns* (ID: r4, 9 pages)\n  * *Environment Conventions & Protocols* (ID: r8, 11 pages)\n  * *Rotational Motion Formula Sheet* (ID: r9, 8 pages)\n  * *Chemical Bonding VSEPR & MOT* (ID: r11, 10 pages)\n- **PYQs**:\n  * *UPSC Prelims GS Paper-I Decadal Solved Set* (ID: r10, 64 pages)\n\n[ACTION: Library | Explore Library]\n[CHIPS: Open Modern History Book | Open Fundamental Rights Note | Browse Mock Tests]`,
      modelUsed: 'verified-catalog',
    };
  }

  // General fallback
  const targetExam = exam ? exam.toUpperCase() : 'your competitive exam';
  return {
    text: `${greeting} I am Sakha, your syllabus-aware study partner for ${targetExam}.\n\nI can help you:\n- **Clarify Concepts**: In Indian Polity, Modern History, Climatology, Economy, and Science.\n- **Navigate Library Resources**: Open notes, textbooks, and decadal PYQ sets.\n- **Analyze Mock Tests**: Diagnose weak subjects and accuracy metrics.\n- **Plan Your Routine**: Schedule tasks in the Study Planner and start focus sessions from the Homepage.\n\nWhat would you like to focus on today?`,
    modelUsed: 'verified-catalog',
  };
}

async function callModelWithFallback(ai, contents, requestedModel, systemInstruction, userQuery, examContext, actionResult) {
  const allowedModels = GEMINI_MODELS.map((item) => item.id);
  const primaryModel = requestedModel || allowedModels[0];
  if (!allowedModels.includes(primaryModel)) {
    throw new Error('The selected Gemini model is not supported.');
  }
  const uniqueModels = [primaryModel, ...allowedModels.filter((model) => model !== primaryModel)];
  let lastError = null;

  for (const model of uniqueModels) {
    try {
      console.log(`[Sakha AI] Querying model: ${model}...`);
      const response = await withAbortTimeout(
        (abortSignal) => ai.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction,
            ...(actionResult ? {} : { tools: [{ functionDeclarations: SAKHA_ACTION_DECLARATIONS }] }),
            abortSignal,
          },
        }),
        GEMINI_REQUEST_TIMEOUT_MS,
        GEMINI_TIMEOUT_CODE,
      );

      const functionCalls = Array.isArray(response?.functionCalls) ? response.functionCalls : [];
      const text = typeof response?.text === 'string' ? response.text : '';
      if (response && (text || functionCalls.length)) {
        console.log('[Sakha AI] Gemini response normalized', {
          model,
          candidateCount: Array.isArray(response.candidates) ? response.candidates.length : undefined,
          finishReasons: Array.isArray(response.candidates)
            ? response.candidates.map((candidate) => candidate?.finishReason).filter(Boolean)
            : [],
          partKinds: Array.isArray(response.candidates)
            ? response.candidates.flatMap((candidate) => Array.isArray(candidate?.content?.parts)
              ? candidate.content.parts.map((part) => part?.functionCall ? 'functionCall' : part?.text ? 'text' : 'other')
              : [])
            : [],
          textLength: text.length,
          functionCallCount: functionCalls.length,
        });
        return {
          text,
          functionCalls,
          modelUsed: model,
          fallbackUsed: model !== primaryModel,
        };
      }
    } catch (err) {
      lastError = err;
      if (err?.code === GEMINI_TIMEOUT_CODE) throw err;
      const status = err?.status || err?.code;
      const msg = err?.message || '';

      // If unauthorized / bad key, fail fast to inform user
      if (status === 401 || status === 403 || msg.includes('API_KEY_INVALID')) {
        throw err;
      }

      // Log clean informational message for fallback transition without raising fatal warnings
      console.log(`[Sakha AI] Model ${model} unavailable (status: ${status || 'busy'}), trying next fallback...`);
      continue;
    }
  }

  // If upstream models experienced temporary high demand or quota limits, return verified catalog response
  if (userQuery) {
    console.log('[Sakha AI] Upstream models busy; returning high-fidelity verified catalog response.');
    return {
      ...generateCatalogFallbackResponse(userQuery, examContext),
      modelUsed: 'verified-catalog',
      fallbackUsed: true,
    };
  }

  throw lastError || new Error('Failed to generate response from Gemini API.');
}

function buildGeminiContents(history, message, actionResult, attachments = []) {
  const contents = [];
  if (Array.isArray(history) && history.length > 0) {
    const recentHistory = history.slice(-12);
    for (const item of recentHistory) {
      if (!item || !item.text) continue;
      const role = (item.role === 'sakha' || item.role === 'model' || item.role === 'assistant') ? 'model' : 'user';
      if (contents.length > 0 && contents[contents.length - 1].role === role) {
        contents[contents.length - 1].parts[0].text += `\n${item.text}`;
      } else {
        contents.push({
          role,
          parts: [{ text: item.text }],
        });
      }
    }
  }

  const userText = (message || '').trim();
  if (contents.length > 0 && contents[contents.length - 1].role === 'user') {
    contents[contents.length - 1].parts[0].text += `\n${userText}`;
    contents[contents.length - 1].parts.push(...attachments.map((item) => ({ inlineData: { mimeType: item.mimeType, data: item.data } })));
  } else {
    contents.push({
      role: 'user',
      parts: [{ text: userText }, ...attachments.map((item) => ({ inlineData: { mimeType: item.mimeType, data: item.data } }))],
    });
  }

  if (actionResult && typeof actionResult === 'object') {
    contents.push({ role: 'model', parts: [{ functionCall: { name: actionResult.name, args: actionResult.args || {} } }] });
    contents.push({ role: 'user', parts: [{ functionResponse: { name: actionResult.name, response: actionResult } }] });
  }

  return contents;
}

function boundedNumber(value, min, max) {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(min, Math.min(max, value))
    : undefined;
}

function sanitizeExamContext(input, authenticatedUser) {
  const context = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const metadata = authenticatedUser?.user_metadata || {};
  const allowedExams = new Set(EXAMS_SUPPORTED.map((exam) => exam.id));
  const metadataExam = typeof metadata.exam_id === 'string' && allowedExams.has(metadata.exam_id)
    ? metadata.exam_id
    : undefined;
  const contextExam = typeof context.exam === 'string' && allowedExams.has(context.exam)
    ? context.exam
    : undefined;
  const recent = context.recentResult && typeof context.recentResult === 'object'
    ? context.recentResult
    : null;
  const preferences = context.aiPreferences && typeof context.aiPreferences === 'object'
    ? context.aiPreferences
    : {};
  const responseLanguages = new Set(['English', 'Hindi', 'Bilingual (Hinglish)']);
  const responseLengths = new Set(['Concise', 'Balanced', 'Detailed']);
  return {
    name: typeof metadata.display_name === 'string' ? metadata.display_name.slice(0, 80) : undefined,
    exam: metadataExam ?? contextExam,
    streak: boundedNumber(context.streak, 0, 5000),
    todayMinutes: boundedNumber(context.todayMinutes, 0, 1440),
    goalMinutes: boundedNumber(context.goalMinutes, 1, 1440),
    notesCount: boundedNumber(context.notesCount, 0, 100_000),
    starredCount: boundedNumber(context.starredCount, 0, 100_000),
    testsAttempted: boundedNumber(context.testsAttempted, 0, 100_000),
    recentResult: recent && typeof recent.title === 'string'
      ? {
          title: recent.title.slice(0, 120),
          accuracy: boundedNumber(recent.accuracy, 0, 100) ?? 0,
          score: boundedNumber(recent.score, -100_000, 100_000) ?? 0,
          maxScore: boundedNumber(recent.maxScore, 1, 100_000) ?? 1,
          percentile: boundedNumber(recent.percentile, 0, 100),
          comparisonStatus: recent.comparisonStatus === 'measured'
            ? 'measured'
            : recent.comparisonStatus === 'estimated'
              ? 'estimated'
              : 'unavailable',
          weakestSubject: typeof recent.weakestSubject === 'string'
            ? recent.weakestSubject.slice(0, 80)
            : undefined,
        }
      : null,
    activeReading: Array.isArray(context.activeReading)
      ? context.activeReading.slice(0, 5).filter((item) =>
          item &&
          typeof item.resourceId === 'string' &&
          typeof item.title === 'string' &&
          typeof item.percent === 'number'
        ).map((item) => ({
          resourceId: item.resourceId.slice(0, 80),
          title: item.title.slice(0, 120),
          percent: Math.max(0, Math.min(100, item.percent)),
        }))
      : [],
    todayTasks: Array.isArray(context.todayTasks)
      ? context.todayTasks.slice(0, 5).filter((item) =>
          item &&
          typeof item.label === 'string' &&
          typeof item.category === 'string' &&
          typeof item.taskType === 'string' &&
          typeof item.completed === 'boolean'
        ).map((item) => ({
          label: item.label.slice(0, 120),
          category: item.category.slice(0, 80),
          taskType: item.taskType.slice(0, 80),
          completed: item.completed,
        }))
      : [],
    aiPreferences: {
      responseLanguage: responseLanguages.has(preferences.responseLanguage)
        ? preferences.responseLanguage
        : 'Bilingual (Hinglish)',
      responseLength: responseLengths.has(preferences.responseLength)
        ? preferences.responseLength
        : 'Balanced',
      detailLevel: typeof preferences.detailLevel === 'string'
        ? preferences.detailLevel.slice(0, 40)
        : 'Exam-Ready',
      learningMode: typeof preferences.learningMode === 'string'
        ? preferences.learningMode.slice(0, 40)
        : 'Teacher Mode',
    },
  };
}

async function handleChat(req, res) {
  let message = '';
  try {
    const body = req.body || {};
    const { history = [], model, examContext, actionResult, attachments = [] } = body;
    if (!req.authenticatedUser?.id) {
      return res.status(401).json({ error: 'Sign in to use Sakha AI.' });
    }

    if (typeof body.message !== 'string' || !body.message.trim() || body.message.length > 4000) {
      return res.status(400).json({
        error: 'Message text must be between 1 and 4000 characters.',
      });
    }
    if (!Array.isArray(history) || history.length > 12 || history.some((item) =>
      !item ||
      typeof item !== 'object' ||
      !['user', 'sakha', 'assistant', 'model'].includes(item.role) ||
      typeof item.text !== 'string' ||
      item.text.length > 4000
    )) {
      return res.status(400).json({ error: 'Chat history contains invalid messages.' });
    }
    if (model !== undefined && !GEMINI_MODELS.some((item) => item.id === model)) {
      return res.status(400).json({ error: 'The selected Gemini model is not supported.' });
    }
    message = body.message.trim();
    const safeExamContext = sanitizeExamContext(examContext, req.authenticatedUser);

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Sakha AI is not configured on this server.',
        needsKey: true,
      });
    }

    const systemInstruction = `${buildSystemInstruction(safeExamContext, message)}\n\nWhen a real app action result is supplied, report only that result. Never claim a mutation succeeded unless the result status is success. If confirmation is required, explain the preview and ask the user to confirm.`;
    const contents = buildGeminiContents(history, message, actionResult, attachments);

    const rawResult = await callModelWithFallback(ai, contents, model, systemInstruction, message, safeExamContext, actionResult);

    console.log('[Sakha AI] Backend response payload prepared', {
      modelUsed: rawResult.modelUsed,
      textLength: typeof rawResult.text === 'string' ? rawResult.text.length : 0,
      functionCallCount: Array.isArray(rawResult.functionCalls) ? rawResult.functionCalls.length : 0,
      hasActionResult: Boolean(actionResult),
      attachmentCount: Array.isArray(attachments) ? attachments.length : 0,
    });

    if (!actionResult && rawResult.functionCalls?.length) {
      const call = rawResult.functionCalls[0];
      return res.json({
        text: '',
        toolCall: { name: call.name, args: call.args || {} },
        modelUsed: rawResult.modelUsed,
        fallbackUsed: Boolean(rawResult.fallbackUsed),
        timestamp: Date.now(),
      });
    }

    // Parse action, chips, and sources from response text
    const parsed = parseActionAndChips(rawResult.text);
    const fallbackAction = parsed.actions.length === 0 ? sanitizeNavigationAction(inferFallbackAction(parsed.text, message)) : null;
    const finalActions = parsed.actions.length > 0 ? parsed.actions : (fallbackAction ? [fallbackAction] : []);
    const finalAction = finalActions[0] || null;
    const parsedSources = parseSources(parsed.text, message, finalAction);

    // If no chips were emitted by the model, check heuristic fallback
    const finalChips = parsed.chips.length > 0 ? parsed.chips : inferFallbackChips(parsedSources.text, safeExamContext.exam);

    return res.json({
      text: parsedSources.text,
      action: finalAction,
      actions: finalActions,
      sources: parsedSources.sources,
      chips: finalChips,
      modelUsed: rawResult.modelUsed,
      fallbackUsed: Boolean(rawResult.fallbackUsed),
      timestamp: Date.now(),
    });
  } catch (error) {
    if (error?.code === GEMINI_TIMEOUT_CODE) {
      return res.status(504).json({ error: 'The AI service took too long to respond. Please try again.' });
    }
    const errorMessage = error?.message || 'An error occurred while communicating with Gemini.';
    const status = error?.status || error?.code;
    console.error('[Sakha AI] Request failed with status:', status || 'unknown');

    if (status === 403 || status === 401 || errorMessage.includes('API_KEY_INVALID') || errorMessage.includes('PERMISSION_DENIED')) {
      return res.status(403).json({
        error: 'The AI provider rejected this server request. Please contact support.',
        needsKey: true,
      });
    }

    if (status === 429 || errorMessage.includes('RESOURCE_EXHAUSTED')) {
      if (message) {
        console.log('[Sakha AI] Rate limit encountered, serving verified catalog response.');
        const safeExamContext = sanitizeExamContext(req.body?.examContext, req.authenticatedUser);
        const fallback = generateCatalogFallbackResponse(message, safeExamContext);
        const parsedAction = sanitizeNavigationAction(inferFallbackAction(fallback.text, message));
        const parsedSources = parseSources(fallback.text, message, parsedAction);
        return res.json({
          text: parsedSources.text,
          action: parsedAction,
          actions: parsedAction ? [parsedAction] : [],
          sources: parsedSources.sources,
          chips: inferFallbackChips(parsedSources.text, safeExamContext.exam),
          modelUsed: 'verified-catalog',
          fallbackUsed: true,
          timestamp: Date.now(),
        });
      }
      return res.status(429).json({
        error: 'Gemini API quota exceeded or rate limit reached. Please wait a moment and tap Retry.',
        rateLimited: true,
      });
    }

    return res.status(500).json({
      error: 'Sakha AI is temporarily unavailable. Tap retry to try again.',
    });
  }
}

module.exports = {
  handleChat,
  buildSystemInstruction,
  parseActionAndChips,
  parseSources,
  inferFallbackAction,
  inferFallbackChips,
  generateCatalogFallbackResponse,
  sanitizeExamContext,
};
