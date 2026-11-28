import {
  CATEGORIES,
  PLATFORM_FAQ_GROUPS,
  SEO_ARTICLES,
  TOOLS_CATALOG,
  getCategoryById,
  getToolBySlug,
  type CategoryInfo,
  type ToolCategoryId,
  type ToolMetadata,
} from "./catalog.ts";
import { PRO_FAQS, PRO_PLANS } from "./proPlans.ts";

export interface CategorySeoEntry {
  id: ToolCategoryId;
  slug: string;
  name: string;
  title: string;
  description: string;
  keywords: string[];
  canonicalPath: string;
  ogImagePath: string;
  ogType: "website" | "article";
  applicationCategory: string;
  toolCount: number;
}

export interface ToolSeoEntry {
  slug: string;
  category: ToolCategoryId;
  title: string;
  description: string;
  keywords: string[];
  canonicalPath: string;
  ogImagePath: string;
  ogType: "website" | "article";
  applicationCategory: string;
  applicationSubCategory: string;
  featureList: string[];
}

export interface StaticRouteSeoEntry {
  routeKey: string;
  title: string;
  description: string;
  keywords: string[];
  canonicalPath: string;
  ogImagePath: string;
  ogType: "website" | "article";
  robots?: string;
}

export interface ResolvedSeoMetadata {
  routeKey: string;
  title: string;
  description: string;
  keywords: string[];
  canonicalPath: string;
  canonicalUrl: string;
  ogImagePath: string;
  ogImageUrl: string;
  ogType: "website" | "article";
  robots: string;
  graph: Record<string, unknown>[];
  jsonLd: Record<string, unknown>;
  noscriptHtml: string;
}

