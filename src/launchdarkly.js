/**
 * LaunchDarkly Observability + Session Replay integration
 *
 * Uses:
 *   @launchdarkly/js-client-sdk  v4.x
 *   @launchdarkly/observability
 *   @launchdarkly/session-replay
 *
 * Replace LD_CLIENT_ID below with your LaunchDarkly client-side SDK key
 * (found in your LD project under Account Settings → Environments).
 */

import { createClient } from '@launchdarkly/js-client-sdk';
import Observability, { LDObserve } from '@launchdarkly/observability';
import SessionReplay, { LDRecord } from '@launchdarkly/session-replay';

// ─────────────────────────────────────────────────────────────────────────────
// Configuration – update LD_CLIENT_ID before running
// ─────────────────────────────────────────────────────────────────────────────
const LD_CLIENT_ID = import.meta.env.VITE_LD_CLIENT_ID || '6973f5dcc9022b0a199a283c';

// ─────────────────────────────────────────────────────────────────────────────
// Random user generator
// ─────────────────────────────────────────────────────────────────────────────
const FIRST_NAMES = ['James', 'Maria', 'Tyler', 'Priya', 'Jordan', 'Sofia', 'Marcus', 'Leila', 'Devon', 'Yuki'];
const LAST_NAMES  = ['Chen', 'Patel', 'Williams', 'Okafor', 'Rodriguez', 'Kim', 'Thompson', 'Nguyen', 'Davis', 'Müller'];
const STATUSES    = ['dev', 'beta', 'customer'];
const COMPANIES   = ['NBA', 'LaLiga', 'NHL', 'DAZN', 'ESPN', 'Turner Sports', 'Sky Sports', 'beIN Sports'];

function randomItem(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function generateRandomUser() {
  const firstName = randomItem(FIRST_NAMES);
  const lastName  = randomItem(LAST_NAMES);
  const status    = randomItem(STATUSES);
  const company   = randomItem(COMPANIES);
  const email     = `${firstName.toLowerCase()}.${lastName.toLowerCase()}@${company.toLowerCase().replace(/\s+/g, '')}.com`;
  return { firstName, lastName, email, status, company };
}

// ─────────────────────────────────────────────────────────────────────────────
// Initialize LaunchDarkly with Observability + Session Replay plugins
// ─────────────────────────────────────────────────────────────────────────────
export async function initLaunchDarkly() {
  if (!LD_CLIENT_ID || LD_CLIENT_ID === 'YOUR_LAUNCHDARKLY_CLIENT_SIDE_ID') {
    console.warn(
      '[LaunchDarkly] No client-side ID found.\n' +
      'Create a .env file at the project root with:\n' +
      '  VITE_LD_CLIENT_ID=your-client-side-id\n' +
      'Data will NOT be sent to LaunchDarkly until this is configured.'
    );
    return null;
  }

  const user = generateRandomUser();

  const context = {
    kind: 'user',
    key: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    name: `${user.firstName} ${user.lastName}`,
    email: user.email,
    status: user.status,
    company: user.company,
    anonymous: false,
  };

  console.info('[LaunchDarkly] User context:', context);

  const client = createClient(LD_CLIENT_ID, context, {
    plugins: [
      new Observability({
        // Trace requests to the same origin for full-stack correlation
        tracingOrigins: true,
        networkRecording: {
          enabled: true,
          recordHeadersAndBody: true,
        },
      }),
      new SessionReplay({
        // 'default' redacts PII (emails, phone numbers, etc.)
        privacySetting: 'default',
        // Capture WebGL/canvas content as periodic snapshots
        enableCanvasRecording: true,
        samplingStrategy: {
          // Number of frames per second to capture from canvas/WebGL elements
          canvas: 15,
        },
      }),
    ],
  });

  // v4 SDK requires explicit start() before flags can be evaluated
  await client.start();
  console.info('[LaunchDarkly] Initialized — Observability + Session Replay active.');

  // Expose on window for easy debugging in DevTools
  window.__ldClient = client;

  return client;
}

// ─────────────────────────────────────────────────────────────────────────────
// Identify a known user (called after demo form submit)
// ─────────────────────────────────────────────────────────────────────────────
export async function identifyUser(client, { email, name, company }) {
  if (!client) return;
  const context = {
    kind: 'user',
    key: email,
    email,
    name,
    company,
    anonymous: false,
  };
  await client.identify(context);
  console.info('[LaunchDarkly] User identified:', email);
}

// ─────────────────────────────────────────────────────────────────────────────
// Custom event tracking helpers
// ─────────────────────────────────────────────────────────────────────────────
export function trackEvent(client, eventName, data = {}) {
  if (!client) return;
  client.track(eventName, data);
  console.debug('[LaunchDarkly] Tracked event:', eventName, data);
}

// Auto-wire all elements with [data-track] attributes
export function wireDataTrackAttributes(client) {
  document.querySelectorAll('[data-track]').forEach((el) => {
    el.addEventListener('click', () => {
      const eventName = el.getAttribute('data-track');
      trackEvent(client, eventName, {
        element: el.tagName.toLowerCase(),
        text: el.textContent?.trim().slice(0, 80),
        href: el.getAttribute('href') || undefined,
        timestamp: new Date().toISOString(),
      });
    });
  });
}
