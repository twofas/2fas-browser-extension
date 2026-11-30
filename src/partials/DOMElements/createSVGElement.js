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

/**
 * Creates an SVG element from an SVG string.
 * Parses the markup as XML (DOMParser, image/svg+xml) instead of assigning innerHTML,
 * so no HTML parser runs on the string and no script-capable HTML element can be created.
 * @param {string} data - The SVG markup string (root <svg> with the SVG xmlns)
 * @returns {Element|null} The parsed SVG root adopted into the current document, or null when the markup is not valid SVG
 */
const createSVGElement = data => {
  const parsed = new DOMParser().parseFromString(data.trim(), 'image/svg+xml');
  const root = parsed.documentElement;

  if (
    !root ||
    root.namespaceURI !== 'http://www.w3.org/2000/svg' ||
    root.localName !== 'svg' ||
    parsed.getElementsByTagName('parsererror').length > 0
  ) {
    return null;
  }

  return document.importNode(root, true);
};

export default createSVGElement;
