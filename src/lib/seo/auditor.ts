import { env } from "@/lib/config/env";
import { withMonitoring } from "@/lib/monitoring";
import { writeAuditLog } from "@/lib/audit/logger";
import { lookup } from "node:dns";
import { promisify } from "node:util";

const lookupAsync = promisify(lookup);

export interface VisibilityAuditResult {
  url: string;
  overallScore: number;
  categoryScores: Record<string, number>;
  findings: Array<{
    category: string;
    severity: "info" | "warning" | "critical";
    title: string;
    description: string;
    fix: string;
    pageUrl?: string;
    location?: string;
    affectedItems?: string[];
    affectedItemCount?: number;
  }>;
  recommendations: Array<{
    title: string;
    description: string;
    impact: "low" | "medium" | "high";
    effort: "low" | "medium" | "high";
  }>;
}

export interface ExtractedPageData {
  url: string;
  statusCode: number;
  title: string | null;
  metaDescription: string | null;
  metaKeywords: string | null;
  canonicalUrl: string | null;
  robotsMeta: string | null;
  h1: string[];
  h2: string[];
  h3: string[];
  images: Array<{ src: string | null; alt: string | null }>;
  links: Array<{ href: string | null; text: string | null; isInternal: boolean }>;
  wordCount: number;
  loadTimeMs: number;
  hasViewport: boolean;
  hasCharset: boolean;
  openGraph: Record<string, string | null>;
  twitterCard: Record<string, string | null>;
  structuredData: Array<{ type: string | null }>;
}

const FINDING_LOCATIONS: Record<string, string> = {
  "Missing or too short page title": "HTML <head> → <title>",
  "Page title too long": "HTML <head> → <title>",
  "Missing or short meta description": 'HTML <head> → <meta name="description">',
  "Meta description too long": 'HTML <head> → <meta name="description">',
  "No canonical URL": 'HTML <head> → <link rel="canonical">',
  "Missing charset declaration": "HTML <head> → character encoding",
  "Missing viewport meta tag": 'HTML <head> → <meta name="viewport">',
  "Page returned HTTP": "Page response",
  "No H1 heading found": "HTML body → <h1>",
  "Multiple H1 headings": "HTML body → <h1> elements",
  "Thin content": "HTML body → visible text",
  "No internal links": "HTML body → internal <a> links",
  "Slow page load": "Page load",
  "Moderate page load time": "Page load",
  "Not mobile-friendly": 'HTML head → <meta name="viewport">',
  "Many images may slow page": "HTML body → image resources",
  "Page title not AI-friendly": "HTML head → <title>",
  "Weak meta description for AI": 'HTML head → <meta name="description">',
  "No H1 for AI content structure": "HTML body → <h1>",
  "Insufficient content for AI understanding": "HTML body → visible text",
  "No structured data (schema.org)": "HTML → JSON-LD structured data",
  "Limited Open Graph tags": "HTML head → Open Graph meta tags",
  "Limited Twitter Card tags": "HTML head → Twitter Card meta tags",
  "No schema.org structured data": "HTML → JSON-LD structured data",
};

const USER_AGENT =
  "Mozilla/5.0 (compatible; AdPilot-VisibilityBot/1.0; +https://adpilot.ai/bot)";

// Private/reserved IP ranges per RFC 1918, RFC 5735, RFC 6598, RFC 4193, etc.
const PRIVATE_IPV4_PATTERNS = [
  /^0\.0\.0\.0/,
  /^10\./,
  /^127\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2[0-9]|3[01])\./,
  /^192\.168\./,
  /^100\.(6[4-9]|7[0-9]|8[0-9]|9[0-9]|1[0-1][0-9]|12[0-7])\./,
  /^224\./,
  /^240\./,
  /^255\./,
];

const PRIVATE_IPV6_PATTERNS = [
  /^::1$/,
  /^::ffff:127\./,
  /^fe80:/,
  /^fc00:/,
  /^::$/,
];

