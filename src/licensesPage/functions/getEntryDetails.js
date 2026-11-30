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
 * Fields shown in the details of a license entry, in display order, with their i18n label keys.
 * The license-report placeholders (department, relatedTo, licensePeriod, material) carry no information and are not shown;
 * licenseFiles are shown separately.
 */
const DETAIL_FIELDS = Object.freeze([
  ['installedVersion', 'licensesFieldInstalledVersion'],
  ['definedVersion', 'licensesFieldDefinedVersion'],
  ['remoteVersion', 'licensesFieldRemoteVersion'],
  ['licenseType', 'licensesFieldLicenseType'],
  ['author', 'licensesFieldAuthor'],
  ['description', 'licensesFieldDescription'],
  ['homepage', 'licensesFieldHomepage'],
  ['repository', 'licensesFieldRepository'],
  ['link', 'licensesFieldLink'],
  ['bugs', 'licensesFieldBugs'],
  ['funding', 'licensesFieldFunding'],
  ['contributors', 'licensesFieldContributors'],
  ['maintainers', 'licensesFieldMaintainers'],
  ['keywords', 'licensesFieldKeywords'],
  ['dependencyType', 'licensesFieldDependencyType'],
  ['direct', 'licensesFieldDirect'],
  ['depth', 'licensesFieldDepth'],
  ['requiredBy', 'licensesFieldRequiredBy'],
  ['dependencies', 'licensesFieldDependencies'],
  ['optionalDependencies', 'licensesFieldOptionalDependencies'],
  ['peerDependencies', 'licensesFieldPeerDependencies'],
  ['engines', 'licensesFieldEngines'],
  ['deprecated', 'licensesFieldDeprecated'],
  ['copyright', 'licensesFieldCopyright'],
  ['designer', 'licensesFieldDesigner'],
  ['designerUrl', 'licensesFieldDesignerUrl'],
  ['manufacturer', 'licensesFieldManufacturer'],
  ['licenseDescription', 'licensesFieldLicenseDescription'],
  ['licenseUrl', 'licensesFieldLicenseUrl'],
  ['styles', 'licensesFieldStyles'],
  ['axes', 'licensesFieldAxes'],
  ['glyphs', 'licensesFieldGlyphs'],
  ['source', 'licensesFieldSource'],
  ['modifications', 'licensesFieldModifications'],
  ['resolved', 'licensesFieldResolved'],
  ['integrity', 'licensesFieldIntegrity'],
  ['sha256', 'licensesFieldSha256'],
  ['paths', 'licensesFieldPaths'],
  ['licenseFilesSource', 'licensesFieldLicenseFilesSource']
]);

/**
 * Returns the URL to link a value to: only http(s) URLs, "git+https://…" without the "git+" prefix.
 * @param {string} value - Field value.
 * @return {string|null} URL or null when the value is not a web URL.
 */
export const getSafeUrl = value => {
  const match = /^(?:git\+)?(https?:\/\/[^\s()]+)/i.exec(String(value || '').trim());

  if (!match) {
    return null;
  }

  try {
    const url = new URL(match[1].replace(/\.git$/, ''));

    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
};

/**
 * Lists the non-empty details of a license entry.
 * Every value is either a string ('text') or an object of name/value pairs ('pairs').
 * @param {Object} entry - License entry.
 * @return {Array<{ key: string, label: string, kind: 'text'|'pairs', value: string|Array<[string, string]> }>} Details.
 */
const getEntryDetails = entry => {
  const details = [];

  for (const [key, label] of DETAIL_FIELDS) {
    const value = entry?.[key];

    if (key === 'link' && value === entry?.repository) {
      continue;
    }

    if (value && typeof value === 'object') {
      const pairs = Object.entries(value).map(([name, pairValue]) => [name, String(pairValue)]);

      if (pairs.length > 0) {
        details.push({ key, label, kind: 'pairs', value: pairs });
      }

      continue;
    }

    if (value === undefined || value === null || value === '' || value === 'n/a') {
      continue;
    }

    details.push({ key, label, kind: 'text', value: String(value) });
  }

  return details;
};

export default getEntryDetails;
