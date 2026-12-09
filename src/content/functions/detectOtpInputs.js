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

import isVisible from '@partials/isVisible.js';
import isDigitInput from '@content/functions/isDigitInput.js';

const MIN_SEGMENTED_BOXES = 4;
const MAX_SEGMENTED_BOXES = 12;
const MAX_ANCESTOR_WALK = 4;
// Boxes with no explicit OTP signal must match the usual code length. The lower
// bound also keeps IPv4 address fields (4 boxes) out.
const MIN_UNMARKED_BOXES = 6;
const MAX_UNMARKED_BOXES = 8;
const BOX_LABEL_WORDS = /\b(otp|pin|code|digit|character)\b/i;
const DIGIT_PATTERN = /^(\\d|\[0-9\])(\*|\+|\{1\})?$/;

/**
 * Checks whether an element is an editable target that has no `.value`
 * (contenteditable or an ARIA textbox role on a non-input element).
 * @param {Element} el - Element to check
 * @returns {boolean} True if the element is a value-less editable target
 */
const isContentEditableTarget = el => {
  if (!el) {
    return false;
  }

  const nodeName = el.nodeName?.toLowerCase();

  if (nodeName === 'input' || nodeName === 'textarea') {
    return false;
  }

  return el.isContentEditable === true;
};

/**
 * Checks whether an input holds a single character (a segmented OTP box).
 * @param {HTMLInputElement} el - Input to check
 * @returns {boolean} True if maxlength is 1
 */
const isSingleCharInput = el => {
  if (!el || el.nodeName?.toLowerCase() !== 'input') {
    return false;
  }

  return el.maxLength === 1 || el.getAttribute('maxlength') === '1';
};

/**
 * Checks whether an input is a one-time-code field with no length limit. Some
 * segmented widgets (e.g. Ubiquiti) enforce one character per box in JavaScript
 * and set no maxlength, so only a group of such fields denotes OTP boxes.
 * @param {Element} el - Element to check
 * @returns {boolean} True for an input with autocomplete one-time-code and no maxlength
 */
const isUnboundedOneTimeCodeInput = el => {
  if (!el || el.nodeName?.toLowerCase() !== 'input' || el.hasAttribute('maxlength')) {
    return false;
  }

  return (el.getAttribute('autocomplete') || '').toLowerCase().split(/\s+/).includes('one-time-code');
};

/**
 * Checks whether an input looks like a one-digit box although it has neither a
 * maxlength nor the one-time-code signal (the local UniFi OS console).
 * @param {Element} el - Element to check
 * @returns {boolean} True for a numeric input with a digit pattern and at most one character
 */
const isUnmarkedDigitBox = el => {
  if (!el || el.nodeName?.toLowerCase() !== 'input' || el.hasAttribute('maxlength')) {
    return false;
  }

  return el.getAttribute('inputmode') === 'numeric' &&
    DIGIT_PATTERN.test(el.getAttribute('pattern') || '') &&
    el.value.length <= 1;
};

/**
 * Reads the position of a box from an aria-label such as "Please enter OTP
 * character 1" or "Character 1 of 6".
 * @param {Element} el - Element to check
 * @returns {{position: number, text: string}|null} The position and the label without
 *   it, or null if this is not the label of a one-character box
 */
const getNumberedLabel = el => {
  const label = el.getAttribute?.('aria-label') || '';
  const number = label.match(/\d+/);

  if (!number || !BOX_LABEL_WORDS.test(label) || !(el.value?.length <= 1)) {
    return null;
  }

  return { position: Number(number[0]), text: label.replace(number[0], '') };
};

/**
 * Checks whether the boxes form a plausible OTP group that contains the focused one.
 * @param {HTMLInputElement[]} boxes - Candidate boxes
 * @param {HTMLInputElement} focused - The focused input
 * @returns {boolean} True for a plausible segmented group
 */
const isSegmentedGroup = (boxes, focused) =>
  boxes.length >= MIN_SEGMENTED_BOXES &&
  boxes.length <= MAX_SEGMENTED_BOXES &&
  boxes.includes(focused);

/**
 * Checks whether boxes without an explicit OTP signal match the usual code length.
 * @param {HTMLInputElement[]} boxes - Candidate boxes
 * @param {HTMLInputElement} focused - The focused input
 * @returns {boolean} True for a plausible group of 6-8 boxes
 */
const isUnmarkedGroup = (boxes, focused) =>
  boxes.length >= MIN_UNMARKED_BOXES &&
  boxes.length <= MAX_UNMARKED_BOXES &&
  boxes.includes(focused);

/**
 * Collects the one-time-code boxes without maxlength around the focused one.
 * Without the single-character limit the signal is weaker, so only direct
 * siblings count (no ancestor walk).
 * @param {HTMLInputElement} focused - The focused one-time-code input
 * @returns {HTMLInputElement[]} Ordered boxes (in DOM order), or [] if no group
 */
