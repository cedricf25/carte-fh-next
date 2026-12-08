// Classement d'une visite d'après son User-Agent : humain, robot d'IA, moteur de
// recherche (et aperçus de liens des réseaux sociaux) ou autre robot.

export const VISITOR_KINDS = ["human", "ai", "search", "bot"];

const AI_BOTS = [
    [/GPTBot/i, "GPTBot"],
    [/ChatGPT-User/i, "ChatGPT-User"],
    [/OAI-SearchBot/i, "OAI-SearchBot"],
    [/ClaudeBot|Claude-User|Claude-SearchBot|anthropic-ai/i, "ClaudeBot"],
    [/PerplexityBot|Perplexity-User/i, "PerplexityBot"],
    [/Google-Extended/i, "Google-Extended"],
    [/CCBot/i, "CCBot"],
    [/Bytespider/i, "Bytespider"],
    [/Amazonbot/i, "Amazonbot"],
    [/Applebot-Extended/i, "Applebot-Extended"],
    [/Meta-ExternalAgent|meta-externalfetcher/i, "Meta-ExternalAgent"],
    [/cohere-ai/i, "Cohere"],
    [/Diffbot/i, "Diffbot"],
    [/YouBot/i, "YouBot"],
    [/MistralAI/i, "MistralAI"],
];

const SEARCH_RE =
    /Googlebot|Bingbot|DuckDuckBot|YandexBot|Baiduspider|Slurp|Sogou|Exabot|Qwantbot|Applebot|facebookexternalhit|Twitterbot|LinkedInBot|Pinterestbot|TelegramBot|WhatsApp|SkypeUriPreview|Discordbot|Slackbot/i;
const GENERIC_BOT_RE =
    /bot\b|bot\/|crawl|spider|slurp|preview|monitor|pingdom|uptime|fetch\b|curl\/|wget\/|headless|phantomjs|puppeteer|playwright|scrapy|python-requests|python-urllib|aiohttp|go-http-client|http[-_]?client|axios|okhttp|node-fetch|undici/i;

/** Nom du robot d'IA reconnu dans le User-Agent, ou null. */
export function aiBotName(userAgent) {
    return AI_BOTS.find(([re]) => re.test(userAgent ?? ""))?.[1] ?? null;
}

export function classifyVisitor(userAgent) {
    if (!userAgent) return "bot";
    if (aiBotName(userAgent)) return "ai";
    if (SEARCH_RE.test(userAgent)) return "search";
    if (GENERIC_BOT_RE.test(userAgent)) return "bot";
    return "human";
}