export const SITE_SEO_CONFIG = {
	siteName: "WebUtilo",
	tagline: "Every Tool You Need. One Click Away.",
	locale: "en_US",
	defaultOgImage: "/og.svg",
	twitterCard: "summary_large_image",
	defaultRobots: "index, follow",
	brandDescription: "Privacy-first browser utility suite for PDF, image, video, audio, text, developer, and productivity workflows with zero file uploads and zero sign-up."
};
export const CATEGORY_APP_SCHEMA_TYPE: Record<ToolCategoryId, string> = {
	pdf: "UtilitiesApplication",
	image: "DesignApplication",
	video: "MultimediaApplication",
	audio: "MultimediaApplication",
	text: "UtilitiesApplication",
	developer: "DeveloperApplication",
	productivity: "BusinessApplication"
};
export const CATEGORY_SEO_KEYWORDS: Record<ToolCategoryId, string[]> = {
	pdf: [
		"free online pdf tools",
		"merge pdf",
		"compress pdf",
		"pdf to word",
		"sign pdf",
		"no upload pdf"
	],
	image: [
		"free online image tools",
		"compress image",
		"remove background",
		"passport photo maker",
		"webp converter"
	],
	video: [
		"free online video tools",
		"video compressor",
		"video trimmer",
		"video to gif",
		"extract audio"
	],
	audio: [
		"free online audio tools",
		"audio trimmer",
		"volume booster",
		"wav converter",
		"text to speech"
	],
	text: [
		"free online text tools",
		"word counter",
		"case converter",
		"browser text utility"
	],
	developer: [
		"free developer tools",
		"json formatter",
		"base64 encoder",
		"uuid generator",
		"sha-256 hash"
	],
	productivity: [
		"free productivity tools",
		"qr code generator",
		"password generator",
		"browser utilities"
	]
};
export function escapeSeoHtml(value: string): string {
	return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
export function serializeJsonLd(data: unknown): string {
	return JSON.stringify(data).replace(/</g, "\\u003c");
}
function normalizeBaseUrl(baseUrl: string): string {
	return baseUrl.replace(/\/+$/, "");
}
function buildCategoryEntry(cat: CategoryInfo): CategorySeoEntry {
	const catTools = TOOLS_CATALOG.filter((t) => t.category === cat.id);
	const dynamicDescription = cat.id === "pdf" ? `Use ${catTools.length} free online PDF tools directly in your browser. Merge, split, compress, sign, watermark, rotate, and convert PDF to Word, Excel, JPG, and more with zero uploads.` : cat.seoDescription;
	return {
		id: cat.id,
		slug: cat.slug,
		name: cat.name,
		title: cat.seoTitle,
		description: dynamicDescription,
		keywords: [
			cat.name.toLowerCase(),
			...CATEGORY_SEO_KEYWORDS[cat.id],
			"browser utility",
			"zero uploads"
		],
		canonicalPath: `/category/${cat.slug}`,
		ogImagePath: SITE_SEO_CONFIG.defaultOgImage,
		ogType: "website",
		applicationCategory: CATEGORY_APP_SCHEMA_TYPE[cat.id],
		toolCount: catTools.length
	};
}
function buildToolEntry(tool: ToolMetadata): ToolSeoEntry {
	const category = getCategoryById(tool.category);
	return {
		slug: tool.slug,
		category: tool.category,
		title: tool.seoTitle,
		description: tool.seoDescription,
		keywords: tool.keywords,
		canonicalPath: `/${tool.slug}`,
		ogImagePath: `/og/${tool.slug}.svg`,
		ogType: "website",
		applicationCategory: CATEGORY_APP_SCHEMA_TYPE[tool.category],
		applicationSubCategory: category?.name || "Online Utility",
		featureList: [
			"100% client-side browser processing (zero server uploads)",
			"No sign-up, account, or watermark required",
			`Engine: ${tool.engineLabel}`,
			`Supported formats: ${tool.supportedFormats.join(", ")}`,
			...tool.useCases
		]
	};
}
/**
* Centralized dynamic SEO schema registry for all 7 WebUtilo categories.
*/
export const CATEGORY_SEO_SCHEMA: Record<ToolCategoryId, CategorySeoEntry> = CATEGORIES.reduce(
	(acc, cat) => {
		acc[cat.id] = buildCategoryEntry(cat);
		return acc;
	},
	{} as Record<ToolCategoryId, CategorySeoEntry>
);
/**
* Centralized dynamic SEO schema registry for all 43 browser-native tools, keyed by slug.
*/
export const TOOL_SEO_SCHEMA: Record<string, ToolSeoEntry> = TOOLS_CATALOG.reduce(
	(acc, tool) => {
		acc[tool.slug] = buildToolEntry(tool);
		return acc;
	},
	{} as Record<string, ToolSeoEntry>
);
/**
* Centralized SEO configurations for static, commercial, and administrative routes.
*/
export const STATIC_ROUTE_SEO_SCHEMA: Record<string, StaticRouteSeoEntry> = {
	"/": {
		routeKey: "home",
		title: `WebUtilo — ${TOOLS_CATALOG.length} Free PDF, Video, Audio & Image Tools`,
		description: "Merge, compress, sign & convert PDFs, trim video, make GIFs, remove backgrounds & edit audio locally in your browser. Zero uploads, zero sign-up.",
		keywords: [
			"free online pdf tools",
			"merge pdf online free",
			"compress pdf",
			"pdf to word",
			"video trimmer online",
			"video to gif",
			"passport photo maker",
			"background remover free",
			"audio volume booster",
			"json formatter",
			"no upload online tools"
		],
		canonicalPath: "/",
		ogImagePath: SITE_SEO_CONFIG.defaultOgImage,
		ogType: "website"
	},
	"/tools": {
		routeKey: "tools",
		title: `All ${TOOLS_CATALOG.length} Free Online Tools — PDF, Image, Video, Audio & Dev | WebUtilo`,
		description: `Browse all ${TOOLS_CATALOG.length} free browser-native utilities on WebUtilo. Merge PDFs, convert Word/Excel, trim videos, boost audio, remove backgrounds, and format JSON locally.`,
		keywords: [
			"all online tools",
			"free pdf tools",
			"free video tools",
			"free image tools",
			"browser utilities"
		],
		canonicalPath: "/tools",
		ogImagePath: SITE_SEO_CONFIG.defaultOgImage,
		ogType: "website"
	},
	"/pro": {
		routeKey: "pro",
		title: "WebUtilo Pro — Accountless Sponsor-Free Plans (INR & USD)",
		description: "Upgrade to WebUtilo Pro with no account required. Separate INR & USD pricing for 7-Day Pass, Monthly, Yearly, Lifetime, and Credit Packs via Dodo Payments.",
		keywords: [
			"webutilo pro",
			"ad free pdf tools",
			"browser utility pro plan",
			"batch pdf tools",
			"dodo payments"
		],
		canonicalPath: "/pro",
		ogImagePath: SITE_SEO_CONFIG.defaultOgImage,
		ogType: "website"
	},
	"/advertise": {
		routeKey: "advertise",
		title: "Advertise on WebUtilo — 8 Dedicated Sponsor Frames ($15 First Month)",
		description: "Book one of 8 dedicated sponsor frames across the WebUtilo homepage and all 43 browser utilities at $15 USD first month (or ₹1,299 INR) via Dodo Payments.",
		keywords: [
			"advertise on webutilo",
			"sponsor frames",
			"developer tool sponsorship",
			"saas sponsorship"
		],
		canonicalPath: "/advertise",
		ogImagePath: SITE_SEO_CONFIG.defaultOgImage,
		ogType: "website"
	},
	"/faq": {
		routeKey: "faq",
		title: "Frequently Asked Questions — Privacy, PDF, Video, Audio & Image Tools | WebUtilo",
		description: "Answers about WebUtilo local browser processing, zero file uploads, PDF conversion, video/audio editing, passport photos, and compatibility.",
		keywords: [
			"webutilo faq",
			"browser pdf privacy",
			"free online tools faq",
			"no upload converter"
		],
		canonicalPath: "/faq",
		ogImagePath: SITE_SEO_CONFIG.defaultOgImage,
		ogType: "website"
	},
	"/guides": {
		routeKey: "guides",
		title: "Practical File & Media Guides | WebUtilo",
		description: "Step-by-step browser guides for compressing PDFs, converting Office documents, creating passport photos, making GIFs, and formatting JSON.",
		keywords: [
			"pdf guide",
			"image compression tutorial",
			"video to gif guide"
		],
		canonicalPath: "/guides",
		ogImagePath: SITE_SEO_CONFIG.defaultOgImage,
		ogType: "website"
	},
	"/about": {
		routeKey: "about",
		title: "About WebUtilo — Browser-Native Free Utility Platform",
		description: `Learn how WebUtilo runs ${TOOLS_CATALOG.length} PDF, image, video, audio, text, and developer tools 100% locally in your browser with zero file uploads.`,
		keywords: [
			"about webutilo",
			"privacy-first tools",
			"browser utilities"
		],
		canonicalPath: "/about",
		ogImagePath: SITE_SEO_CONFIG.defaultOgImage,
		ogType: "website"
	},
	"/privacy": {
		routeKey: "privacy",
		title: "Privacy Policy — Zero File Uploads & Zero User Data | WebUtilo",
		description: "WebUtilo never uploads your files, never requires sign-in, and stores zero personal data. Every utility executes locally in browser memory.",
		keywords: [
			"webutilo privacy",
			"zero upload tools",
			"browser local processing"
		],
		canonicalPath: "/privacy",
		ogImagePath: SITE_SEO_CONFIG.defaultOgImage,
		ogType: "website"
	},
	"/terms": {
		routeKey: "terms",
		title: "Terms of Use | WebUtilo",
		description: "Simple, transparent terms for using WebUtilo free browser-native utilities.",
		keywords: [
			"webutilo terms",
			"terms of use",
			"browser utilities"
		],
		canonicalPath: "/terms",
		ogImagePath: SITE_SEO_CONFIG.defaultOgImage,
		ogType: "website"
	},
	"/admin": {
		routeKey: "admin",
		title: "Admin — Billing, Pricing & Sponsor Approval | WebUtilo",
		description: "WebUtilo Dodo Payments pricing configuration and sponsor approval dashboard.",
		keywords: ["webutilo admin"],
		canonicalPath: "/admin",
		ogImagePath: SITE_SEO_CONFIG.defaultOgImage,
		ogType: "website",
		robots: "noindex, nofollow"
	}
};
function buildOrgAndSiteNodes(baseUrl: string): Record<string, unknown>[] {
	return [{
		"@type": "Organization",
		"@id": `${baseUrl}/#organization`,
		name: SITE_SEO_CONFIG.siteName,
		url: baseUrl,
		slogan: SITE_SEO_CONFIG.tagline,
		description: SITE_SEO_CONFIG.brandDescription
	}, {
		"@type": "WebSite",
		"@id": `${baseUrl}/#website`,
		name: SITE_SEO_CONFIG.siteName,
		url: baseUrl,
		publisher: { "@id": `${baseUrl}/#organization` },
		potentialAction: {
			"@type": "SearchAction",
			target: `${baseUrl}/tools?q={search_term_string}`,
			"query-input": "required name=search_term_string"
		}
	}];
}
function finalizeSeoMetadata(
	baseUrl: string,
	input: StaticRouteSeoEntry & { graph: Record<string, unknown>[]; noscriptHtml: string }
): ResolvedSeoMetadata {
	const origin = normalizeBaseUrl(baseUrl);
	const canonicalUrl = `${origin}${input.canonicalPath === "/" ? "" : input.canonicalPath}`;
	const ogImageUrl = `${origin}${input.ogImagePath}`;
	return {
		routeKey: input.routeKey,
		title: input.title,
		description: input.description,
		keywords: input.keywords,
		canonicalPath: input.canonicalPath,
		canonicalUrl,
		ogImagePath: input.ogImagePath,
		ogImageUrl,
		ogType: input.ogType,
		robots: input.robots || SITE_SEO_CONFIG.defaultRobots,
		graph: input.graph,
		jsonLd: {
			"@context": "https://schema.org",
			"@graph": input.graph
		},
		noscriptHtml: input.noscriptHtml
	};
}
/**
* Single isomorphic SEO metadata & Schema.org JSON-LD resolver used by both
* the Express SSR HTML renderer (`src/server/seoRenderer.ts`) and the React SPA (`src/App.tsx`).
*/
export function resolveSeoMetadata(pathname: string, baseUrl: string): ResolvedSeoMetadata {
	const origin = normalizeBaseUrl(baseUrl);
	const cleanPath = (pathname.split("?")[0] || "/").replace(/\/+$/, "") || "/";
	const orgAndSite = buildOrgAndSiteNodes(origin);
	const directSlug = cleanPath.startsWith("/tools/") ? cleanPath.slice(7) : cleanPath !== "/" && !cleanPath.slice(1).includes("/") ? cleanPath.slice(1) : "";
	const tool = directSlug ? getToolBySlug(directSlug) : void 0;
	const toolSeo = directSlug ? TOOL_SEO_SCHEMA[directSlug] : void 0;
	if (tool && toolSeo) {
		const category = getCategoryById(tool.category);
		const canonicalUrl = `${origin}/${tool.slug}`;
		const relatedTools = tool.relatedSlugs
			.map((s) => getToolBySlug(s))
			.filter((t): t is ToolMetadata => Boolean(t));
		const graph: Record<string, unknown>[] = [
			...orgAndSite,
			{
				"@type": "SoftwareApplication",
				"@id": `${canonicalUrl}#app`,
				name: `${tool.name} — ${SITE_SEO_CONFIG.siteName}`,
				url: canonicalUrl,
				image: `${origin}${toolSeo.ogImagePath}`,
				applicationCategory: toolSeo.applicationCategory,
				applicationSubCategory: toolSeo.applicationSubCategory,
				operatingSystem: "Any (Web Browser — Windows, macOS, Linux, iOS, Android)",
				browserRequirements: "Requires modern HTML5 web browser with JavaScript enabled",
				isAccessibleForFree: true,
				description: tool.longDescription,
				featureList: toolSeo.featureList,
				offers: {
					"@type": "Offer",
					price: "0",
					priceCurrency: "USD",
					availability: "https://schema.org/InStock"
				},
				publisher: { "@id": `${origin}/#organization` }
			},
			{
				"@type": "BreadcrumbList",
				itemListElement: [
					{
						"@type": "ListItem",
						position: 1,
						name: SITE_SEO_CONFIG.siteName,
						item: origin
					},
					...category ? [{
						"@type": "ListItem",
						position: 2,
						name: category.name,
						item: `${origin}/category/${category.slug}`
					}] : [],
					{
						"@type": "ListItem",
						position: category ? 3 : 2,
						name: tool.name,
						item: canonicalUrl
					}
				]
			}
		];
		if (tool.howToSteps.length > 0) graph.push({
			"@type": "HowTo",
			name: `How to use ${tool.name} online for free`,
			description: tool.shortDescription,
			totalTime: "PT30S",
			tool: [{
				"@type": "HowToTool",
				name: "Modern Web Browser"
			}],
			step: tool.howToSteps.map((step, idx) => ({
				"@type": "HowToStep",
				position: idx + 1,
				name: `Step ${idx + 1}`,
				text: step
			}))
		});
		if (tool.faqs.length > 0) graph.push({
			"@type": "FAQPage",
			mainEntity: tool.faqs.map((faq) => ({
				"@type": "Question",
				name: faq.question,
				acceptedAnswer: {
					"@type": "Answer",
					text: faq.answer
				}
			}))
		});
		const noscriptHtml = `
      <main>
        <h1>${escapeSeoHtml(tool.name)}</h1>
        <p>${escapeSeoHtml(tool.longDescription)}</p>
        <p>Supported formats: ${escapeSeoHtml(tool.supportedFormats.join(", "))}. Runs 100% locally in your browser with zero file uploads and no account required.</p>
        <h2>How to use ${escapeSeoHtml(tool.name)}</h2>
        <ol>${tool.howToSteps.map((s) => `<li>${escapeSeoHtml(s)}</li>`).join("")}</ol>
        ${tool.faqs.length > 0 ? `<h2>Frequently Asked Questions</h2>${tool.faqs.map((f) => `<h3>${escapeSeoHtml(f.question)}</h3><p>${escapeSeoHtml(f.answer)}</p>`).join("")}` : ""}
        ${relatedTools.length > 0 ? `<h2>Related Free Tools</h2><ul>${relatedTools.map((r) => `<li><a href="/${escapeSeoHtml(r.slug)}">${escapeSeoHtml(r.name)}</a> — ${escapeSeoHtml(r.shortDescription)}</li>`).join("")}</ul>` : ""}
      </main>`;
		return finalizeSeoMetadata(origin, {
			routeKey: `tool:${tool.slug}`,
			title: toolSeo.title,
			description: toolSeo.description,
			keywords: toolSeo.keywords,
			canonicalPath: toolSeo.canonicalPath,
			ogImagePath: toolSeo.ogImagePath,
			ogType: toolSeo.ogType,
			graph,
			noscriptHtml
		});
	}
	if (cleanPath.startsWith("/category/")) {
		const catSlug = cleanPath.slice(10);
		const cat = CATEGORIES.find((c) => c.slug === catSlug || c.id === catSlug);
		if (cat) {
			const catSeo = CATEGORY_SEO_SCHEMA[cat.id];
			const catTools = TOOLS_CATALOG.filter((t) => t.category === cat.id);
			const canonicalUrl = `${origin}${catSeo.canonicalPath}`;
			const graph: Record<string, unknown>[] = [
				...orgAndSite,
				{
					"@type": "CollectionPage",
					name: cat.name,
					url: canonicalUrl,
					description: catSeo.description,
					mainEntity: {
						"@type": "ItemList",
						numberOfItems: catTools.length,
						itemListElement: catTools.map((t, i) => ({
							"@type": "ListItem",
							position: i + 1,
							name: t.name,
							url: `${origin}/${t.slug}`,
							description: t.shortDescription
						}))
					}
				},
				{
					"@type": "BreadcrumbList",
					itemListElement: [{
						"@type": "ListItem",
						position: 1,
						name: SITE_SEO_CONFIG.siteName,
						item: origin
					}, {
						"@type": "ListItem",
						position: 2,
						name: cat.name,
						item: canonicalUrl
					}]
				}
			];
			if (cat.faqs.length > 0) graph.push({
				"@type": "FAQPage",
				mainEntity: cat.faqs.map((f) => ({
					"@type": "Question",
					name: f.question,
					acceptedAnswer: {
						"@type": "Answer",
						text: f.answer
					}
				}))
			});
			return finalizeSeoMetadata(origin, {
				routeKey: `category:${cat.id}`,
				title: catSeo.title,
				description: catSeo.description,
				keywords: catSeo.keywords,
				canonicalPath: catSeo.canonicalPath,
				ogImagePath: catSeo.ogImagePath,
				ogType: catSeo.ogType,
				graph,
				noscriptHtml: `<main><h1>${escapeSeoHtml(cat.name)}</h1><p>${escapeSeoHtml(cat.description)}</p><ul>${catTools.map((t) => `<li><a href="/${escapeSeoHtml(t.slug)}">${escapeSeoHtml(t.name)}</a> — ${escapeSeoHtml(t.shortDescription)}</li>`).join("")}</ul></main>`
			});
		}
	}
	if (cleanPath.startsWith("/guides/")) {
		const articleSlug = cleanPath.slice(8);
		const article = SEO_ARTICLES.find((a) => a.slug === articleSlug);
		if (article) {
			const canonicalPath = `/guides/${article.slug}`;
			const canonicalUrl = `${origin}${canonicalPath}`;
			return finalizeSeoMetadata(origin, {
				routeKey: `guide:${article.slug}`,
				title: `${article.title} | WebUtilo Guides`,
				description: article.excerpt,
				keywords: [
					article.category,
					"online utility guide",
					"webutilo tutorial"
				],
				canonicalPath,
				ogImagePath: SITE_SEO_CONFIG.defaultOgImage,
				ogType: "article",
				graph: [
					...orgAndSite,
					{
						"@type": "Article",
						headline: article.title,
						description: article.excerpt,
						datePublished: article.publishedDate,
						dateModified: article.publishedDate,
						author: { "@id": `${origin}/#organization` },
						publisher: { "@id": `${origin}/#organization` },
						mainEntityOfPage: canonicalUrl
					},
					{
						"@type": "BreadcrumbList",
						itemListElement: [
							{
								"@type": "ListItem",
								position: 1,
								name: SITE_SEO_CONFIG.siteName,
								item: origin
							},
							{
								"@type": "ListItem",
								position: 2,
								name: "Guides",
								item: `${origin}/guides`
							},
							{
								"@type": "ListItem",
								position: 3,
								name: article.title,
								item: canonicalUrl
							}
						]
					}
				],
				noscriptHtml: `<main><article><h1>${escapeSeoHtml(article.title)}</h1><p>${escapeSeoHtml(article.excerpt)}</p>${article.sections.map((s) => `<h2>${escapeSeoHtml(s.heading)}</h2><p>${escapeSeoHtml(s.body)}</p>`).join("")}</article></main>`
			});
		}
	}
	if (cleanPath === "/faq") {
		const cfg = STATIC_ROUTE_SEO_SCHEMA["/faq"];
		const allFaqs = [...PLATFORM_FAQ_GROUPS.flatMap((g) => g.items), ...TOOLS_CATALOG.filter((t) => t.popular).flatMap((t) => t.faqs.slice(0, 1))];
		return finalizeSeoMetadata(origin, {
			...cfg,
			graph: [
				...orgAndSite,
				{
					"@type": "FAQPage",
					mainEntity: allFaqs.map((f) => ({
						"@type": "Question",
						name: f.question,
						acceptedAnswer: {
							"@type": "Answer",
							text: f.answer
						}
					}))
				},
				{
					"@type": "BreadcrumbList",
					itemListElement: [{
						"@type": "ListItem",
						position: 1,
						name: SITE_SEO_CONFIG.siteName,
						item: origin
					}, {
						"@type": "ListItem",
						position: 2,
						name: "FAQ",
						item: `${origin}/faq`
					}]
				}
			],
			noscriptHtml: `<main><h1>WebUtilo Frequently Asked Questions</h1>${allFaqs.map((f) => `<h2>${escapeSeoHtml(f.question)}</h2><p>${escapeSeoHtml(f.answer)}</p>`).join("")}</main>`
		});
	}
	if (cleanPath === "/guides") {
		const cfg = STATIC_ROUTE_SEO_SCHEMA["/guides"];
		return finalizeSeoMetadata(origin, {
			...cfg,
			graph: [...orgAndSite, {
				"@type": "CollectionPage",
				name: "WebUtilo Guides",
				url: `${origin}/guides`,
				description: cfg.description
			}],
			noscriptHtml: `<main><h1>WebUtilo Guides</h1><ul>${SEO_ARTICLES.map((a) => `<li><a href="/guides/${escapeSeoHtml(a.slug)}">${escapeSeoHtml(a.title)}</a> — ${escapeSeoHtml(a.excerpt)}</li>`).join("")}</ul></main>`
		});
	}
	if (cleanPath === "/tools") return finalizeSeoMetadata(origin, {
		...STATIC_ROUTE_SEO_SCHEMA["/tools"],
		graph: [...orgAndSite, {
			"@type": "CollectionPage",
			name: "All WebUtilo Utilities",
			url: `${origin}/tools`,
			mainEntity: {
				"@type": "ItemList",
				numberOfItems: TOOLS_CATALOG.length,
				itemListElement: TOOLS_CATALOG.map((t, i) => ({
					"@type": "ListItem",
					position: i + 1,
					name: t.name,
					url: `${origin}/${t.slug}`,
					description: t.shortDescription
				}))
			}
		}],
		noscriptHtml: `<main><h1>All ${TOOLS_CATALOG.length} Free Browser Tools</h1><ul>${TOOLS_CATALOG.map((t) => `<li><a href="/${escapeSeoHtml(t.slug)}">${escapeSeoHtml(t.name)}</a> — ${escapeSeoHtml(t.shortDescription)}</li>`).join("")}</ul></main>`
	});
	if (cleanPath === "/pro") {
		const cfg = STATIC_ROUTE_SEO_SCHEMA["/pro"];
		const canonicalUrl = `${origin}/pro`;
		return finalizeSeoMetadata(origin, {
			...cfg,
			graph: [
				...orgAndSite,
				{
					"@type": "SoftwareApplication",
					name: "WebUtilo Pro",
					url: canonicalUrl,
					image: `${origin}${cfg.ogImagePath}`,
					applicationCategory: "UtilitiesApplication",
					operatingSystem: "All",
					offers: PRO_PLANS.map((p) => ({
						"@type": "Offer",
						name: p.name,
						price: p.priceUsd.toFixed(2),
						priceCurrency: "USD",
						availability: "https://schema.org/InStock"
					}))
				},
				{
					"@type": "FAQPage",
					mainEntity: PRO_FAQS.map((f) => ({
						"@type": "Question",
						name: f.question,
						acceptedAnswer: {
							"@type": "Answer",
							text: f.answer
						}
					}))
				},
				{
					"@type": "BreadcrumbList",
					itemListElement: [{
						"@type": "ListItem",
						position: 1,
						name: SITE_SEO_CONFIG.siteName,
						item: origin
					}, {
						"@type": "ListItem",
						position: 2,
						name: "WebUtilo Pro",
						item: canonicalUrl
					}]
				}
			],
			noscriptHtml: `<main><h1>WebUtilo Pro</h1><p>Accountless sponsor-free workspace and power presets with separate INR and USD pricing via Dodo Payments.</p><ul>${PRO_PLANS.map((p) => `<li>${escapeSeoHtml(p.name)} — $${p.priceUsd.toFixed(2)} USD / ₹${p.priceInr} INR (${escapeSeoHtml(p.subLabel)})</li>`).join("")}</ul></main>`
		});
	}
	if (cleanPath === "/advertise") {
		const cfg = STATIC_ROUTE_SEO_SCHEMA["/advertise"];
		const canonicalUrl = `${origin}/advertise`;
		return finalizeSeoMetadata(origin, {
			...cfg,
			graph: [...orgAndSite, {
				"@type": "BreadcrumbList",
				itemListElement: [{
					"@type": "ListItem",
					position: 1,
					name: SITE_SEO_CONFIG.siteName,
					item: origin
				}, {
					"@type": "ListItem",
					position: 2,
					name: "Advertise",
					item: canonicalUrl
				}]
			}],
			noscriptHtml: "<main><h1>Advertise on WebUtilo</h1><p>8 dedicated sponsor frames across the homepage and all 43 tools at $15 USD first month (₹1,299 INR), verified via Dodo Payments and published after admin review.</p></main>"
		});
	}
	if (cleanPath === "/about" || cleanPath === "/privacy" || cleanPath === "/terms" || cleanPath === "/admin") {
		const cfg = STATIC_ROUTE_SEO_SCHEMA[cleanPath];
		return finalizeSeoMetadata(origin, {
			...cfg,
			graph: [...orgAndSite, {
				"@type": "WebPage",
				name: cfg.title,
				url: `${origin}${cleanPath}`,
				description: cfg.description
			}],
			noscriptHtml: `<main><h1>${escapeSeoHtml(cfg.title)}</h1><p>${escapeSeoHtml(cfg.description)}</p></main>`
		});
	}
	const homeCfg = STATIC_ROUTE_SEO_SCHEMA["/"];
	const homeFaqs = PLATFORM_FAQ_GROUPS.flatMap((g) => g.items);
	return finalizeSeoMetadata(origin, {
		...homeCfg,
		graph: [
			...orgAndSite,
			{
				"@type": "WebApplication",
				"@id": `${origin}/#webapp`,
				name: SITE_SEO_CONFIG.siteName,
				url: origin,
				image: `${origin}${homeCfg.ogImagePath}`,
				applicationCategory: "UtilitiesApplication",
				operatingSystem: "All",
				isAccessibleForFree: true,
				description: `All-in-one browser-native utility platform with ${TOOLS_CATALOG.length} free PDF, image, video, audio, text, developer, and productivity tools running 100% locally with zero uploads.`,
				offers: {
					"@type": "Offer",
					price: "0",
					priceCurrency: "USD"
				}
			},
			{
				"@type": "ItemList",
				name: "WebUtilo Free Online Utilities",
				numberOfItems: TOOLS_CATALOG.length,
				itemListElement: TOOLS_CATALOG.map((t, i) => ({
					"@type": "ListItem",
					position: i + 1,
					name: t.name,
					url: `${origin}/${t.slug}`,
					description: t.shortDescription
				}))
			},
			{
				"@type": "FAQPage",
				mainEntity: homeFaqs.map((f) => ({
					"@type": "Question",
					name: f.question,
					acceptedAnswer: {
						"@type": "Answer",
						text: f.answer
					}
				}))
			}
		],
		noscriptHtml: `<main><h1>WebUtilo — Every Tool You Need. One Click Away.</h1><p>${TOOLS_CATALOG.length} free online PDF, image, video, audio, text, and developer tools running 100% in your browser with zero uploads and no sign-up.</p><ul>${TOOLS_CATALOG.map((t) => `<li><a href="/${escapeSeoHtml(t.slug)}">${escapeSeoHtml(t.name)}</a> — ${escapeSeoHtml(t.shortDescription)}</li>`).join("")}</ul></main>`
	});
}
/**
* Synchronizes document <head> metadata, OpenGraph/Twitter tags, canonical link,
* and Schema.org JSON-LD structured data during client-side SPA navigation.
*/
export function applyClientSeoMetadata(pathname: string, baseUrl: string): ResolvedSeoMetadata {
	const seo = resolveSeoMetadata(pathname, baseUrl);
	if (typeof document === "undefined") return seo;
	document.title = seo.title;
	const upsertMeta = (attr: string, key: string, content: string) => {
		let el = document.querySelector(`meta[${attr}="${key}"]`);
		if (!el) {
			el = document.createElement("meta");
			el.setAttribute(attr, key);
			document.head.appendChild(el);
		}
		el.setAttribute("content", content);
	};
	upsertMeta("name", "description", seo.description);
	upsertMeta("name", "keywords", seo.keywords.join(", "));
	upsertMeta("name", "robots", seo.robots);
	upsertMeta("property", "og:type", seo.ogType);
	upsertMeta("property", "og:site_name", SITE_SEO_CONFIG.siteName);
	upsertMeta("property", "og:url", seo.canonicalUrl);
	upsertMeta("property", "og:title", seo.title);
	upsertMeta("property", "og:description", seo.description);
	upsertMeta("property", "og:image", seo.ogImageUrl);
	upsertMeta("property", "og:image:alt", seo.title);
	upsertMeta("name", "twitter:card", SITE_SEO_CONFIG.twitterCard);
	upsertMeta("name", "twitter:title", seo.title);
	upsertMeta("name", "twitter:description", seo.description);
	upsertMeta("name", "twitter:image", seo.ogImageUrl);
	upsertMeta("name", "twitter:image:alt", seo.title);
	let canonical = document.querySelector("link[rel=\"canonical\"]");
	if (!canonical) {
		canonical = document.createElement("link");
		canonical.setAttribute("rel", "canonical");
		document.head.appendChild(canonical);
	}
	canonical.setAttribute("href", seo.canonicalUrl);
	let jsonLdScript = document.getElementById("webutilo-route-jsonld") as HTMLScriptElement | null;
	if (!jsonLdScript) {
		jsonLdScript = document.createElement("script");
		jsonLdScript.id = "webutilo-route-jsonld";
		jsonLdScript.type = "application/ld+json";
		document.head.appendChild(jsonLdScript);
	}
	jsonLdScript.textContent = JSON.stringify(seo.jsonLd);
	return seo;
}
