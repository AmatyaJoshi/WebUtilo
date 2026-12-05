import {
  SITE_SEO_CONFIG,
  escapeSeoHtml,
  resolveSeoMetadata,
  serializeJsonLd,
} from '../data/seo-schema.ts';

export function injectRouteSeo(htmlTemplate: string, pathname: string, baseUrl: string): string {
  const seo = resolveSeoMetadata(pathname, baseUrl);

  const headInjection = [
    `<meta name="description" content="${escapeSeoHtml(seo.description)}" />`,
    `<meta name="keywords" content="${escapeSeoHtml(seo.keywords.join(', '))}" />`,
    `<meta name="robots" content="${escapeSeoHtml(seo.robots)}" />`,
    `<meta name="googlebot" content="${escapeSeoHtml(seo.robots)}" />`,
    `<meta name="bingbot" content="${escapeSeoHtml(seo.robots)}" />`,
    `<meta name="author" content="${escapeSeoHtml(SITE_SEO_CONFIG.siteName)}" />`,
    `<meta name="application-name" content="${escapeSeoHtml(SITE_SEO_CONFIG.siteName)}" />`,
    `<link rel="canonical" href="${escapeSeoHtml(seo.canonicalUrl)}" />`,
    `<meta property="og:type" content="${seo.ogType}" />`,
    `<meta property="og:locale" content="${escapeSeoHtml(SITE_SEO_CONFIG.locale)}" />`,
    `<meta property="og:site_name" content="${escapeSeoHtml(SITE_SEO_CONFIG.siteName)}" />`,
    `<meta property="og:url" content="${escapeSeoHtml(seo.canonicalUrl)}" />`,
    `<meta property="og:title" content="${escapeSeoHtml(seo.title)}" />`,
    `<meta property="og:description" content="${escapeSeoHtml(seo.description)}" />`,
    `<meta property="og:image" content="${escapeSeoHtml(seo.ogImageUrl)}" />`,
    `<meta property="og:image:type" content="image/svg+xml" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${escapeSeoHtml(seo.title)}" />`,
    `<meta name="twitter:card" content="${SITE_SEO_CONFIG.twitterCard}" />`,
    `<meta name="twitter:title" content="${escapeSeoHtml(seo.title)}" />`,
    `<meta name="twitter:description" content="${escapeSeoHtml(seo.description)}" />`,
    `<meta name="twitter:image" content="${escapeSeoHtml(seo.ogImageUrl)}" />`,
    `<meta name="twitter:image:alt" content="${escapeSeoHtml(seo.title)}" />`,
    `<script id="webutilo-route-jsonld" type="application/ld+json">${serializeJsonLd(seo.jsonLd)}</script>`,
  ].join('\n    ');

  const noscriptBlock = `<noscript>${seo.noscriptHtml}</noscript>`;

  let output = htmlTemplate.replace(
    /<title>[\s\S]*?<\/title>/i,
    `<title>${escapeSeoHtml(seo.title)}</title>`
  );

  if (output.includes('<!--SEO_HEAD_START-->') && output.includes('<!--SEO_HEAD_END-->')) {
    output = output.replace(
      /<!--SEO_HEAD_START-->[\s\S]*?<!--SEO_HEAD_END-->/,
      headInjection
    );
  } else if (output.includes('<!--SEO_HEAD-->')) {
    output = output.replace('<!--SEO_HEAD-->', headInjection);
  } else {
    output = output.replace('</head>', `    ${headInjection}\n  </head>`);
  }

  if (output.includes('<!--SEO_NOSCRIPT_START-->') && output.includes('<!--SEO_NOSCRIPT_END-->')) {
    output = output.replace(
      /<!--SEO_NOSCRIPT_START-->[\s\S]*?<!--SEO_NOSCRIPT_END-->/,
      noscriptBlock
    );
  } else if (output.includes('<!--SEO_NOSCRIPT-->')) {
    output = output.replace('<!--SEO_NOSCRIPT-->', noscriptBlock);
  }

  return output;
}
