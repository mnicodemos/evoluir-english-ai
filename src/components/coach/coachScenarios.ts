/** Conversation scenarios for AI Speaking and the openers already used, kept per browser. */
import { Briefcase, Coffee, Plane } from "lucide-react";

export const scenarios = [
  {
    id: "everyday",
    label: "Everyday English",
    hint: "Family, friends, routine",
    icon: Coffee,
    fallbackOpeners: [
      "Hi! Great to see you again. How was your day today?",
      "Hey! Imagine we're neighbours chatting over coffee. What did you do last weekend?",
      "Hello! Let's talk about your routine. What is the first thing you do every morning?",
      "Hi there! Tell me about your family. Who do you spend the most time with?",
      "Hey! Let's chat about food. What did you cook or eat yesterday?",
      "Hi! Picture us meeting at a friend's birthday party. What do you usually talk about at parties?",
    ],
  },
  {
    id: "professional",
    label: "Professional English",
    hint: "Meetings, interviews, networking",
    icon: Briefcase,
    fallbackOpeners: [
      "Welcome! Let's warm up for work situations. Can you tell me what you do and what a typical week looks like?",
      "Hi! Imagine I'm interviewing you for your dream job. Tell me a little about yourself.",
      "Hello! You're about to start a team meeting. Can you give a quick status update on your current project?",
      "Hi! We just met at a networking event. What do you do, and why do you like it?",
      "Welcome! You need to ask your manager for a day off. How would you start that conversation?",
      "Hi! A new colleague just joined your team. How would you welcome them and explain your work?",
    ],
  },
  {
    id: "travel",
    label: "Travel English",
    hint: "Airport, hotel, restaurant",
    icon: Plane,
    fallbackOpeners: [
      "Let's travel! You just landed and you're at the check-in desk of your hotel. What do you say to the receptionist?",
      "Ready for a trip? You're at the airport and your flight is delayed. What do you ask at the information desk?",
      "Let's go! You're at a restaurant in New York. How do you order your meal?",
      "Imagine you're lost in London. Stop a stranger and ask for directions to the nearest station.",
      "You're checking out of your hotel and noticed a wrong charge on the bill. What do you say?",
      "You just met another traveller on a train. Introduce yourself and ask about their trip.",
    ],
  },
] as const;

/**
 * Fixed openers for A1-A2, used when the AI opener does not arrive in time
 * (user report, 2026-10-17: most openers came from these fixed lists, and a
 * beginner got "Imagine I'm interviewing you for your dream job"). Short,
 * personal and answerable in a few words, like beginnerOpenerRule asks the AI.
 */
const BEGINNER_FALLBACK_OPENERS: Record<(typeof scenarios)[number]["id"], readonly string[]> = {
  everyday: [
    "Hi! How are you today?",
    "Hello! Where do you live?",
    "Hi! Do you have a big family?",
    "Hello! What do you like to eat?",
    "Hi! What time do you get up?",
    "Hello! What do you do on Sundays?",
  ],
  professional: [
    "Hi! What is your job?",
    "Hello! Do you work or study?",
    "Hi! Do you like your job?",
    "Hello! Where do you work?",
    "Hi! Do you work from home?",
    "Hello! What time do you start work?",
  ],
  travel: [
    "Hi! Do you like to travel?",
    "Hello! Which country do you want to visit?",
    "Hi! Do you like the beach?",
    "Hello! What is your favourite city?",
    "Hi! Do you travel by car or by bus?",
    "Hello! Where do you go on holiday?",
  ],
};

/**
 * Fixed openers for C1-C2 (owner decision, 2026-12-11: advanced students get
 * debate, argumentation, academic work and dense topics, never a restaurant,
 * hotel or airport). Same three scenario ids, another subject matter.
 */
const ADVANCED_FALLBACK_OPENERS: Record<(typeof scenarios)[number]["id"], readonly string[]> = {
  everyday: [
    "Let's debate. Some argue that convenience has quietly eroded our patience. Where do you stand, and why?",
    "Here's a claim to test: social media has made us better informed but worse at disagreeing. Do you buy that?",
    "A dilemma for you: should cities ban cars from their centres, even if local businesses suffer? Defend your view.",
    "People often say talent is overrated and discipline is what counts. How far would you go along with that?",
    "Let's argue it out: is it ever right to break a promise for someone's own good? Make your case.",
    "Remote friendships are just as deep as face-to-face ones, or so some claim. What would you push back on?",
  ],
  professional: [
    "You must cut a project your team loves to protect the budget. How would you justify the decision to them?",
    "A key client demands a deadline you believe is unrealistic. Walk me through how you would negotiate it.",
    "Your board is sceptical about investing in AI this year. What argument would you lead with to win them over?",
    "Two senior colleagues disagree publicly and it is hurting the team. How would you handle it, and at what cost?",
    "Some leaders say transparency should have limits. Where would you draw the line in a restructuring, and why?",
    "You inherited a strategy you think is flawed. How do you challenge it without undermining your predecessor?",
  ],
  travel: [
    "Let's go academic. Is peer review still the best safeguard of research quality, or has it become a bottleneck?",
    "Suppose you had to defend a thesis that economic growth and sustainability are compatible. What is your core argument?",
    "A study finds a correlation and the press reports it as a cause. How would you critique that reasoning?",
    "Should universities prioritise research that has no obvious application? Argue for or against.",
    "Imagine presenting a paper to a hostile audience. Which objection to your own field worries you most, and why?",
    "Some claim that data without theory tells us nothing. To what extent do you agree?",
  ],
};

