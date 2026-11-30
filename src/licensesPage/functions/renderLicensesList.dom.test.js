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

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import renderLicensesList from './renderLicensesList.js';

const getMessage = key => key;

const ENTRIES = Object.freeze([
  {
    name: 'qrcode',
    installedVersion: '1.5.4',
    definedVersion: '^1.5.3',
    licenseType: 'MIT',
    dependencyType: 'dependencies',
    repository: 'git://github.com/soldair/node-qrcode.git',
    homepage: 'https://github.com/soldair/node-qrcode',
    direct: true,
    requiredBy: { 'root@1.0.0': '^1.5.3' },
    licenseFiles: { license: 'The MIT License\n\nCopyright (c) 2012 Ryan Day <script>x</script>' }
  },
  { name: 'eslint', installedVersion: '10.15.0', licenseType: 'MIT', dependencyType: 'devDependencies', licenseFiles: { LICENSE: 'MIT' } },
  { name: 'winreg', installedVersion: '0.0.12', licenseType: 'BSD', dependencyType: 'devDependencies', licenseFiles: {} },
  { name: 'Montserrat (font)', installedVersion: '8.000', licenseType: 'OFL-1.1', dependencyType: 'font', licenseFiles: { 'OFL-Montserrat.txt': 'SIL OPEN FONT LICENSE' } }
]);

let container;

/**
 * Returns the names of the visible entries.
 * @return {string[]} Entry names.
 */
const listedNames = () => {
  return [...container.querySelectorAll('.twofas-licenses-item')]
    .filter(item => !item.hidden)
    .map(item => item.querySelector('.twofas-licenses-item-name').textContent);
};

/**
 * Finds a summary tile by its label.
 * @param {string} label - Tile label.
 * @return {HTMLButtonElement} Tile.
 */
const tile = label => {
  return [...container.querySelectorAll('.twofas-licenses-summary-tile')].find(button => button.querySelector('span').textContent === label);
};

/**
 * Finds the header button of an entry.
 * @param {string} name - Entry name.
 * @return {HTMLButtonElement} Header button.
 */
const itemHeader = name => {
  return container.querySelector(`.twofas-licenses-item-name[title="${name}"]`).closest('button');
};

/**
 * Types into the search box.
 * @param {string} value - Search phrase.
 * @return {void}
 */
const search = value => {
  const input = container.querySelector('input[type="search"]');
  input.value = value;
  input.dispatchEvent(new Event('input'));
};

beforeEach(() => {
  container = document.createElement('main');
  document.body.appendChild(container);
  renderLicensesList(container, { entries: ENTRIES, getMessage });
});

afterEach(() => {
  container.remove();
});

describe('renderLicensesList', () => {
  it('summarizes the list', () => {
    expect(tile('licensesSummaryTotal').querySelector('strong').textContent).toBe('4');
    expect(tile('licensesSummaryExtension').querySelector('strong').textContent).toBe('1');
    expect(tile('licensesSummaryDevelopment').querySelector('strong').textContent).toBe('2');
    expect(tile('licensesSummaryFonts').querySelector('strong').textContent).toBe('1');
    expect(listedNames()).toEqual(['qrcode', 'eslint', 'winreg', 'Montserrat (font)']);
    expect(container.querySelector('.twofas-licenses-clear').hidden).toBe(true);
  });

  it('filters by group and search, and clears the filters', () => {
    tile('licensesSummaryDevelopment').click();
    expect(listedNames()).toEqual(['eslint', 'winreg']);
    expect(tile('licensesSummaryDevelopment').getAttribute('aria-pressed')).toBe('true');

    container.querySelector('.twofas-licenses-clear').click();
    expect(listedNames()).toEqual(['qrcode', 'eslint', 'winreg', 'Montserrat (font)']);

    search('montserrat');
    expect(listedNames()).toEqual(['Montserrat (font)']);

    search('nothing-matches');
    expect(listedNames()).toEqual([]);
    expect(container.querySelector('.twofas-licenses-empty').hidden).toBe(false);

    tile('licensesSummaryTotal').click();
    expect(container.querySelector('input[type="search"]').value).toBe('');
    expect(listedNames()).toHaveLength(4);
  });

  it('expands an entry to its details and full license texts, as text only', () => {
    expect(container.querySelector('pre')).toBeNull();

    itemHeader('qrcode').click();

    const pre = container.querySelector('pre');
    expect(pre.textContent).toContain('Copyright (c) 2012 Ryan Day <script>x</script>');
    expect(container.querySelector('script')).toBeNull();
    expect(itemHeader('qrcode').getAttribute('aria-expanded')).toBe('true');
    expect([...container.querySelectorAll('dt')].map(dt => dt.textContent)).toContain('licensesFieldRequiredBy');
    expect(container.querySelector('a[href="https://github.com/soldair/node-qrcode"]').target).toBe('_blank');
    expect([...container.querySelectorAll('dd span')].map(span => span.textContent)).toContain('licensesYes');

    itemHeader('qrcode').click();
    expect(container.querySelector('pre')).toBeNull();
    expect(itemHeader('qrcode').getAttribute('aria-expanded')).toBe('false');
  });

  it('tells when an entry has no license text', () => {
    itemHeader('winreg').click();

    expect(container.querySelector('.twofas-licenses-item-no-file').textContent).toBe('licensesNoLicenseText');
  });
});
