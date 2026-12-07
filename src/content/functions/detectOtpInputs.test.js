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
