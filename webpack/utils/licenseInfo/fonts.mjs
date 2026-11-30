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
 * Fonts shipped with the extension and the Safari container app. Everything else in their license entries
 * (version, copyright, designer, license, axes) is read from the font files: the first file gives the
 * metadata, so a file with the complete name table comes first (the web subsets carry a stripped one).
 */
const FONTS = Object.freeze([
  Object.freeze({
    name: 'Montserrat',
    release: '',
    repository: 'https://github.com/JulietaUla/Montserrat',
    usedBy: 'Browser extension (options page, install page, notifications) and Safari container app (macOS)',
    source: 'Web subsets (latin, v25) from Google Fonts; TrueType files from the Montserrat release',
    modifications: '',
    files: Object.freeze([
      '2FAS - Two factor authentication/macOS (App)/Fonts/Montserrat-Regular.ttf',
      '2FAS - Two factor authentication/macOS (App)/Fonts/Montserrat-Bold.ttf',
      'src/fonts/montserrat-v25-latin-regular.woff2',
      'src/fonts/montserrat-v25-latin-600.woff2',
      'src/fonts/montserrat-v25-latin-700.woff2'
    ]),
    licenseFile: 'src/fonts/OFL-Montserrat.txt'
  })
]);

export default FONTS;
