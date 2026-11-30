//
//  This file is part of the 2FAS Browser Extension (https://github.com/twofas/2fas-browser-extension)
//  Copyright © 2026 Two Factor Authentication Service, Inc.
//  Contributed by Grzegorz Zając. All rights reserved.
//
//  This program is free software: you can redistribute it and/or modify
//  it under the terms of the GNU General Public License as published by
//  the Free Software Foundation, either version 3 of the License, or
//  any later version.
//
//  This program is distributed in the hope that it will be useful,
//  but WITHOUT ANY WARRANTY; without even the implied warranty of
//  MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
//  GNU General Public License for more details.
//
//  You should have received a copy of the GNU General Public License
//  along with this program. If not, see <https://www.gnu.org/licenses/>
//

/* global Response */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('@partials/storeLog.js', () => ({ default: vi.fn().mockResolvedValue(undefined) }));

import browser from 'webextension-polyfill';
import SDK from './index.js';
import { generateSigningKeyMaterial } from '@background/functions/signing/signingKeyStore.js';
import { HEADER_SIGNATURE_TIMESTAMP } from '@background/functions/signing/signingHeaderNames.js';
import { getSigningState } from '@background/functions/signing/signingState.js';
import { saveToLocalStorage } from '@localStorage/index.js';

// The 2026-09-14 production incident: the machine clock ran 13m23s behind the
// server, and the backend rejected the signed PUT with an empty-bodied 401.
const LOCAL_NOW = '2026-09-14T14:10:13Z';
const SERVER_DATE = 'Mon, 14 Sep 2026 14:23:36 GMT';
const SKEWED_TIMESTAMP = '2026-09-14T14:10:13Z';
const CORRECTED_TIMESTAMP = '2026-09-14T14:23:36Z';

const response = (status, body = '', headers = {}) => new Response(body, {
  status,
  headers: { 'Content-Type': 'application/json', ...headers }
});

const skewRejection = () => response(401, '', { Date: SERVER_DATE });
const serverOk = (body = '{}') => response(200, body, { Date: SERVER_DATE });
const sentTimestamp = call => call[1].headers[HEADER_SIGNATURE_TIMESTAMP];

// The response tap writes the signing state fire-and-forget.
const settle = () => new Promise(resolve => setTimeout(resolve, 50));

const isHealth = url => String(url).endsWith('/health');
const unreachable = () => Promise.reject(new TypeError('Failed to fetch'));

/**
 * Scripts the fetch stub: GET /health (the session's clock priming) gets
 * `health`, every other request pops the next response maker — the last one
 * repeats. Call it after fetchMock exists.
 */
const routeFetch = ({ health = () => Promise.resolve(serverOk()), responses = [serverOk] }) => {
  const queue = [...responses];

  fetchMock.mockImplementation(url => {
    if (isHealth(url)) {
      return health();
    }

    const make = queue.length > 1 ? queue.shift() : queue[0];

    return Promise.resolve(make());
  });
};

/** The signed-scope requests only, in order. */
const signedCalls = () => fetchMock.mock.calls.filter(call => !isHealth(call[0]));

const activateSigning = async () => {
  const material = await generateSigningKeyMaterial();

  await saveToLocalStorage({
    keys: { publicKey: 'rsa-pub', signingPublicKey: material.signingPublicKey },
    signing: { active: true, conflict: false, registrationRequired: false, auth401Count: 0 },
    nativePush: true
  });
};

let fetchMock;

