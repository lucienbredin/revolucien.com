// Tiny front Worker: serve the static site unchanged, and record anonymous
// HTML page views in Workers Analytics Engine. No client JavaScript is added.

const SAME_SITE_HOSTS = new Set([
  "revolucien.com",
  "www.revolucien.com",
  "lucienbredin.com",
  "www.lucienbredin.com",
]);

// Coarse crawler / automation match. Keep this as a single regex so the
// Worker stays small. Missing UA and missing Accept-Language are handled
// separately as bot signals.
const BOT_UA =
  /bot|crawler|spider|crawling|slurp|bingpreview|facebookexternalhit|embedly|quora link preview|whatsapp|telegrambot|discordbot|linkedinbot|pinterest|redditbot|applebot|duckduck|yandex|baidu|sogou|exabot|ia_archiver|semrush|ahrefs|mj12bot|dotbot|petalbot|bytespider|gptbot|chatgpt|claudebot|anthropic|ccbot|google-extended|googleother|amazonbot|perplexity|youbot|cohere-ai|meta-external|imagesift|omgili|diffbot|scrapy|python-requests|python-urllib|aiohttp|go-http-client|java\/|libwww|wget|curl|httpie|postman|insomnia|headless|phantomjs|selenium|puppeteer|playwright|chrome-lighthouse|pagespeed|pingdom|uptimerobot|statuscake|site24x7|feedfetcher|validator|preview|monitor|checker|scanner|nikto|sqlmap|masscan|zgrab|nmap|httpclient/i;

export default {
  async fetch(request, env) {
    // Always serve through the assets binding so status codes, headers,
    // trailing-slash redirects, and the custom 404 page stay the same.
    const response = await env.ASSETS.fetch(request);

    try {
      maybeRecordPageview(request, response, env);
    } catch (error) {
      // Analytics must never change or fail the response.
      console.error("pageview analytics failed", error);
    }

    return response;
  },
};

function maybeRecordPageview(request, response, env) {
  if (request.method !== "GET" || response.status !== 200) return;

  const contentType = response.headers.get("content-type") || "";
  if (!contentType.toLowerCase().startsWith("text/html")) return;

  const url = new URL(request.url);
  const path = truncate(url.pathname || "/", 96);
  const ua = request.headers.get("user-agent") || "";
  const cf = request.cf;

  // Blob order (keep in sync with ANALYTICS.md):
  // 1 path
  // 2 referrer host
  // 3 country
  // 4 device class
  // 5 browser family
  // 6 utm_source
  // 7 is_bot
  const blobs = [
    path,
    referrerHost(request, url),
    countryOf(cf),
    deviceClass(ua),
    browserFamily(ua),
    truncate(url.searchParams.get("utm_source") || "", 128),
    isBot(request, ua, cf) ? "bot" : "human",
  ];

  env.PAGEVIEWS.writeDataPoint({
    indexes: [path],
    blobs,
    doubles: [1],
  });

  const host = url.hostname;
  if (host === "localhost" || host === "127.0.0.1") {
    console.log("pageview", JSON.stringify({ indexes: [path], blobs, doubles: [1] }));
  }
}

function referrerHost(request, url) {
  const referer = request.headers.get("referer");
  if (!referer) return "";
  try {
    const host = new URL(referer).hostname.toLowerCase();
    if (!host || SAME_SITE_HOSTS.has(host) || host === url.hostname.toLowerCase()) {
      return "";
    }
    return truncate(host, 253);
  } catch {
    return "";
  }
}

function countryOf(cf) {
  const country = cf && typeof cf.country === "string" ? cf.country : "";
  return country;
}

function deviceClass(ua) {
  if (!ua) return "desktop";
  if (/iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobile))/i.test(ua)) return "tablet";
  if (/Mobi|iPhone|iPod|Android.*Mobile|Windows Phone|Opera Mini|IEMobile/i.test(ua)) {
    return "mobile";
  }
  return "desktop";
}

function browserFamily(ua) {
  if (!ua) return "other";
  if (/Edg\//i.test(ua)) return "edge";
  if (/OPR\/|Opera/i.test(ua)) return "opera";
  if (/Firefox\//i.test(ua)) return "firefox";
  if (/Chrome\//i.test(ua) || /CriOS\//i.test(ua)) return "chrome";
  if (/Safari\//i.test(ua)) return "safari";
  return "other";
}

function isBot(request, ua, cf) {
  if (!ua.trim()) return true;
  if (!request.headers.get("accept-language")) return true;
  if (BOT_UA.test(ua)) return true;

  // Plan-dependent Cloudflare signals. Guard every field: they are absent
  // on many plans and in local development.
  const category = cf && cf.verifiedBotCategory;
  if (typeof category === "string" && category.trim() !== "") return true;

  const botManagement = cf && cf.botManagement;
  if (botManagement && typeof botManagement === "object" && botManagement.verifiedBot === true) {
    return true;
  }

  return false;
}

function truncate(value, maxBytes) {
  const text = String(value);
  if (text.length <= maxBytes) return text;
  return text.slice(0, maxBytes);
}
