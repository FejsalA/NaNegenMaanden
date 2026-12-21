import "server-only";

export const production = process.env.VERCEL_ENV === "production" || process.env.STRIPE_LIVE_CHECKOUT_ENABLED === "true";
export const organizer = process.env.EVENT_ORGANIZER?.trim();
export const contact = process.env.EVENT_CONTACT_EMAIL?.trim();
export const retention = process.env.EVENT_RETENTION_NOTICE?.trim();
export const policiesReady = Boolean(organizer && contact && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact) && retention);

export function checkoutEnabled() {
  const test = process.env.STRIPE_TEST_CHECKOUT_ENABLED === "true";
  if (!production) return test;
  return process.env.STRIPE_LIVE_CHECKOUT_ENABLED === "true" && !test &&
    process.env.VERCEL_ENV !== "preview" && policiesReady &&
    Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM &&
      !/resend\.dev/i.test(process.env.EMAIL_FROM));
}