const collectUnboundedGroup = focused => {
  const boxes = Array.from(focused.parentNode?.children || [])
    .filter(isUnboundedOneTimeCodeInput)
    .filter(el => isDigitInput(el, { allowPassword: true }))
    .filter(isVisible);

  return isSegmentedGroup(boxes, focused) ? boxes : [];
};

/**
 * Collects the unmarked digit boxes around the focused one. This is the weakest
 * signal, so only direct siblings with the same class count, and only 6-8 of them.
 * @param {HTMLInputElement} focused - The focused digit box
 * @returns {HTMLInputElement[]} Ordered boxes (in DOM order), or [] if no group
 */
const collectUnmarkedGroup = focused => {
  const boxes = Array.from(focused.parentNode?.children || [])
    .filter(isUnmarkedDigitBox)
    .filter(el => el.className === focused.className)
    .filter(el => isDigitInput(el, { allowPassword: true }))
    .filter(isVisible);

  return isUnmarkedGroup(boxes, focused) ? boxes : [];
};

/**
 * Collects the boxes whose aria-labels count 1, 2, 3… with otherwise equal texts
 * (react-otp-input, Ant Design, Chakra UI, Nuxt UI, Radix UI), walking up a few
 * ancestors because some libraries wrap every box.
 * @param {HTMLInputElement} focused - The focused input
 * @returns {HTMLInputElement[]} Ordered boxes (in DOM order), or [] if no group
 */
const collectNumberedGroup = focused => {
  const { text } = getNumberedLabel(focused);
  let container = focused.parentNode;

  for (let level = 0; level < MAX_ANCESTOR_WALK && container; level++) {
    const boxes = Array.from(container.querySelectorAll('input'))
      .filter(el => getNumberedLabel(el)?.text === text)
      .filter(el => isDigitInput(el, { allowPassword: true }))
      .filter(isVisible);

    if (isUnmarkedGroup(boxes, focused) && boxes.every((el, i) => getNumberedLabel(el).position === i + 1)) {
      return boxes;
    }

    container = container.parentNode;
  }

  return [];
};

/**
 * Collects an ordered group of single-character sibling inputs around the
 * focused box, walking up a few ancestors until a plausible group is found.
 * @param {HTMLInputElement} focused - The focused single-char input
 * @returns {HTMLInputElement[]} Ordered boxes (in DOM order), or [] if no group
 */
const collectSegmentedGroup = focused => {
  let container = focused.parentElement;

  for (let level = 0; level < MAX_ANCESTOR_WALK && container; level++) {
    const boxes = Array.from(container.querySelectorAll('input'))
      .filter(isSingleCharInput)
      .filter(el => isDigitInput(el, { allowPassword: true }))
      .filter(isVisible);

    if (isSegmentedGroup(boxes, focused)) {
      return boxes;
    }

    container = container.parentElement;
  }

  return [];
};

/**
 * Classifies the fill target around the focused element.
 *
 * Returns one of:
 *  - { mode: 'segmented', boxes: [...] } — N OTP boxes (the "6 boxes" pattern): single-char
 *    inputs, sibling one-time-code inputs without maxlength, 6-8 identical sibling
 *    digit boxes with neither, or 6-8 boxes numbered by their aria-label
 *  - { mode: 'contenteditable', boxes: [el] } — value-less editable target
 *  - { mode: 'single', boxes: [el] } — a single input/textarea
 *
 * @param {Element} focused - The focused (or fallback) element to classify
 * @returns {{mode: string, boxes: Element[]}} Classification result
 */
const detectOtpInputs = focused => {
  if (!focused) {
    return { mode: 'single', boxes: [] };
  }

  if (isContentEditableTarget(focused)) {
    return { mode: 'contenteditable', boxes: [focused] };
  }

  // First, because Radix UI gives one of its boxes a longer maxlength and the
  // maxlength check below would leave that box out of the group.
  if (focused.nodeName?.toLowerCase() === 'input' && getNumberedLabel(focused)) {
    const boxes = collectNumberedGroup(focused);

    if (boxes.length > 0) {
      return { mode: 'segmented', boxes };
    }
  }

  if (isSingleCharInput(focused)) {
    const boxes = collectSegmentedGroup(focused);

    if (boxes.length > 0) {
      return { mode: 'segmented', boxes };
    }
  }

  if (isUnboundedOneTimeCodeInput(focused)) {
    const boxes = collectUnboundedGroup(focused);

    if (boxes.length > 0) {
      return { mode: 'segmented', boxes };
    }
  }

  if (isUnmarkedDigitBox(focused)) {
    const boxes = collectUnmarkedGroup(focused);

    if (boxes.length > 0) {
      return { mode: 'segmented', boxes };
    }
  }

  return { mode: 'single', boxes: [focused] };
};

export { MIN_SEGMENTED_BOXES, isContentEditableTarget, isSingleCharInput };
export default detectOtpInputs;
