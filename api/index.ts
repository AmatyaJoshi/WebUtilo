import 'dotenv/config';
import { createApiApp } from '../src/server/createApp.ts';

/**
 * Vercel Serverless Function entry point.
 * Handles all /api/* endpoints (including Dodo Payments checkout & webhooks)
 * plus dynamic SEO discovery routes (/sitemap.xml, /robots.txt, /llms.txt, /og/*).
 */
const app = createApiApp();

export default app;
