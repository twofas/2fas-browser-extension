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

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Buffer } from 'node:buffer';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import buildFontEntries from './buildFontEntries.mjs';
import FONTS from './fonts.mjs';
import readFontInfo from './readFontInfo.mjs';

const PROJECT_ROOT = path.resolve(import.meta.dirname, '../../..');
const MONTSERRAT_WOFF2 = path.join(PROJECT_ROOT, 'src/fonts/montserrat-v25-latin-600.woff2');
const MONTSERRAT_TTF = path.join(PROJECT_ROOT, '2FAS - Two factor authentication/macOS (App)/Fonts/Montserrat-Regular.ttf');

let root;

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'license-fonts-'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('readFontInfo', () => {
  it('reads the names and metadata of a WOFF2 font', () => {
    const info = readFontInfo(readFileSync(MONTSERRAT_WOFF2));

    expect(info).toMatchObject({
      copyright: 'Copyright 2011 The Montserrat Project Authors (https://github.com/JulietaUla/Montserrat)',
      versionNumber: '7.222',
      designer: 'Julieta Ulanovsky',
      licenseUrl: 'http://scripts.sil.org/OFL',
      axes: ''
    });
    expect(info.licenseDescription).toContain('SIL Open Font License, Version 1.1');
  });

  it('reads a TrueType font', () => {
    const info = readFontInfo(readFileSync(MONTSERRAT_TTF));

    expect(info).toMatchObject({ family: 'Montserrat', subfamily: 'Regular', versionNumber: '8.000', axes: '' });
  });

  it('rejects files that are not fonts', () => {
    expect(() => readFontInfo(Buffer.from('not a font'))).toThrow('Unsupported font format');
  });
});

describe('fonts.mjs', () => {
  it('lists every font file the extension and the Safari container app ship', () => {
    const listed = new Set(FONTS.flatMap(font => font.files));
    const shipped = readdirSync(path.join(PROJECT_ROOT, 'src/fonts'))
      .filter(name => /\.(woff2?|ttf|otf)$/i.test(name))
      .map(name => `src/fonts/${name}`);

    for (const file of [...listed]) {
      expect(existsSync(path.join(PROJECT_ROOT, file)), file).toBe(true);
    }

    for (const file of shipped) {
      expect(listed.has(file), file).toBe(true);
    }
  });

  it('ships the license text of every font', () => {
    for (const font of FONTS) {
      expect(readFileSync(path.join(PROJECT_ROOT, font.licenseFile), 'utf8')).toContain('SIL OPEN FONT LICENSE Version 1.1');
    }
  });
});

describe('buildFontEntries', () => {
  const font = Object.freeze({
    name: 'Montserrat',
    release: '8.000',
    repository: 'https://github.com/JulietaUla/Montserrat',
    usedBy: 'Options page',
    source: 'release',
    modifications: 'subset',
    files: ['fonts/montserrat.ttf', 'fonts/absent.woff2'],
    licenseFile: 'fonts/OFL.txt'
  });
  const rootPackage = { name: 'project', version: '1.0.0' };

  beforeEach(() => {
    mkdirSync(path.join(root, 'fonts'));
    copyFileSync(MONTSERRAT_TTF, path.join(root, 'fonts/montserrat.ttf'));
    writeFileSync(path.join(root, 'fonts/OFL.txt'), 'OFL text\r\n');
  });

  it('builds an entry with the license-report fields, the font metadata and the license text', async () => {
    const fetchFn = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ tag_name: 'v9.000' }) }));
    const { entries, missing, reused } = await buildFontEntries({ rootDir: root, rootPackage, previous: new Map(), offline: false, fetchFn, fonts: [font] });

    expect(fetchFn.mock.calls[0][0]).toBe('https://api.github.com/repos/JulietaUla/Montserrat/releases/latest');
    expect(missing).toEqual(['fonts/absent.woff2 (font Montserrat)']);
    expect(reused).toBe(0);
    expect(entries).toHaveLength(1);
    expect(Object.keys(entries[0]).slice(0, 11)).toEqual(['department', 'relatedTo', 'name', 'licensePeriod', 'material', 'licenseType', 'link', 'remoteVersion', 'installedVersion', 'definedVersion', 'author']);
    expect(entries[0]).toMatchObject({
      name: 'Montserrat (font)',
      licenseType: 'OFL-1.1',
      link: 'https://github.com/JulietaUla/Montserrat',
      remoteVersion: '9.000',
      installedVersion: '8.000',
      definedVersion: '8.000',
      author: 'Julieta Ulanovsky',
      dependencyType: 'font',
      requiredBy: { 'project@1.0.0': 'Options page' },
      modifications: 'subset',
      paths: 'fonts/montserrat.ttf',
      licenseFilesSource: 'fonts/OFL.txt',
      licenseFiles: { 'OFL.txt': 'OFL text\n' }
    });
    expect(entries[0].sha256['fonts/montserrat.ttf']).toMatch(/^[0-9a-f]{64}$/);
    expect(Object.values(entries[0]).some(Array.isArray)).toBe(false);
  });

  it('reuses the remote version of an unchanged font and stays offline', async () => {
    const fetchFn = vi.fn();
    const previous = new Map([['Montserrat (font)@8.000', { remoteVersion: '9.000' }]]);
    const { entries, reused } = await buildFontEntries({ rootDir: root, rootPackage, previous, offline: false, fetchFn, fonts: [font] });
    const offline = await buildFontEntries({ rootDir: root, rootPackage, previous: new Map(), offline: true, fetchFn, fonts: [font] });

    expect(fetchFn).not.toHaveBeenCalled();
    expect(reused).toBe(1);
    expect(entries[0].remoteVersion).toBe('9.000');
    expect(offline.entries[0].remoteVersion).toBe('n/a');
  });
});
