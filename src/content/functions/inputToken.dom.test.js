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

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// jsdom does no layout, so the real isVisible (which checks rendered dimensions)
// would report every element hidden and defeat segmented-group detection.
vi.mock('@partials/isVisible.js', () => ({ default: () => true }));
vi.mock('@content/functions/getTabData.js', () => ({ default: () => Promise.resolve({ status: 'loading' }) }));
vi.mock('@content/functions/pendingSubmit.js', () => ({
  setPendingSubmit: vi.fn(),
  resumePendingSubmit: vi.fn(),
  clearPendingSubmit: vi.fn(),
  consumeLoadCompleteSignal: vi.fn(() => false),
  MAX_PENDING_SUBMIT_AGE_MS: 15000
}));

import inputToken from './inputToken.js';

beforeEach(() => {
  document.body.replaceChildren();
});

describe('inputToken — segmented per-box fill (T5)', () => {
  it('writes one digit into each detected box, and only into those boxes', async () => {
    const container = document.createElement('div');
    const boxes = [];

    for (let i = 0; i < 6; i++) {
      const box = document.createElement('input');
      box.setAttribute('maxlength', '1');
      box.type = 'tel';
      container.appendChild(box);
      boxes.push(box);
    }

    // An unrelated input right next to the group must be left untouched.
    const bystander = document.createElement('input');
    bystander.type = 'text';
    container.appendChild(bystander);

    document.body.appendChild(container);
    boxes[0].focus();

    const res = await inputToken({ token: '135790' }, boxes[0], 'https://example.test');

    expect(res.status).toBe('completed');
    expect(boxes.map(b => b.value)).toEqual(['1', '3', '5', '7', '9', '0']);
    // Overriding constraint: the digit stream never spilled into a non-box field.
    expect(bystander.value).toBe('');
  });

  it('reports unverified (not completed) when there are fewer boxes than digits', async () => {
    const container = document.createElement('div');
    const boxes = [];

    for (let i = 0; i < 4; i++) {
      const box = document.createElement('input');
      box.setAttribute('maxlength', '1');
      box.type = 'tel';
      container.appendChild(box);
      boxes.push(box);
    }

    document.body.appendChild(container);
    boxes[0].focus();

    // 6-digit token into a 4-box group: surplus digits are dropped, so the fill is
    // reported unverified (→ copy fallback), never a false 'completed'.
    const res = await inputToken({ token: '135790' }, boxes[0], 'https://example.test');

    expect(res.status).toBe('unverified');
  });
});

describe('inputToken — boxes without maxlength (Ubiquiti)', () => {
  // Mimics the Ubiquiti widget: every box accepts a single digit only and restores
  // its previous value otherwise (also when emptied); digits are always appended, only
  // a Backspace keydown deletes; focusing any box moves the focus to the first empty
  // one; a complete code is sent at once. account.ui.com sets autocomplete, the local
  // UniFi OS console does not.
  const addWidget = ({ handlesPaste, oneTimeCode = true, typed = '', handlesBackspace = true }) => {
    const container = document.createElement('div');
    const boxes = [];
    const sent = [];
    let code = typed;

    const render = () => boxes.forEach((box, i) => {
      box.value = code[i] || '';
    });

    const update = value => {
      code = value;
      render();

      if (code.length === 6) {
        sent.push(code);
      }
    };

    for (let i = 0; i < 6; i++) {
      const box = document.createElement('input');

      if (oneTimeCode) {
        box.setAttribute('autocomplete', 'one-time-code');
      }

      box.setAttribute('inputmode', 'numeric');
      box.setAttribute('pattern', '\\d*');
      box.addEventListener('input', () => {
        if (/^\d$/.test(box.value) && box.value !== code[i]) {
          update(code.length < 6 ? code + box.value : code.slice(0, -1) + box.value);
        } else {
          render();
        }
      });
      box.addEventListener('keydown', event => {
        if (handlesBackspace && event.key === 'Backspace') {
          update(code.slice(0, -1));
        }
      });
      container.appendChild(box);
      boxes.push(box);
    }

    container.addEventListener('focusin', () => boxes[Math.min(code.length, 5)].focus());

    if (handlesPaste) {
      container.addEventListener('paste', event => {
        const text = event.clipboardData.getData('text/plain');

        if (code.length + text.length <= 6) {
          update(code + text);
        }
      });
    }

    render();
    document.body.appendChild(container);
    boxes[0].focus();

    return { boxes, sent };
  };

  // jsdom implements neither DataTransfer nor ClipboardEvent.
  const stubClipboard = () => {
    vi.stubGlobal('DataTransfer', class {
      setData (type, value) {
        this[type] = value;
      }

      getData (type) {
        return this[type] || '';
      }
    });

    vi.stubGlobal('ClipboardEvent', class extends window.Event {
      constructor (type, init) {
        super(type, init);
        this.clipboardData = init.clipboardData;
      }
    });
  };

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe.each([
    ['account.ui.com', true],
    ['local UniFi OS console', false]
  ])('%s', (_, oneTimeCode) => {
    it.each(['', '9', '987', '987654'])('types the token once when the paste is ignored (already typed: "%s")', async typed => {
      const { boxes, sent } = addWidget({ handlesPaste: false, oneTimeCode, typed });

      const res = await inputToken({ token: '135790' }, boxes[0], 'https://example.test');

      expect(boxes.map(b => b.value)).toEqual(['1', '3', '5', '7', '9', '0']);
      expect(sent).toEqual(['135790']);
      expect(res.status).toBe('completed');
    });

    it.each(['', '9', '987', '987654'])('accepts the distributed paste without typing (already typed: "%s")', async typed => {
      stubClipboard();
      const { boxes, sent } = addWidget({ handlesPaste: true, oneTimeCode, typed });
      const digitKeys = [];
      boxes.forEach(box => box.addEventListener('keydown', event => event.key !== 'Backspace' && digitKeys.push(event.key)));

      const res = await inputToken({ token: '135790' }, boxes[0], 'https://example.test');

      expect(sent).toEqual(['135790']);
      expect(digitKeys).toEqual([]);
      expect(res.status).toBe('completed');
    });

    it('types nothing when the boxes cannot be cleared, so no wrong code is sent', async () => {
      const { boxes, sent } = addWidget({ handlesPaste: false, oneTimeCode, typed: '987', handlesBackspace: false });

      const res = await inputToken({ token: '135790' }, boxes[0], 'https://example.test');

      expect(boxes.map(b => b.value).join('')).toBe('987');
      expect(sent).toEqual([]);
      expect(res.status).toBe('unverified');
    });
  });
});