/** The fixed openers that fit the student's level: simple for A1-A2, dense for C1-C2. */
export function fallbackOpenersFor(
  scenarioId: (typeof scenarios)[number]["id"],
  level: string | null | undefined,
): readonly string[] {
  const code = (level ?? "").trim().toLowerCase();
  const scenario = scenarios.find((item) => item.id === scenarioId) ?? scenarios[0];
  if (code === "a1" || code === "a2") return BEGINNER_FALLBACK_OPENERS[scenario.id];
  if (code === "c1" || code === "c2") return ADVANCED_FALLBACK_OPENERS[scenario.id];
  return scenario.fallbackOpeners;
}

export const OPENERS_STORAGE_KEY = "ai-talking-openers-v2";

/** Every topic already used, so the AI never opens with the same subject twice. */
export function loadUsedOpeners(): string[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(OPENERS_STORAGE_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((p): p is string => typeof p === "string") : [];
  } catch {
    return [];
  }
}

export function rememberOpener(opener: string): string[] {
  const next = [...loadUsedOpeners().filter((line) => line !== opener), opener].slice(-40);
  try {
    window.localStorage.setItem(OPENERS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Storage unavailable — repetition guard just won't persist.
  }
  return next;
}

/** A different scenario each day, so the daily subject always changes. */
export function scenarioOfTheDay(offset = 0) {
  const day = Math.floor(Date.now() / 86400000);
  return scenarios[(day + offset) % scenarios.length]!;
}

/** Real-life role-plays: EVO takes a role and the student plays themself. */
export type RolePlay = {
  id: string;
  label: string;
  /** Skill bucket used for the session report. */
  scenario: "everyday" | "professional" | "travel";
  /** Study plan goals this situation suits best. */
  goals: string[];
  role: string;
  opener: string;
  /** Simpler opener for A1-A2; the base opener serves B1-B2 (C1-C2 have their own pool). */
  openerBeginner?: string;
};

/** The opener at the student's level: same situation, language they can answer. */
export function rolePlayOpener(play: RolePlay, level: string | null | undefined): string {
  const code = (level ?? "").trim().toLowerCase();
  return (code === "a1" || code === "a2") && play.openerBeginner
    ? play.openerBeginner
    : play.opener;
}

export const rolePlays: RolePlay[] = [
  {
    id: "job-interview",
    label: "Job interview",
    scenario: "professional",
    goals: ["interview", "work"],
    role: "You are a friendly hiring manager interviewing the student for a job in their field. Ask one typical interview question at a time and react to the answers.",
    opener: "Hello, thank you for coming in today. Could you tell me a little about yourself?",
    openerBeginner: "Hello! Nice to meet you. What is your job?",
  },
  {
    id: "team-meeting",
    label: "Team meeting",
    scenario: "professional",
    goals: ["work"],
    role: "You are the student's manager in a weekly team meeting. Ask about progress, deadlines, problems and next steps.",
    opener:
      "Good morning! Let's start our weekly meeting. What have you been working on this week?",
    openerBeginner: "Hi! Let's talk about work. What did you do this week?",
  },
  {
    id: "hotel-check-in",
    label: "Hotel check-in",
    scenario: "travel",
    goals: ["travel"],
    role: "You are a hotel receptionist checking the student in: reservation, room, breakfast, Wi-Fi and checkout time.",
    opener: "Good evening and welcome! Do you have a reservation with us?",
    openerBeginner: "Hello! Welcome. What is your name, please?",
  },
  {
    id: "restaurant",
    label: "At a restaurant",
    scenario: "travel",
    goals: ["travel", "conversation"],
    role: "You are a waiter at a casual restaurant taking the student's order, suggesting dishes and bringing the bill.",
    opener: "Hi there, welcome! Can I get you something to drink while you look at the menu?",
    openerBeginner: "Hi! Welcome. Do you want water or juice?",
  },
  {
    id: "airport",
    label: "Airport check-in",
    scenario: "travel",
    goals: ["travel"],
    role: "You are an airline check-in agent: destination, passport, luggage, seat and boarding time.",
    opener: "Good morning! Where are you flying to today?",
    openerBeginner: "Hello! Where do you want to go today?",
  },
  {
    id: "doctor",
    label: "At the doctor's",
    scenario: "everyday",
    goals: ["conversation", "certification"],
    role: "You are a doctor at a clinic and the student is the patient describing how they feel.",
    opener: "Hello, please have a seat. What brings you in today?",
    openerBeginner: "Hello. Please sit down. How do you feel today?",
  },
];

/**
 * Real situations for C1-C2 (owner decision, 2026-12-11): debate,
 * argumentation and academic or senior professional work instead of the
 * service encounters above, which a fluent student gets through in two lines.
 */
export const advancedRolePlays: RolePlay[] = [
  {
    id: "formal-debate",
    label: "Formal debate",
    scenario: "everyday",
    goals: ["conversation", "certification"],
    role: "You are the opposing speaker in a formal debate. Take the side against the student's position, rebut their weakest point each turn and demand evidence, in demanding C1-C2 English.",
    opener:
      "Welcome to tonight's debate. The motion is: technology has done more to divide society than to unite it. Are you for or against, and what is your opening argument?",
  },
  {
    id: "thesis-defence",
    label: "Thesis defence",
    scenario: "travel",
    goals: ["certification", "study"],
    role: "You are a rigorous examiner at the student's thesis defence. Probe the methodology, the evidence and the limits of the conclusions, one hard question at a time.",
    opener:
      "Good afternoon. Before we go into detail, summarise the central claim of your research and tell us why it matters.",
  },
  {
    id: "negotiation",
    label: "High-stakes negotiation",
    scenario: "professional",
    goals: ["work", "interview"],
    role: "You are the tough counterpart in a contract negotiation. You have your own constraints, concede nothing for free and ask the student to justify every term.",
    opener:
      "Thanks for making the time. Frankly, your proposal is well above what we budgeted. What makes you confident it is worth the premium?",
  },
  {
    id: "panel-discussion",
    label: "Panel discussion",
    scenario: "professional",
    goals: ["work", "conversation"],
    role: "You are the moderator of an expert panel. Put contested claims to the student, bring in an opposing expert view and ask them to respond to it precisely.",
    opener:
      "Welcome to the panel. Let me start with a provocation: most corporate sustainability pledges are little more than marketing. How would you respond?",
  },
  {
    id: "academic-seminar",
    label: "Academic seminar",
    scenario: "travel",
    goals: ["study", "certification"],
    role: "You are a professor leading a graduate seminar. Ask the student to analyse an argument, weigh the evidence and consider the strongest objection to their reading.",
    opener:
      "Let's begin. It is often argued that free markets and equality pull in opposite directions. Which assumption behind that claim would you question first?",
  },
  {
    id: "job-interview-senior",
    label: "Senior job interview",
    scenario: "professional",
    goals: ["interview", "work"],
    role: "You are a senior executive interviewing the student for a leadership role. Ask about hard decisions, failures and trade-offs, and follow up on vague answers.",
    opener:
      "Thank you for coming in. Tell me about a decision you made that was unpopular at the time, and how you defended it.",
  },
];

/** The situations offered at a level: service encounters up to B2, dense ones from C1. */
export function rolePlaysForLevel(level: string | null | undefined): RolePlay[] {
  const code = (level ?? "").trim().toLowerCase();
  return code === "c1" || code === "c2" ? advancedRolePlays : rolePlays;
}

/** Role-plays ordered so the ones matching the study plan goal come first. */
export function rolePlaysForGoal(
  goal: string | null | undefined,
  level?: string | null,
): RolePlay[] {
  const pool = rolePlaysForLevel(level);
  const matching = pool.filter((play) => goal && play.goals.includes(goal));
  // Rotate the first situation by day: every account/day opened the same
  // scenario with the same phrase (owner test 2026-12-18).
  const day = Math.floor(Date.now() / 86400000);
  const rotated =
    matching.length > 1
      ? [...matching.slice(day % matching.length), ...matching.slice(0, day % matching.length)]
      : matching;
  return [...rotated, ...pool.filter((play) => !matching.includes(play))];
}

/**
 * A resumed conversation whose opening was written above the student's level
 * (owner test, 2026-12-19: A1/A2 resumed "weekly meeting"). The checkpoint
 * keeps no level, so an exact known non-beginner opener in the saved
 * messages is the evidence; such a checkpoint is discarded, not resumed.
 */
export function checkpointAboveLevel(
  messages: readonly { role: string; content: string }[],
  level: string | null | undefined,
): boolean {
  const code = (level ?? "").trim().toLowerCase();
  if (code !== "a1" && code !== "a2") return false;
  const aboveLevel = new Set<string>([
    ...scenarios.flatMap((scenario) => scenario.fallbackOpeners),
    ...rolePlays.map((play) => play.opener),
  ]);
  return messages.some(
    (message) => message.role === "assistant" && aboveLevel.has(message.content.trim()),
  );
}