function isPrivateIp(ip: string): boolean {
  return (
    PRIVATE_IPV4_PATTERNS.some((p) => p.test(ip)) ||
    PRIVATE_IPV6_PATTERNS.some((p) => p.test(ip))
  );
}

/**
 * Validates a URL to prevent SSRF attacks.
 * Ensures http/https scheme only and that the host (or its DNS resolution)
 * does not resolve to a private/internal IP address.
 */
async function validateUrlForSsrf(urlString: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(urlString);
  } catch {
    throw new Error("Invalid URL format");
  }

  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error(`Unsupported protocol: ${url.protocol}`);
  }

  const hostname = url.hostname;

  // If hostname is already a literal IP, check directly.
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname)) {
    if (isPrivateIp(hostname)) {
      throw new Error("Access to private IP addresses is not allowed");
    }
    return url;
  }

  // Resolve DNS and verify no resolved address is private.
  try {
    const addresses = await lookupAsync(hostname, { all: true });
    const addrs = Array.isArray(addresses) ? addresses : [addresses];
    for (const { address } of addrs) {
      if (isPrivateIp(address)) {
        throw new Error(`Domain resolves to private IP: ${address}`);
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes("private IP")) {
      throw err;
    }
    // DNS resolution failures are not fatal here — the fetch below will fail naturally.
  }

  return url;
}

async function fetchPage(url: string): Promise<{
  html: string;
  statusCode: number;
  loadTimeMs: number;
}> {
  const validatedUrl = await validateUrlForSsrf(url);
  const start = Date.now();
  const res = await fetch(validatedUrl.href, {
    headers: { "User-Agent": USER_AGENT, Accept: "text/html" },
    signal: AbortSignal.timeout(15000),
  });
  const html = await res.text();
  return { html, statusCode: res.status, loadTimeMs: Date.now() - start };
}

function extractText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractMeta(html: string, name: string): string | null {
  const m = html.match(
    new RegExp(
      `<meta[^>]+(?:name|property)=["']${name}["'][^>]*content=["']([^"']*)["']`,
      "i",
    ),
  );
  return m ? m[1] : null;
}

function extractCanonical(html: string): string | null {
  const m = html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']*)["']/i);
  return m ? m[1] : null;
}

function extractTag(html: string, tag: string): string[] {
  const regex = new RegExp(`<${tag}[^>]*>(.*?)<\\/${tag}>`, "gi");
  const matches: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = regex.exec(html)) !== null) {
    matches.push(m[1].replace(/<[^>]+>/g, " ").trim());
  }
  return matches;
}

function extractImages(html: string): Array<{ src: string | null; alt: string | null }> {
  const regex = /<img[^>]+>/gi;
  const imgs: Array<{ src: string | null; alt: string | null }> = [];
  let m: RegExpExecArray | null;
  while ((m = regex.exec(html)) !== null) {
    const tag = m[0];
    const srcM = tag.match(/src=["']([^"']*)["']/i);
    const altM = tag.match(/alt=["']([^"']*)["']/i);
    imgs.push({ src: srcM ? srcM[1] : null, alt: altM ? altM[1] : null });
  }
  return imgs;
}

function extractLinks(
  html: string,
  baseUrl: string,
): Array<{ href: string | null; text: string | null; isInternal: boolean }> {
  const baseHost = new URL(baseUrl).hostname;
  const regex = /<a[^>]+href=["']([^"']*)["'][^>]*>(.*?)<\/a>/gi;
  const links: Array<{ href: string | null; text: string | null; isInternal: boolean }> = [];
  let m: RegExpExecArray | null;
  while ((m = regex.exec(html)) !== null) {
    const href = m[1];
    const text = m[2].replace(/<[^>]+>/g, " ").trim();
    let isInternal = false;
    try {
      const url = new URL(href, baseUrl);
      isInternal = url.hostname === baseHost;
    } catch {
      isInternal = href.startsWith("/") || href.startsWith("#");
    }
    links.push({ href, text: text || null, isInternal });
  }
  return links;
}