describe('inputToken — leftover digits in maxlength=1 boxes', () => {
  it('replaces them when the widget has no key handling of its own', async () => {
    const boxes = Array.from('987', value => value).concat('', '', '').map(value => {
      const box = document.createElement('input');
      box.setAttribute('maxlength', '1');
      box.value = value;
      return document.body.appendChild(box);
    });

    const res = await inputToken({ token: '135790' }, boxes[0], 'https://example.test');

    expect(boxes.map(b => b.value).join('')).toBe('135790');
    expect(res.status).toBe('completed');
  });
});

describe('inputToken — numbered boxes (react-otp-input)', () => {
  // Mimics react-otp-input: digits and Backspace act on the box the widget considers
  // active, and that state follows the focus only after a re-render.
  const addWidget = typed => {
    const boxes = [];
    let code = typed.split('');
    let active = 0;

    const change = value => {
      code[active] = value;
      code = code.join('').split('');
      boxes.forEach((box, i) => {
        box.value = code[i] || '';
      });
    };

    for (let i = 0; i < 6; i++) {
      const box = document.body.appendChild(document.createElement('input'));
      box.setAttribute('aria-label', `Please enter OTP character ${i + 1}`);
      box.value = code[i] || '';
      box.addEventListener('focus', () => setTimeout(() => {
        active = i;
      }));
      box.addEventListener('input', () => {
        if (box.value.length === 1) {
          change(box.value);
          boxes[Math.min(active + 1, 5)].focus();
        }
      });
      box.addEventListener('keydown', event => {
        if (event.key === 'Backspace') {
          change('');
          boxes[Math.max(active - 1, 0)].focus();
        }
      });
      boxes.push(box);
    }

    boxes[Math.min(typed.length, 5)].focus();

    return boxes;
  };

  it.each(['', '9', '987', '987654'])('fills and verifies the token (already typed: "%s")', async typed => {
    const boxes = addWidget(typed);

    const res = await inputToken({ token: '135790' }, boxes[0], 'https://example.test');

    expect(boxes.map(b => b.value).join('')).toBe('135790');
    expect(res.status).toBe('completed');
  });
});

describe('inputToken — widget that shifts digits left on deletion (Radix UI)', () => {
  it('clears digits typed earlier before filling the token', async () => {
    let code = '98';
    const boxes = [];
    const render = () => boxes.forEach((box, i) => {
      box.value = code[i] || '';
    });

    for (let i = 0; i < 6; i++) {
      const box = document.body.appendChild(document.createElement('input'));
      box.setAttribute('aria-label', `Character ${i + 1} of 6`);
      box.addEventListener('input', () => {
        const { value } = box;
        // Re-renders after the event, like a framework does.
        setTimeout(() => {
          code = code.slice(0, i) + value + code.slice(i + 1);
          render();
        });
      });
      boxes.push(box);
    }

    render();

    const res = await inputToken({ token: '135790' }, boxes[0], 'https://example.test');

    expect(boxes.map(b => b.value).join('')).toBe('135790');
    expect(res.status).toBe('completed');
  });
});

describe('inputToken — maxlength=1 boxes that never become empty', () => {
  // Both widgets write a digit by box index, so overwriting is safe.
  const addBoxes = (initial, onInput) => initial.map(value => {
    const box = document.body.appendChild(document.createElement('input'));
    let current = value;
    box.setAttribute('maxlength', '1');
    box.value = value;
    box.addEventListener('input', () => {
      current = onInput(box.value, current);
      box.value = current;
    });
    return box;
  });

  it.each([
    ['ignores deletion', ['9', '8', '7', '', '', ''], (value, current) => value || current],
    ['starts with zeros', Array(6).fill('0'), value => value || '0'],
    ['keeps a zero-width space', Array(6).fill('\u200b'), value => value || '\u200b']
  ])('overwrites the boxes of a widget that %s', async (_, initial, onInput) => {
    const boxes = addBoxes(initial, onInput);

    const res = await inputToken({ token: '135790' }, boxes[0], 'https://example.test');

    expect(boxes.map(b => b.value).join('')).toBe('135790');
    expect(res.status).toBe('completed');
  });
});
