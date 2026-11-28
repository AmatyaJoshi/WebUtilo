import express from 'express';
import { ApiController, apiRateLimiter } from './controllers/apiController.ts';
import { BillingController } from './controllers/billingController.ts';
import { requireAdminAuth } from './services/adminAuth.ts';

/**
 * Shared Express API & SEO application used by both standalone Node (`server.ts`)
 * and Vercel Serverless Functions (`api/index.ts`).
 */
export function createApiApp(): express.Express {
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // Baseline security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // CRITICAL: Dodo Payments Standard Webhooks endpoint MUST receive raw unparsed bytes BEFORE express.json()
  app.post(
    '/api/payments/dodo/webhook',
    express.raw({ type: 'application/json', limit: '2mb' }),
    BillingController.handleDodoWebhook
  );

  // JSON parsing & rate limiting for API routes
  app.use('/api', express.json({ limit: '1mb' }));
  app.use('/api', apiRateLimiter);

  // Core catalog & health routes
  app.get('/api/health', ApiController.health);
  app.get('/api/tools', ApiController.listTools);
  app.get('/api/tools/:slug', ApiController.getTool);
  app.get('/api/catalog.json', ApiController.catalogJson);

  // Dodo Payments: Pro Plans, Multi-Currency Checkout, Customer Portal & Accountless Entitlements
  app.get('/api/pro/plans', BillingController.getProPlans);
  app.post('/api/pro/checkout', BillingController.createProCheckout);
  app.get('/api/checkout/status/:sessionId', BillingController.getCheckoutStatus);
  app.post('/api/pro/portal', BillingController.createCustomerPortal);
  app.post('/api/pro/entitlement/validate', BillingController.validateEntitlement);
  app.post('/api/pro/entitlement/recover', BillingController.recoverByEmail);
  app.post('/api/pro/entitlement/sync', BillingController.syncAccountEntitlement);
  app.post('/api/pro/credits/consume', BillingController.consumeCredits);

  // Dodo Payments: Advertising / Sponsor Slots, Checkout & Tracking
  app.get('/api/sponsors', BillingController.getSponsors);
  app.post('/api/sponsors/checkout', BillingController.createSponsorCheckout);
  app.post('/api/sponsors/:campaignId/impression', BillingController.trackSponsorImpression);
  app.get('/api/sponsors/:campaignId/click', BillingController.trackSponsorClick);

  // Admin Authentication & Protected Dodo Pricing / Product Sync / Sponsor Approval Dashboard
  app.get('/api/admin/auth/status', BillingController.getAdminAuthStatus);
  app.post('/api/admin/auth/claim', BillingController.claimAdminPassword);
  app.post('/api/admin/auth/login', BillingController.loginAdmin);
  app.get('/api/admin/overview', requireAdminAuth, BillingController.getAdminOverview);
  app.get('/api/admin/dodo/products', requireAdminAuth, BillingController.listAdminDodoProducts);
  app.post('/api/admin/dodo/sync-products', requireAdminAuth, BillingController.syncAdminDodoProducts);
  app.patch('/api/admin/pricing/:itemId', requireAdminAuth, BillingController.updateAdminPricingItem);
  app.patch('/api/admin/sponsors/slots/:slotId', requireAdminAuth, BillingController.updateAdminSponsorSlot);
  app.post('/api/admin/sponsors/campaigns/:campaignId', requireAdminAuth, BillingController.manageAdminCampaign);
  app.post('/api/admin/payments/:paymentId/refund', requireAdminAuth, BillingController.adminRefundPayment);
  app.post('/api/admin/subscriptions/:subscriptionId/cancel', requireAdminAuth, BillingController.adminCancelSubscription);

  // Technical SEO, OpenGraph Social Cards & AI-Agent (GEO) discovery endpoints
  app.get('/sitemap.xml', ApiController.sitemapXml);
  app.get('/robots.txt', ApiController.robotsTxt);
  app.get('/llms.txt', ApiController.llmsTxt);
  app.get('/llms-full.txt', ApiController.llmsFullTxt);
  app.get('/og.svg', ApiController.ogImageSvg);
  app.get('/og/:slug', ApiController.ogImageSvg);

  // API 404 fallback
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  return app;
}