function extractOpenGraph(html: string): Record<string, string | null> {
  const og: Record<string, string | null> = {};
  const regex = /<meta[^>]+property=["']og:([a-z_]+)["'][^>]+content=["']([^"']*)["']/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(html)) !== null) {
    og[m[1]] = m[2];
  }
  return og;
}

function extractTwitterCard(html: string): Record<string, string | null> {
  const tc: Record<string, string | null> = {};
  const regex = /<meta[^>]+name=["']twitter:([a-z_]+)["'][^>]+content=["']([^"']*)["']/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(html)) !== null) {
    tc[m[1]] = m[2];
  }
  return tc;
}

function extractStructuredData(html: string): Array<{ type: string | null }> {
  const regex = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  const items: Array<{ type: string | null }> = [];
  let m: RegExpExecArray | null;
  while ((m = regex.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(m[1]);
      const type = Array.isArray(parsed) ? parsed[0]?.["@type"] : parsed?.["@type"];
      items.push({ type: type ?? null });
    } catch {
      items.push({ type: null });
    }
  }
  return items;
}

function scoreTechnicalSEO(data: ExtractedPageData): { score: number; findings: VisibilityAuditResult["findings"] } {
  const findings: VisibilityAuditResult["findings"] = [];
  let score = 100;

  if (!data.title || data.title.length < 10) {
    score -= 20;
    findings.push({
      category: "Technical SEO",
      severity: "critical",
      title: "Missing or too short page title",
      description: `Page title is "${data.title ?? ""}". Should be 10-60 characters.`,
      fix: "Add a descriptive <title> tag between 10 and 60 characters.",
    });
  } else if (data.title.length > 60) {
    score -= 10;
    findings.push({
      category: "Technical SEO",
      severity: "warning",
      title: "Page title too long",
      description: `Title is ${data.title.length} characters. Keep under 60.`,
      fix: "Shorten the <title> tag to 60 characters or fewer.",
    });
  }

  if (!data.metaDescription || data.metaDescription.length < 50) {
    score -= 15;
    findings.push({
      category: "Technical SEO",
      severity: "warning",
      title: "Missing or short meta description",
      description: `Meta description is "${data.metaDescription ?? ""}". Should be 50-160 characters.`,
      fix: "Add a <meta name='description'> tag between 50 and 160 characters.",
    });
  } else if (data.metaDescription.length > 160) {
    score -= 10;
    findings.push({
      category: "Technical SEO",
      severity: "warning",
      title: "Meta description too long",
      description: `Meta description is ${data.metaDescription.length} characters. Keep under 160.`,
      fix: "Shorten the meta description to 160 characters or fewer.",
    });
  }

  if (!data.canonicalUrl) {
    score -= 10;
    findings.push({
      category: "Technical SEO",
      severity: "warning",
      title: "No canonical URL",
      description: "No <link rel='canonical'> found on the page.",
      fix: "Add a canonical URL to avoid duplicate content issues.",
    });
  }

  if (!data.hasCharset) {
    score -= 10;
    findings.push({
      category: "Technical SEO",
      severity: "warning",
      title: "Missing charset declaration",
      description: "No character encoding declared in <head>.",
      fix: "Add <meta charset='UTF-8'> in the document <head>.",
    });
  }

  if (!data.hasViewport) {
    score -= 10;
    findings.push({
      category: "Technical SEO",
      severity: "warning",
      title: "Missing viewport meta tag",
      description: "Page lacks a viewport meta tag for mobile responsiveness.",
      fix: "Add <meta name='viewport' content='width=device-width, initial-scale=1'>.",
    });
  }

  if (data.statusCode !== 200) {
    score -= 25;
    findings.push({
      category: "Technical SEO",
      severity: "critical",
      title: `Page returned HTTP ${data.statusCode}`,
      description: "Search engines may not index error pages.",
      fix: "Ensure the URL returns HTTP 200 OK.",
    });
  }

  return { score: Math.max(0, score), findings };
}

function scoreContentSEO(data: ExtractedPageData): { score: number; findings: VisibilityAuditResult["findings"] } {
  const findings: VisibilityAuditResult["findings"] = [];
  let score = 100;

  if (data.h1.length === 0) {
    score -= 25;
    findings.push({
      category: "Content SEO",
      severity: "critical",
      title: "No H1 heading found",
      description: "Page has no <h1> heading.",
      fix: "Add a single descriptive <h1> heading to the page.",
    });
  } else if (data.h1.length > 1) {
    score -= 15;
    findings.push({
      category: "Content SEO",
      severity: "warning",
      title: "Multiple H1 headings",
      description: `Page has ${data.h1.length} <h1> tags. Use only one per page.`,
      fix: "Use only one <h1> per page; demote others to <h2>.",
    });
  }

  if (data.wordCount < 300) {
    score -= 20;
    findings.push({
      category: "Content SEO",
      severity: "warning",
      title: "Thin content",
      description: `Page has approximately ${data.wordCount} words. Aim for 300+.`,
      fix: "Add more unique, relevant content to the page.",
    });
  }

  const imagesWithoutAlt = data.images.filter((img) => !img.alt).length;
  if (imagesWithoutAlt > 0) {
    score -= Math.min(20, imagesWithoutAlt * 5);
    findings.push({
      category: "Content SEO",
      severity: "warning",
      title: `${imagesWithoutAlt} image(s) missing alt text`,
      description: "Images without alt text hurt accessibility and image SEO.",
      fix: "Add descriptive alt attributes to all images.",
    });
  }

  if (data.links.length > 0) {
    const internalLinks = data.links.filter((l) => l.isInternal).length;
    if (internalLinks === 0) {
      score -= 10;
      findings.push({
        category: "Content SEO",
        severity: "warning",
        title: "No internal links",
        description: "Page has no internal links to other pages on the site.",
        fix: "Add internal links to related content.",
      });
    }
  }

  return { score: Math.max(0, score), findings };
}

function scorePerformanceMobile(data: ExtractedPageData): { score: number; findings: VisibilityAuditResult["findings"] } {
  const findings: VisibilityAuditResult["findings"] = [];
  let score = 100;
  if (data.loadTimeMs > 5000) {
    score -= 25;
    findings.push({ category: "Performance & Mobile", severity: "warning", title: "Slow page load", description: `Page loaded in ${data.loadTimeMs}ms. Aim for under 3 seconds.`, fix: "Optimize images, enable compression, and reduce render-blocking resources." });
  } else if (data.loadTimeMs > 3000) {
    score -= 10;
    findings.push({ category: "Performance & Mobile", severity: "info", title: "Moderate page load time", description: `Page loaded in ${data.loadTimeMs}ms.`, fix: "Consider image optimization and caching to improve speed." });
  }
  if (!data.hasViewport) {
    score -= 20;
    findings.push({ category: "Performance & Mobile", severity: "warning", title: "Not mobile-friendly", description: "Missing viewport meta tag harms mobile SEO.", fix: "Add <meta name='viewport' content='width=device-width, initial-scale=1'>." });
  }
  const largeImages = data.images.filter((img) => img.src && img.src.includes(".jpg")).length;
  if (largeImages > 5) {
    score -= 10;
    findings.push({ category: "Performance & Mobile", severity: "info", title: "Many images may slow page", description: "Multiple unoptimized images can delay rendering.", fix: "Compress images and use modern formats (WebP, AVIF)." });
  }
  return { score: Math.max(0, score), findings };
}

function scoreAIReadability(data: ExtractedPageData): { score: number; findings: VisibilityAuditResult["findings"] } {
  const findings: VisibilityAuditResult["findings"] = [];
  let score = 100;
  if (!data.title || data.title.length < 10) {
    score -= 20;
    findings.push({ category: "AI Readability", severity: "warning", title: "Page title not AI-friendly", description: "AI models rely on clear page titles to understand content.", fix: "Write a clear, descriptive title summarizing the page topic." });
  }
  if (!data.metaDescription || data.metaDescription.length < 50) {
    score -= 15;
    findings.push({ category: "AI Readability", severity: "warning", title: "Weak meta description for AI", description: "AI summarization tools use meta descriptions as context.", fix: "Write a concise meta description that summarizes the page." });
  }
  if (data.h1.length === 0) {
    score -= 20;
    findings.push({ category: "AI Readability", severity: "warning", title: "No H1 for AI content structure", description: "AI crawlers use H1 to identify the main topic.", fix: "Add a clear H1 heading describing the page's primary topic." });
  }
  if (data.wordCount < 200) {
    score -= 15;
    findings.push({ category: "AI Readability", severity: "warning", title: "Insufficient content for AI understanding", description: "AI models need enough text to extract meaning.", fix: "Add at least 200 words of relevant content." });
  }
  if (data.structuredData.length === 0) {
    score -= 10;
    findings.push({ category: "AI Readability", severity: "info", title: "No structured data (schema.org)", description: "Structured data helps AI understand page entities.", fix: "Add JSON-LD schema markup (Organization, Article, Product, etc.)." });
  }
  return { score: Math.max(0, score), findings };
}

function scoreSocialSchema(data: ExtractedPageData): { score: number; findings: VisibilityAuditResult["findings"] } {
  const findings: VisibilityAuditResult["findings"] = [];
  let score = 100;
  const ogKeys = Object.keys(data.openGraph).filter((k) => data.openGraph[k]);
  if (ogKeys.length < 3) {
    score -= 20;
    findings.push({ category: "Social & Schema", severity: "info", title: "Limited Open Graph tags", description: `Found ${ogKeys.length} Open Graph properties. Social previews may be poor.`, fix: "Add og:title, og:description, og:image, og:url, og:type." });
  }
  const twitterKeys = Object.keys(data.twitterCard).filter((k) => data.twitterCard[k]);
  if (twitterKeys.length < 2) {
    score -= 15;
    findings.push({ category: "Social & Schema", severity: "info", title: "Limited Twitter Card tags", description: "Twitter previews may not display correctly.", fix: "Add twitter:card, twitter:title, twitter:description, twitter:image." });
  }
  if (data.structuredData.length === 0) {
    score -= 15;
    findings.push({ category: "Social & Schema", severity: "info", title: "No schema.org structured data", description: "Rich snippets and AI understanding benefit from structured data.", fix: "Implement JSON-LD structured data for the page type." });
  }
  return { score: Math.max(0, score), findings };
}

function generateRecommendations(
  categoryScores: Record<string, number>,
  findings: VisibilityAuditResult["findings"],
): VisibilityAuditResult["recommendations"] {
  const recs: VisibilityAuditResult["recommendations"] = [];
  const sortedCategories = Object.entries(categoryScores).sort((a, b) => a[1] - b[1]);
  for (const [category, score] of sortedCategories) {
    if (score < 70) {
      recs.push({
        title: `Improve ${category} score`,
        description: `${category} scored ${score}/100. Address the findings below to raise it.`,
        impact: score < 50 ? "high" : "medium",
        effort: "medium",
      });
    }
  }
  const criticalFindings = findings.filter((f) => f.severity === "critical");
  if (criticalFindings.length > 0) {
    recs.push({
      title: "Fix critical issues first",
      description: `${criticalFindings.length} critical issue(s) found. Resolving these will have the biggest impact.`,
      impact: "high",
      effort: "high",
    });
  }
  const hasNoSchema = findings.some(
    (f) => f.title.includes("structured data") || f.title.includes("schema.org"),
  );
  if (hasNoSchema) {
    recs.push({
      title: "Add schema.org structured data",
      description: "Structured data improves search visibility and AI readability.",
      impact: "medium",
      effort: "medium",
    });
  }
  return recs;
}

/**
 * Run a visibility audit on a URL.
 * Fetches the page, extracts SEO metadata, scores it, and returns results.
 */
export async function auditUrl(url: string): Promise<VisibilityAuditResult> {
  return withMonitoring("visibility.audit", async () => {
    const normalizedUrl = url.startsWith("http") ? url : `https://${url}`;
    const { html, statusCode, loadTimeMs } = await fetchPage(normalizedUrl);

    const data: ExtractedPageData = {
      url: normalizedUrl,
      statusCode,
      title: (extractMeta(html, "title") ?? extractTag(html, "title")[0]) ?? null,
      metaDescription: extractMeta(html, "description"),
      metaKeywords: extractMeta(html, "keywords"),
      canonicalUrl: extractCanonical(html),
      robotsMeta: extractMeta(html, "robots"),
      h1: extractTag(html, "h1"),
      h2: extractTag(html, "h2"),
      h3: extractTag(html, "h3"),
      images: extractImages(html),
      links: extractLinks(html, normalizedUrl),
      wordCount: extractText(html).split(/\s+/).filter(Boolean).length,
      loadTimeMs,
      hasViewport: /<meta[^>]+name=["']viewport["']/i.test(html),
      hasCharset: /<meta[^>]+charset=["']?[^"'>]*["']?/i.test(html),
      openGraph: extractOpenGraph(html),
      twitterCard: extractTwitterCard(html),
      structuredData: extractStructuredData(html),
    };

    const technical = scoreTechnicalSEO(data);
    const content = scoreContentSEO(data);
    const aiReadability = scoreAIReadability(data);
    const performance = scorePerformanceMobile(data);
    const social = scoreSocialSchema(data);

    const categoryScores = {
      "Technical SEO": technical.score,
      "Content SEO": content.score,
      "AI Readability": aiReadability.score,
      "Performance & Mobile": performance.score,
      "Social & Schema": social.score,
    };

    const weights: Record<string, number> = {
      "Technical SEO": 0.3,
      "Content SEO": 0.25,
      "AI Readability": 0.2,
      "Performance & Mobile": 0.15,
      "Social & Schema": 0.1,
    };
    const overallScore = Math.round(
      Object.entries(categoryScores).reduce(
        (sum, [cat, score]) => sum + score * (weights[cat] ?? 0),
        0,
      ),
    );

    const rawFindings = [
      ...technical.findings,
      ...content.findings,
      ...aiReadability.findings,
      ...performance.findings,
      ...social.findings,
    ];
    const missingAltImages = data.images.filter((image) => !image.alt && image.src);
    const allFindings = rawFindings.map((finding) => {
      const isMissingAlt = finding.title.endsWith(" image(s) missing alt text");
      return {
        ...finding,
        pageUrl: normalizedUrl,
        location: isMissingAlt
          ? "HTML body → <img> elements without alt text"
          : Object.entries(FINDING_LOCATIONS).find(([title]) =>
              finding.title.startsWith(title),
            )?.[1] ?? "Page-level check",
        ...(isMissingAlt
          ? {
              affectedItems: missingAltImages
                .slice(0, 10)
                .map((image) => {
                  try {
                    return new URL(image.src!, normalizedUrl).href;
                  } catch {
                    return image.src!;
                  }
                }),
              affectedItemCount: missingAltImages.length,
            }
          : {}),
      };
    });

    const recommendations = generateRecommendations(categoryScores, allFindings);

    return {
      url: normalizedUrl,
      overallScore,
      categoryScores,
      findings: allFindings,
      recommendations,
    };
  });
}

import type { SupabaseClient } from "@/lib/supabase/server";

export async function saveAudit(
  supabase: SupabaseClient,
  organizationId: string,
  url: string,
  result: VisibilityAuditResult,
) {
  const { data, error } = await supabase
    .from("visibility_audits")
    .insert({
      organization_id: organizationId,
      url,
      status: "completed",
      overall_score: result.overallScore,
      category_scores: result.categoryScores,
      findings: result.findings,
      recommendations: result.recommendations,
    })
    .select("*")
    .single();

  if (error) throw new Error(`Failed to save audit: ${error.message}`);
  return data;
}