beforeEach(() => {
  // Only Date is faked: the signing key store, the storage doubles and the
  // SDK timeouts keep their real timers.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(LOCAL_NOW));
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('SDK — the first signed request of a session is pre-corrected', () => {
  it('asks GET /health once and signs with the server clock from the start: no rejection, no re-sign', async () => {
    await activateSigning();
    routeFetch({ responses: [serverOk] });

    await expect(new SDK().updateBrowserExtension('ext-id', { name: 'n', browser_name: 'Chrome', browser_version: '140' }))
      .resolves.toEqual({});
    await new SDK().removePairedDevice('ext-id', 'd1');

    expect(fetchMock.mock.calls.filter(call => isHealth(call[0])).length).toBe(1);
    expect(signedCalls().length).toBe(2);
    expect(sentTimestamp(signedCalls()[0])).toBe(CORRECTED_TIMESTAMP);
    expect(sentTimestamp(signedCalls()[1])).toBe(CORRECTED_TIMESTAMP);
  });
});

describe('SDK — clock-skew 401 recovery when /health could not be reached', () => {
  it('re-signs a clock-skew 401 with the server clock and retries it once', async () => {
    await activateSigning();
    routeFetch({ health: unreachable, responses: [skewRejection, serverOk] });

    await expect(new SDK().updateBrowserExtension('ext-id', { name: 'n', browser_name: 'Chrome', browser_version: '140' }))
      .resolves.toEqual({});

    expect(signedCalls().length).toBe(2);
    expect(sentTimestamp(signedCalls()[0])).toBe(SKEWED_TIMESTAMP);
    expect(sentTimestamp(signedCalls()[1])).toBe(CORRECTED_TIMESTAMP);
  });

  it('carries the corrected clock over to later requests in the session', async () => {
    await activateSigning();
    routeFetch({ health: unreachable, responses: [skewRejection, serverOk] });

    const sdk = new SDK();
    await sdk.updateBrowserExtension('ext-id', { name: 'n', browser_name: 'Chrome', browser_version: '140' });
    await sdk.removePairedDevice('ext-id', 'd1');

    expect(signedCalls().length).toBe(3);
    expect(sentTimestamp(signedCalls()[2])).toBe(CORRECTED_TIMESTAMP);
  });

  it.each([
    ['getAllPairedDevices', sdk => sdk.getAllPairedDevices('ext-id')],
    ['removePairedDevice', sdk => sdk.removePairedDevice('ext-id', 'd1')],
    ['removeAllPairedDevices', sdk => sdk.removeAllPairedDevices('ext-id')],
    ['request2FAToken', sdk => sdk.request2FAToken('ext-id', 'https://example.com')],
    ['close2FARequest', sdk => sdk.close2FARequest('ext-id', 'req-id', true)],
    ['storeLog', sdk => sdk.storeLog('ext-id', 'error', 'm', { logID: 1 })]
  ])('%s recovers from a clock-skew 401 the same way', async (_, call) => {
    await activateSigning();
    routeFetch({ health: unreachable, responses: [skewRejection, () => serverOk('[]')] });

    await call(new SDK());

    expect(signedCalls().length).toBe(2);
    expect(sentTimestamp(signedCalls()[1])).toBe(CORRECTED_TIMESTAMP);
  });

  it('re-signs with the server clock even when storage.session cannot keep the offset', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(browser.storage.session, 'get').mockRejectedValue(new Error('storage.session unavailable'));
    await activateSigning();
    routeFetch({ health: unreachable, responses: [skewRejection, serverOk] });

    await expect(new SDK().updateBrowserExtension('ext-id', { name: 'n', browser_name: 'Chrome', browser_version: '140' }))
      .resolves.toEqual({});

    expect(sentTimestamp(signedCalls()[1])).toBe(CORRECTED_TIMESTAMP);
  });

  it('never counts a clock-skew 401 toward registrationRequired, even when the retry is skewed too', async () => {
    // A backend node whose clock runs 13m23s ahead of whatever it receives:
    // the corrected retry is rejected for skew all over again.
    await activateSigning();
    fetchMock.mockImplementation((url, options) => {
      if (isHealth(url)) {
        return unreachable();
      }

      const signedMs = Date.parse(options.headers[HEADER_SIGNATURE_TIMESTAMP]);

      return Promise.resolve(response(401, '', { Date: new Date(signedMs + 803000).toUTCString() }));
    });

    const sdk = new SDK();
    for (const deviceID of ['d1', 'd2', 'd3']) {
      await expect(sdk.removePairedDevice('ext-id', deviceID)).rejects.toMatchObject({ status: 401 });
    }
    await settle();

    // Exactly one retry per call — never a loop.
    expect(signedCalls().length).toBe(6);
    expect(await getSigningState()).toMatchObject({ auth401Count: 0, registrationRequired: false });
  });

  it('marks a 401 that is still skew after the corrected retry, so a caller can report it', async () => {
    // Not counted toward registrationRequired, but no longer invisible either:
    // the offset from the server's own Date could not satisfy the server.
    await activateSigning();
    fetchMock.mockImplementation((url, options) => {
      if (isHealth(url)) {
        return unreachable();
      }

      const signedMs = Date.parse(options.headers[HEADER_SIGNATURE_TIMESTAMP]);

      return Promise.resolve(response(401, '', { Date: new Date(signedMs + 803000).toUTCString() }));
    });

    await expect(new SDK().removePairedDevice('ext-id', 'd1')).rejects.toMatchObject({ status: 401, signed: true, clockSkew: true });
  });

  it('does not mark a 401 inside the clock window as skew', async () => {
    await activateSigning();
    fetchMock.mockImplementation(() => Promise.resolve(response(401, '', { Date: 'Mon, 14 Sep 2026 14:10:14 GMT' })));

    const err = await new SDK().removePairedDevice('ext-id', 'd1').catch(e => e);

    expect(err).toMatchObject({ status: 401, signed: true });
    expect('clockSkew' in err).toBe(false);
  });

  it('does not retry a 401 inside the clock window, and counts it', async () => {
    await activateSigning();
    const inWindow = () => response(401, '', { Date: 'Mon, 14 Sep 2026 14:10:14 GMT' });
    routeFetch({ health: () => Promise.resolve(inWindow()), responses: [inWindow] });

    await new SDK().removePairedDevice('ext-id', 'd1').catch(() => {});
    await settle();

    expect(signedCalls().length).toBe(1);
    expect((await getSigningState()).auth401Count).toBe(1);
  });

  it('counts a 401 on the corrected retry exactly once — that rejection is not about the clock', async () => {
    await activateSigning();
    routeFetch({ health: unreachable, responses: [skewRejection, () => response(401, '', { Date: SERVER_DATE })] });

    await new SDK().removePairedDevice('ext-id', 'd1').catch(() => {});
    await settle();

    expect(signedCalls().length).toBe(2);
    expect((await getSigningState()).auth401Count).toBe(1);
  });

  it('does not retry an unsigned request, whatever the Date header says', async () => {
    await saveToLocalStorage({ signing: { active: false } });
    fetchMock.mockImplementation(() => Promise.resolve(skewRejection()));

    await new SDK().removePairedDevice('ext-id', 'd1').catch(() => {});

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('SDK — a Date that does not tell the backend clock is not learned', () => {
  const IN_SYNC_DATE = 'Mon, 14 Sep 2026 14:10:13 GMT';
  const serverNow = () => response(200, '{}', { Date: new Date(Date.now()).toUTCString() });

  it('ignores the Date of a non-2xx answer (a proxy error page with its own clock)', async () => {
    await activateSigning();
    routeFetch({
      health: () => Promise.resolve(response(200, '{}', { Date: IN_SYNC_DATE })),
      responses: [() => response(502, '', { Date: 'Mon, 14 Sep 2026 14:00:21 GMT' }), serverOk]
    });

    const sdk = new SDK();
    await sdk.removePairedDevice('ext-id', 'd1').catch(() => {});
    await settle();
    await sdk.removePairedDevice('ext-id', 'd2').catch(() => {});

    expect(sentTimestamp(signedCalls()[1])).toBe(SKEWED_TIMESTAMP);
  });

  it('ignores the Date of an answer that arrived late (the machine slept with it in flight)', async () => {
    await activateSigning();
    let signedRequests = 0;

    fetchMock.mockImplementation(async url => {
      if (isHealth(url)) {
        return serverNow();
      }

      signedRequests += 1;

      if (signedRequests === 1) {
        const stamped = new Date(Date.now()).toUTCString();

        vi.setSystemTime(new Date('2026-09-14T14:20:05Z'));

        return response(200, '{}', { Date: stamped });
      }

      return serverNow();
    });

    const sdk = new SDK();
    await sdk.removePairedDevice('ext-id', 'd1');
    await settle();
    await sdk.removePairedDevice('ext-id', 'd2');

    expect(sentTimestamp(signedCalls()[1])).toBe('2026-09-14T14:20:05Z');
  });

  it('re-signs a skew rejection that arrived late with the clock /health tells, not with its Date', async () => {
    await activateSigning();
    let signedRequests = 0;

    fetchMock.mockImplementation(async url => {
      if (isHealth(url)) {
        return serverNow();
      }

      signedRequests += 1;

      if (signedRequests === 1) {
        // The request left 9m52s after it was signed (frozen worker, sleep).
        vi.setSystemTime(new Date('2026-09-14T14:20:05Z'));

        return response(401, '', { Date: new Date(Date.now()).toUTCString() });
      }

      return serverNow();
    });

    await new SDK().removePairedDevice('ext-id', 'd1');

    expect(signedCalls().length).toBe(2);
    expect(sentTimestamp(signedCalls()[1])).toBe('2026-09-14T14:20:05Z');
    expect(fetchMock.mock.calls.filter(call => isHealth(call[0])).length).toBe(2);
  });
});
