// @vitest-environment jsdom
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

import { describe, it, expect, vi, beforeEach } from 'vitest';

// jsdom has no layout, so the real isVisible would hide everything.
vi.mock('@partials/isVisible.js', () => ({ default: el => !el.hidden }));

import detectOtpInputs from './detectOtpInputs.js';

const addInputs = (count, attrs, parent = document.body) => Array.from({ length: count }, () => {
  const input = document.createElement('input');
  Object.entries(attrs).forEach(([key, value]) => input.setAttribute(key, value));
  parent.appendChild(input);
  return input;
});

beforeEach(() => {
  document.body.replaceChildren();
});

describe('detectOtpInputs — one-time-code boxes without maxlength', () => {
  it('groups sibling boxes in DOM order, whichever box is focused', () => {
    const boxes = addInputs(6, { autocomplete: 'one-time-code' });
    const group = detectOtpInputs(boxes[3]);

    expect(group.mode).toBe('segmented');
    expect(group.boxes).toEqual(boxes);
  });

  it('matches the autocomplete token case-insensitively and among other tokens', () => {
    const boxes = addInputs(6, { autocomplete: 'section-mfa One-Time-Code' });
    expect(detectOtpInputs(boxes[0]).mode).toBe('segmented');
  });

  it('leaves unrelated siblings out of the group', () => {
    const boxes = addInputs(6, { autocomplete: 'one-time-code' });
    addInputs(1, { type: 'text' });
    addInputs(1, { type: 'hidden', autocomplete: 'one-time-code' });
    addInputs(1, { autocomplete: 'one-time-code', hidden: '' });

    expect(detectOtpInputs(boxes[0]).boxes).toEqual(boxes);
  });

  it.each([1, 2, 3, 13])('keeps %i one-time-code field(s) as single', count => {
    const inputs = addInputs(count, { autocomplete: 'one-time-code' });
    expect(detectOtpInputs(inputs[0])).toEqual({ mode: 'single', boxes: [inputs[0]] });
  });

  it('does not group full-code fields that declare a longer maxlength', () => {
    const inputs = addInputs(4, { autocomplete: 'one-time-code', maxlength: '6' });
    expect(detectOtpInputs(inputs[0]).mode).toBe('single');
  });

  it('does not group plain text inputs without the one-time-code signal', () => {
    const inputs = addInputs(6, { type: 'text' });
    expect(detectOtpInputs(inputs[0]).mode).toBe('single');
  });

  it('does not group fields that live in separate parents', () => {
    const inputs = Array.from({ length: 4 }, () => {
      const row = document.body.appendChild(document.createElement('div'));
      return addInputs(1, { autocomplete: 'one-time-code' }, row)[0];
    });

    expect(detectOtpInputs(inputs[0]).mode).toBe('single');
  });
});

describe('detectOtpInputs — digit boxes without maxlength and one-time-code', () => {
  const DIGIT_BOX = { class: 'item light', inputmode: 'numeric', pattern: '\\d*' };

  it.each([6, 7, 8])('groups %i identical sibling boxes, whichever box is focused', count => {
    const boxes = addInputs(count, DIGIT_BOX);

    expect(detectOtpInputs(boxes[2])).toEqual({ mode: 'segmented', boxes });
  });

  it.each(['\\d', '\\d+', '\\d{1}', '[0-9]', '[0-9]*', '[0-9]{1}'])('accepts the digit pattern %s', pattern => {
    const boxes = addInputs(6, { ...DIGIT_BOX, pattern });
    expect(detectOtpInputs(boxes[0]).mode).toBe('segmented');
  });

  it('groups boxes that already hold one digit each', () => {
    const boxes = addInputs(6, { ...DIGIT_BOX, value: '9' });
    expect(detectOtpInputs(boxes[0]).mode).toBe('segmented');
  });

  // 4 boxes is the IPv4 address shape.
  it.each([1, 4, 5, 9])('keeps %i box(es) as single', count => {
    const inputs = addInputs(count, DIGIT_BOX);
    expect(detectOtpInputs(inputs[0]).mode).toBe('single');
  });

  it.each([
    ['a multi-digit pattern', { pattern: '[0-9]{3}' }],
    ['a non-digit pattern', { pattern: '[a-z]*' }],
    ['another inputmode', { inputmode: 'decimal' }],
    ['a longer maxlength', { maxlength: '3' }],
    ['multi-digit values', { value: '192' }]
  ])('does not group inputs with %s', (_, attrs) => {
    const inputs = addInputs(6, { ...DIGIT_BOX, ...attrs });
    expect(detectOtpInputs(inputs[0]).mode).toBe('single');
  });

  it('does not group inputs with different classes', () => {
    const inputs = Array.from({ length: 6 }, (_, i) => addInputs(1, { ...DIGIT_BOX, class: `field-${i}` })[0]);
    expect(detectOtpInputs(inputs[0]).mode).toBe('single');
  });

  it('does not group fields that live in separate parents', () => {
    const inputs = Array.from({ length: 6 }, () => {
      const row = document.body.appendChild(document.createElement('div'));
      return addInputs(1, DIGIT_BOX, row)[0];
    });

    expect(detectOtpInputs(inputs[0]).mode).toBe('single');
  });
});

