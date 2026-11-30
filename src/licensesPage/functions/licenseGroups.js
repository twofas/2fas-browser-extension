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
 * License list groups, keyed by the entry's dependencyType.
 */
export const LICENSE_GROUPS = Object.freeze({
  dependencies: 'extension',
  devDependencies: 'development',
  font: 'fonts'
});

/**
 * Returns the group of a license entry.
 * @param {Object} entry - License entry.
 * @return {string} 'extension', 'development', 'fonts' or 'other'.
 */
export const getLicenseGroup = entry => {
  return LICENSE_GROUPS[entry?.dependencyType] || 'other';
};

/**
 * Counts the entries per group.
 * @param {Object[]} entries - License entries.
 * @return {{ total: number, groups: Object<string, number> }} Summary.
 */
export const summarizeLicenses = entries => {
  const groups = { extension: 0, development: 0, fonts: 0, other: 0 };

  for (const entry of entries) {
    groups[getLicenseGroup(entry)] += 1;
  }

  return { total: entries.length, groups };
};

/**
 * Tells whether an entry matches the group and every word of the search phrase
 * (name, version, description, author, license, keywords).
 * @param {Object} entry - License entry.
 * @param {Object} filters - Filters.
 * @param {string|null} filters.group - Group to show, or null for all.
 * @param {string} filters.query - Search phrase.
 * @return {boolean} Whether the entry matches.
 */
export const matchesLicenseFilters = (entry, { group, query }) => {
  if (group && getLicenseGroup(entry) !== group) {
    return false;
  }

  const words = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);

  if (words.length === 0) {
    return true;
  }

  const haystack = [entry.name, entry.installedVersion, entry.description, entry.author, entry.licenseType, entry.keywords]
    .filter(value => typeof value === 'string')
    .join(' ')
    .toLowerCase();

  return words.every(word => haystack.includes(word));
};

/**
 * Filters the entries by group and a search phrase, see matchesLicenseFilters.
 * @param {Object[]} entries - License entries.
 * @param {Object} filters - Filters.
 * @param {string|null} filters.group - Group to show, or null for all.
 * @param {string} filters.query - Search phrase.
 * @return {Object[]} Matching entries.
 */
export const filterLicenses = (entries, filters) => {
  return entries.filter(entry => matchesLicenseFilters(entry, filters));
};
