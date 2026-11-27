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

import { describe, expect, it } from 'vitest';
import getEntryDetails, { getSafeUrl } from './getEntryDetails.js';
import { filterLicenses, getLicenseGroup, summarizeLicenses } from './licenseGroups.js';

const ENTRIES = Object.freeze([
  { name: 'qrcode', installedVersion: '1.5.4', licenseType: 'MIT', dependencyType: 'dependencies', description: 'QR code generator', author: 'Ryan Day', keywords: 'qr', licenseFiles: { license: 'MIT text' } },
  { name: 'eslint', installedVersion: '10.15.0', licenseType: 'MIT', dependencyType: 'devDependencies', description: 'Linter', author: 'Nicholas', keywords: 'lint', licenseFiles: { LICENSE: 'MIT text' } },
  { name: 'winreg', installedVersion: '0.0.12', licenseType: 'BSD', dependencyType: 'devDependencies', description: 'Registry', author: '', licenseFiles: {} },
  { name: 'Montserrat (font)', installedVersion: '8.000', licenseType: 'OFL-1.1', dependencyType: 'font', description: '', author: 'Julieta Ulanovsky', licenseFiles: { 'OFL-Montserrat.txt': 'OFL' } }
]);

describe('licenseGroups', () => {
  it('maps the dependency type to a group', () => {
    expect(ENTRIES.map(getLicenseGroup)).toEqual(['extension', 'development', 'development', 'fonts']);
    expect(getLicenseGroup({ dependencyType: 'peer' })).toBe('other');
  });

  it('counts the entries per group', () => {
    expect(summarizeLicenses(ENTRIES)).toEqual({
      total: 4,
      groups: { extension: 1, development: 2, fonts: 1, other: 0 }
    });
  });

  it('filters by group and every search word', () => {
    const names = filters => filterLicenses(ENTRIES, { group: null, query: '', ...filters }).map(entry => entry.name);

    expect(names({ group: 'development' })).toEqual(['eslint', 'winreg']);
    expect(names({ query: 'JULIETA' })).toEqual(['Montserrat (font)']);
    expect(names({ query: 'mit linter' })).toEqual(['eslint']);
    expect(names({ query: '1.5' })).toEqual(['qrcode']);
    expect(names({ group: 'fonts', query: 'mit' })).toEqual([]);
  });
});

describe('getEntryDetails', () => {
  it('lists the non-empty fields in display order, objects as pairs, without license-report placeholders', () => {
    const details = getEntryDetails({
      department: 'kessler',
      relatedTo: 'stuff',
      name: 'pkg',
      licensePeriod: 'perpetual',
      material: 'material',
      licenseType: 'MIT',
      link: 'git+https://github.com/o/pkg.git',
      remoteVersion: 'n/a',
      installedVersion: '1.0.0',
      definedVersion: '^1.0.0',
      author: '',
      direct: false,
      depth: 2,
      requiredBy: { 'root@1.0.0': '^1.0.0' },
      dependencies: {},
      repository: 'git+https://github.com/o/pkg.git',
      licenseFiles: { LICENSE: 'x' }
    });

    expect(details.map(detail => detail.key)).toEqual(['installedVersion', 'definedVersion', 'licenseType', 'repository', 'direct', 'depth', 'requiredBy']);
    expect(details.find(detail => detail.key === 'requiredBy')).toEqual({ key: 'requiredBy', label: 'licensesFieldRequiredBy', kind: 'pairs', value: [['root@1.0.0', '^1.0.0']] });
    expect(details.find(detail => detail.key === 'direct').value).toBe('false');
  });

  it('links only http(s) URLs', () => {
    expect(getSafeUrl('git+https://github.com/o/pkg.git')).toBe('https://github.com/o/pkg');
    expect(getSafeUrl('https://github.com/o/pkg.git (directory: packages/a)')).toBe('https://github.com/o/pkg');
    expect(getSafeUrl('http://scripts.sil.org/OFL')).toBe('http://scripts.sil.org/OFL');
    expect(getSafeUrl('javascript:alert(1)')).toBeNull();
    expect(getSafeUrl('git://github.com/o/pkg.git')).toBeNull();
    expect(getSafeUrl('MIT')).toBeNull();
  });
});
