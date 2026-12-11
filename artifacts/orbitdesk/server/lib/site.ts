/**
 * One process serves both orbitdesk.dejoiy.com and serve-me-now.dejoiy.com.
 * Each request's host decides which site it is (brand, mail sender, links, app id).
 * Work started inside a request (like a mail sent in the background) keeps that request's site.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import type { NextFunction, Request, Response } from "express";

const store = new AsyncLocalStorage<{ smn: boolean }>();

// outside a request (timers, start-up) fall back to APP_ORIGIN, then OrbitDesk
const DEFAULT_SMN = (() => {
  try {
    return new URL(process.env.APP_ORIGIN ?? "").hostname.startsWith("serve-me-now.");
  } catch {
    return false;
  }
})();

export const isServeMeNow = () => store.getStore()?.smn ?? DEFAULT_SMN;
export const siteHost = () => (isServeMeNow() ? "serve-me-now.dejoiy.com" : "orbitdesk.dejoiy.com");
export const siteOrigin = () => `https://${siteHost()}`;
/** Run fn as the serve-me-now site (ServiceDesk brand, sender and links), whatever host the request came on. */
export const asServeMeNow = <T>(fn: () => T): T => store.run({ smn: true }, fn);
/** The mail domain this site sends from. */
export const mailDomain = siteHost;

export function siteFromHost(req: Request, _res: Response, next: NextFunction) {
  const host = (req.get("x-forwarded-host") || req.get("host") || "").split(",")[0].trim().toLowerCase();
  store.run({ smn: host.startsWith("serve-me-now.") }, next);
}
