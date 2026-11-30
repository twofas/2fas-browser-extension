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

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import createSVGElement from './createSVGElement.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

// Every SVG the extension renders through createSVGElement. It parses XML, so each one
// must be a well-formed <svg> root with the SVG xmlns, or its notification / list row breaks.
const RENDERED_SVGS = [
  'notification-logo.svg',
  'copy-icon.svg',
  'notification-close.svg',
  'page-icons/disconnect.svg',
  'page-icons/trash.svg'
];

describe('createSVGElement', () => {
  it.each(RENDERED_SVGS)('parses the shipped %s', name => {
    const markup = readFileSync(path.join(process.cwd(), 'src', 'images', name), 'utf8');
    const el = createSVGElement(markup);

    expect(el).not.toBeNull();
    expect(el.namespaceURI).toBe(SVG_NS);
  });

  it('returns a real SVG element owned by the current document', () => {
    const el = createSVGElement('\n  <svg viewBox="0 0 10 10" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M0 0h10v10H0z" fill="#000"/></svg>\n');

    expect(el.namespaceURI).toBe(SVG_NS);
    expect(el.localName).toBe('svg');
    expect(el.ownerDocument).toBe(document);
    expect(el.getAttribute('viewBox')).toBe('0 0 10 10');
    expect(el.firstElementChild.namespaceURI).toBe(SVG_NS);
    expect(el.firstElementChild.localName).toBe('path');
  });

  it('can be appended and keeps its children', () => {
    const el = createSVGElement('<svg xmlns="http://www.w3.org/2000/svg"><g><circle r="1"/></g></svg>');
    const host = document.createElement('div');

    host.appendChild(el);

    expect(host.querySelector('circle')).not.toBeNull();
  });

  it('returns null for markup that is not well-formed SVG', () => {
    expect(createSVGElement('<svg xmlns="http://www.w3.org/2000/svg"><path></svg>')).toBeNull();
    expect(createSVGElement('<div>not svg</div>')).toBeNull();
    expect(createSVGElement('<svg><path/></svg>')).toBeNull();
  });

  it('never parses the string as HTML', () => {
    const el = createSVGElement('<svg xmlns="http://www.w3.org/2000/svg"><foreignObject><img src="x" onerror="1"/></foreignObject></svg>');

    // Parsed as XML: the <img> is an element in the SVG namespace, never an HTMLImageElement.
    const img = el.querySelector('img');
    expect(img instanceof HTMLImageElement).toBe(false);
  });
});
