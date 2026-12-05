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
	tagline: "Every AI, PDF & Media Tool You Need. One Click Away.",
	locale: "en_US",
	defaultOgImage: "/og.svg",
	twitterCard: "summary_large_image",
	defaultRobots: "index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1",
	brandDescription: "Private local browser AI, PDF, image, video, audio, text, developer, and productivity utility suite running 100% on device via WebGPU and WebAssembly with zero uploads, zero API keys, and zero sign up."
};
export const CATEGORY_APP_SCHEMA_TYPE: Record<ToolCategoryId, string> = {
	ai: "UtilitiesApplication",
	pdf: "UtilitiesApplication",
	image: "DesignApplication",
	video: "MultimediaApplication",
	audio: "MultimediaApplication",
	text: "UtilitiesApplication",
	developer: "DeveloperApplication",
	productivity: "BusinessApplication"
};
export const CATEGORY_SEO_KEYWORDS: Record<ToolCategoryId, string[]> = {
	ai: [
		"free local ai tools",
		"browser ai pdf summarizer",
		"ai neural background remover",
		"free online image ocr",
		"whisper audio transcriber browser",
		"private ai text rewriter",
		"local ai code explainer",
		"ai image caption alt text generator",
		"local ai sentiment and entity analyzer",
		"browser semantic document search",
		"ai meeting notes action item extractor",
		"webgpu ai utilities no api key"
	],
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
			"100% local browser processing (zero server uploads)",
			"No sign up, account, or watermark required",
			`Engine: ${tool.engineLabel}`,
			`Supported formats: ${tool.supportedFormats.join(", ")}`,
			...tool.useCases
		]
	};
}
/**
* Centralized dynamic SEO schema registry for all 8 WebUtilo categories (including Local AI).
*/
export const CATEGORY_SEO_SCHEMA: Record<ToolCategoryId, CategorySeoEntry> = CATEGORIES.reduce(
	(acc, cat) => {
		acc[cat.id] = buildCategoryEntry(cat);
		return acc;
	},
	{} as Record<ToolCategoryId, CategorySeoEntry>
);
/**
* Centralized dynamic SEO schema registry for all browser-native & local AI tools, keyed by slug.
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
		title: "WebUtilo | Free AI PDF, Video, Audio & Photo Tools",
		description: `Run ${TOOLS_CATALOG.length} local browser AI, PDF, video, audio, image, text, and developer tools with WebGPU and WebAssembly. Zero uploads, zero API keys, zero sign up.`,
		keywords: [
			"free local ai tools",
			"ai pdf summarizer",
			"ai background remover free",
			"free online ocr",
			"whisper audio transcriber browser",
			"ai text rewriter free",
			"ai code explainer",
			"ai image caption generator",
			"ai sentiment and entity analyzer",
			"ai semantic document search",
			"ai meeting notes extractor",
			"free online pdf tools",
			"merge pdf online free",
			"compress pdf",
			"video trimmer online",
			"passport photo maker",
			"no upload online tools"
		],
		canonicalPath: "/",
		ogImagePath: SITE_SEO_CONFIG.defaultOgImage,
		ogType: "website"
	},
	"/tools": {
		routeKey: "tools",
		title: `All ${TOOLS_CATALOG.length} Free AI, PDF, Image, Video & Dev Tools | WebUtilo`,
		description: `Browse all ${TOOLS_CATALOG.length} free local browser AI, PDF, image, video, audio, text, and developer utilities on WebUtilo. Zero uploads, zero API keys, and zero sign up.`,
		keywords: [
			"all online tools",
			"free local ai tools",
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
		title: "WebUtilo Pro | Accountless Ad Free Plans (INR & USD)",
		description: "Upgrade to WebUtilo Pro with no account required. Separate INR and USD pricing for 7 Day Pass, Monthly, Yearly, Lifetime, and Credit Packs via Dodo Payments.",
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
		title: "Advertise on WebUtilo | 8 Dedicated Sponsor Frames ($15 First Month)",
		description: `Book one of 8 dedicated sponsor frames across the WebUtilo homepage and all ${TOOLS_CATALOG.length} local browser AI and file utilities at $15 USD first month (or ₹1,299 INR) via Dodo Payments.`,
		keywords: [
			"advertise on webutilo",
			"sponsor frames",
			"developer tool sponsorship",
			"ai tool sponsorship",
			"saas sponsorship"
		],
		canonicalPath: "/advertise",
		ogImagePath: SITE_SEO_CONFIG.defaultOgImage,
		ogType: "website"
	},
	"/faq": {
		routeKey: "faq",
		title: "Frequently Asked Questions | Privacy, AI, PDF, Video, Audio & Image Tools | WebUtilo",
		description: "Answers about WebUtilo local browser processing, zero file uploads, on device AI models, PDF conversion, video/audio editing, passport photos, and compatibility.",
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
		description: "Clear browser guides for compressing PDFs, converting Office documents, creating passport photos, making GIFs, and formatting JSON.",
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
		title: "About WebUtilo | Local Browser Free Utility Platform",
		description: `Learn how WebUtilo runs ${TOOLS_CATALOG.length} local AI, PDF, image, video, audio, text, and developer tools 100% inside your browser with zero file uploads.`,
		keywords: [
			"about webutilo",
			"private local tools",
			"browser utilities"
		],
		canonicalPath: "/about",
		ogImagePath: SITE_SEO_CONFIG.defaultOgImage,
		ogType: "website"
	},
	"/privacy": {
		routeKey: "privacy",
		title: "Privacy Policy | Zero File Uploads & Zero User Data | WebUtilo",
		description: "WebUtilo never uploads your files, never requires sign in, and stores zero personal data. Every utility executes locally in browser memory.",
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
		description: "Simple, transparent terms for using WebUtilo free local browser utilities.",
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
		title: "Admin | Billing, Pricing & Sponsor Approval | WebUtilo",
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
		logo: `${baseUrl}/pwa-512x512.png`,
		slogan: SITE_SEO_CONFIG.tagline,
		description: SITE_SEO_CONFIG.brandDescription,
		knowsAbout: [
			"Local Browser Artificial Intelligence",
			"WebGPU Neural Inference",
			"AI PDF and Document Summarization",
			"Neural Image Background Removal (BRIA RMBG 1.4)",
			"Optical Character Recognition (Tesseract LSTM OCR)",
			"Whisper Speech to Text Audio Transcription",
			"AI Image Captioning and Alt Text Generation",
			"AI Sentiment Analysis and Named Entity Recognition",
			"AI Semantic Document Search and Vector Embeddings",
			"AI Meeting Notes and Action Item Extraction",
			"Local PDF Editing and Conversion",
			"Private Media & Developer Utilities"
		]
	}, {
		"@type": "WebSite",
		"@id": `${baseUrl}/#website`,
		name: SITE_SEO_CONFIG.siteName,
		url: baseUrl,
		inLanguage: "en-US",
		description: SITE_SEO_CONFIG.brandDescription,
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
				name: `${tool.name} | ${SITE_SEO_CONFIG.siteName}`,
				url: canonicalUrl,
				image: `${origin}${toolSeo.ogImagePath}`,
				applicationCategory: toolSeo.applicationCategory,
				applicationSubCategory: toolSeo.applicationSubCategory,
				operatingSystem: "Any (Web Browser: Windows, macOS, Linux, iOS, Android)",
				browserRequirements: tool.category === "ai"
					? "Requires modern HTML5 browser with WebAssembly and optional WebGPU acceleration"
					: "Requires modern HTML5 web browser with JavaScript enabled",
				inLanguage: "en-US",
				softwareVersion: "2.1",
				permissions: "Zero server file uploads; 100% local browser execution",
				isAccessibleForFree: true,
				description: tool.longDescription,
				featureList: toolSeo.featureList,
				speakable: {
					"@type": "SpeakableSpecification",
					cssSelector: ["h1", "[data-seo-summary='true']"]
				},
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
        ${relatedTools.length > 0 ? `<h2>Related Free Tools</h2><ul>${relatedTools.map((r) => `<li><a href="/${escapeSeoHtml(r.slug)}">${escapeSeoHtml(r.name)}</a>: ${escapeSeoHtml(r.shortDescription)}</li>`).join("")}</ul>` : ""}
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
				noscriptHtml: `<main><h1>${escapeSeoHtml(cat.name)}</h1><p>${escapeSeoHtml(cat.description)}</p><ul>${catTools.map((t) => `<li><a href="/${escapeSeoHtml(t.slug)}">${escapeSeoHtml(t.name)}</a>: ${escapeSeoHtml(t.shortDescription)}</li>`).join("")}</ul></main>`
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
						"@type": "TechArticle",
						headline: article.title,
						description: article.excerpt,
						inLanguage: "en-US",
						datePublished: article.publishedDate,
						dateModified: article.publishedDate,
						author: { "@id": `${origin}/#organization` },
						publisher: { "@id": `${origin}/#organization` },
						mainEntityOfPage: canonicalUrl,
						speakable: {
							"@type": "SpeakableSpecification",
							cssSelector: ["h1", "article p"]
						}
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
			noscriptHtml: `<main><h1>WebUtilo Guides</h1><ul>${SEO_ARTICLES.map((a) => `<li><a href="/guides/${escapeSeoHtml(a.slug)}">${escapeSeoHtml(a.title)}</a>: ${escapeSeoHtml(a.excerpt)}</li>`).join("")}</ul></main>`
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
		noscriptHtml: `<main><h1>All ${TOOLS_CATALOG.length} Free Browser Tools</h1><ul>${TOOLS_CATALOG.map((t) => `<li><a href="/${escapeSeoHtml(t.slug)}">${escapeSeoHtml(t.name)}</a>: ${escapeSeoHtml(t.shortDescription)}</li>`).join("")}</ul></main>`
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
			noscriptHtml: `<main><h1>WebUtilo Pro</h1><p>Accountless ad free workspace and power presets with separate INR and USD pricing via Dodo Payments.</p><ul>${PRO_PLANS.map((p) => `<li>${escapeSeoHtml(p.name)}: $${p.priceUsd.toFixed(2)} USD / ₹${p.priceInr} INR (${escapeSeoHtml(p.subLabel)})</li>`).join("")}</ul></main>`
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
			noscriptHtml: `<main><h1>Advertise on WebUtilo</h1><p>8 dedicated sponsor frames across the homepage and all ${TOOLS_CATALOG.length} tools at $15 USD first month (₹1,299 INR), verified via Dodo Payments and published after admin review.</p></main>`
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
				inLanguage: "en-US",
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
				operatingSystem: "Any (Web Browser: Windows, macOS, Linux, iOS, Android)",
				browserRequirements: "Modern HTML5 browser with WebAssembly and optional WebGPU acceleration",
				inLanguage: "en-US",
				softwareVersion: "2.1",
				isAccessibleForFree: true,
				description: `Unified local browser AI and utility platform with ${TOOLS_CATALOG.length} free AI, PDF, image, video, audio, text, developer, and productivity tools running 100% locally with zero uploads and $0 cost.`,
				featureList: [
					"AI PDF & Document Summarizer with grounded Q&A (Qwen2.5 0.5B WebGPU/WASM)",
					"AI Neural Background Remover (BRIA RMBG 1.4)",
					"AI Image & Scanned PDF OCR across 12 languages (Tesseract LSTM)",
					"AI Audio & Speech Transcriber with SRT/VTT export (Whisper Tiny)",
					"AI Text Rewriter, Proofreader & 12 Language Translator",
					"AI Code & JSON Explainer with TypeScript type generation",
					"AI Image Caption & Alt Text Generator (ViT GPT2)",
					"AI Sentiment & Entity Analyzer (DistilBERT + BERT NER)",
					"AI Semantic Document Search (MiniLM 384D vector embeddings)",
					"AI Meeting Notes & Action Item Extractor",
					"43 classic local PDF, image, video, audio, text & developer utilities"
				],
				speakable: {
					"@type": "SpeakableSpecification",
					cssSelector: ["h1", "[data-seo-summary='true']"]
				},
				offers: {
					"@type": "Offer",
					price: "0",
					priceCurrency: "USD"
				}
			},
			{
				"@type": "ItemList",
				name: "WebUtilo Free Local AI & Browser Utilities",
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
		noscriptHtml: `<main><h1>WebUtilo | Free AI PDF, Video, Audio &amp; Photo Tools</h1><p>${TOOLS_CATALOG.length} free local browser AI, PDF, image, video, audio, text, and developer tools running 100% in your browser with zero uploads, zero API keys, and no sign up.</p><ul>${TOOLS_CATALOG.map((t) => `<li><a href="/${escapeSeoHtml(t.slug)}">${escapeSeoHtml(t.name)}</a>: ${escapeSeoHtml(t.shortDescription)}</li>`).join("")}</ul></main>`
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
	upsertMeta("name", "googlebot", seo.robots);
	upsertMeta("name", "bingbot", seo.robots);
	upsertMeta("name", "author", SITE_SEO_CONFIG.siteName);
	upsertMeta("name", "application-name", SITE_SEO_CONFIG.siteName);
	upsertMeta("property", "og:type", seo.ogType);
	upsertMeta("property", "og:locale", SITE_SEO_CONFIG.locale);
	upsertMeta("property", "og:site_name", SITE_SEO_CONFIG.siteName);
	upsertMeta("property", "og:url", seo.canonicalUrl);
	upsertMeta("property", "og:title", seo.title);
	upsertMeta("property", "og:description", seo.description);
	upsertMeta("property", "og:image", seo.ogImageUrl);
	upsertMeta("property", "og:image:width", "1200");
	upsertMeta("property", "og:image:height", "630");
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