describe('detectOtpInputs — boxes numbered by their aria-label', () => {
  const addLabelled = (labels, attrs = {}, parent = document.body) =>
    labels.map(label => addInputs(1, { ...attrs, 'aria-label': label }, parent)[0]);

  const numbered = (count, toLabel) => Array.from({ length: count }, (_, i) => toLabel(i + 1));

  it.each([
    ['react-otp-input', n => `Please enter OTP character ${n}`, { autocomplete: 'off', inputmode: 'text' }],
    ['Ant Design', n => `Character ${n} of 6`, { size: '1' }],
    ['Chakra UI / Ark UI', n => `pin code ${n} of 6`, { type: 'tel', autocomplete: 'off' }],
    ['Nuxt UI', n => `pin input ${n} of 6`, { autocomplete: 'off' }],
    ['Radix UI', n => `Character ${n} of 6`, { autocomplete: 'one-time-code', maxlength: '6' }]
  ])('groups the boxes of %s, whichever box is focused', (_, toLabel, attrs) => {
    const boxes = addLabelled(numbered(6, toLabel), attrs);

    expect(detectOtpInputs(boxes[0])).toEqual({ mode: 'segmented', boxes });
    expect(detectOtpInputs(boxes[4])).toEqual({ mode: 'segmented', boxes });
  });

  it('keeps the box that Radix UI gives a longer maxlength while the others have 1', () => {
    const boxes = addLabelled(numbered(6, n => `Character ${n} of 6`), { maxlength: '1' });
    boxes[2].setAttribute('maxlength', '6');

    expect(detectOtpInputs(boxes[0])).toEqual({ mode: 'segmented', boxes });
  });

  it('groups boxes wrapped in their own elements', () => {
    const boxes = numbered(6, n => `Character ${n} of 6`).map(label => {
      const wrapper = document.body.appendChild(document.createElement('span'));
      return addLabelled([label], {}, wrapper)[0];
    });

    expect(detectOtpInputs(boxes[0])).toEqual({ mode: 'segmented', boxes });
  });

  it.each([4, 5, 9])('keeps %i numbered boxes as single', count => {
    const inputs = addLabelled(numbered(count, n => `OTP character ${n}`));
    expect(detectOtpInputs(inputs[0]).mode).toBe('single');
  });

  it.each([
    ['labels without a code word', numbered(6, n => `Player ${n}`)],
    ['a code word inside another word', numbered(6, n => `Shipping ${n}`)],
    ['a sequence that does not start at 1', numbered(6, n => `Digit ${n + 1}`)],
    ['a gap in the sequence', [1, 2, 3, 5, 6, 7].map(n => `Digit ${n}`)],
    ['different texts', numbered(6, n => `${n % 2 ? 'Promo' : 'Gift'} code ${n}`)],
    ['no numbers', numbered(6, () => 'Code')]
  ])('does not group inputs with %s', (_, labels) => {
    const inputs = addLabelled(labels);
    expect(detectOtpInputs(inputs[0]).mode).toBe('single');
  });

  it('does not group fields that hold more than one character', () => {
    const inputs = addLabelled(numbered(6, n => `Promo code ${n}`), { value: 'SAVE10' });
    expect(detectOtpInputs(inputs[0]).mode).toBe('single');
  });
});
