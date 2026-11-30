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

import getEntryDetails, { getSafeUrl } from './getEntryDetails.js';
import { getLicenseGroup } from './licenseGroups.js';

export const GROUP_LABELS = Object.freeze({
  extension: 'licensesGroupExtension',
  development: 'licensesGroupDevelopment',
  fonts: 'licensesGroupFonts',
  other: 'licensesGroupOther'
});

let itemCounter = 0;

/**
 * Creates an element with a class name and text.
 * @param {string} tagName - Tag name.
 * @param {string} [className] - Class name.
 * @param {string} [text] - Text content.
 * @return {HTMLElement} Element.
 */
const createElement = (tagName, className, text) => {
  const element = document.createElement(tagName);

  if (className) {
    element.className = className;
  }

  if (text !== undefined) {
    element.textContent = text;
  }

  return element;
};

/**
 * Creates a text value, as a link when it is a web URL.
 * @param {string} value - Value to render.
 * @return {HTMLElement} Span or link.
 */
const createDetailText = value => {
  const url = getSafeUrl(value);

  if (!url) {
    return createElement('span', '', value);
  }

  const link = createElement('a', 'twofas-new-tab-link', value);
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.title = value;

  return link;
};

/**
 * Creates the expanded body of an entry: every detail and the full license texts.
 * @param {Object} entry - License entry.
 * @param {string} group - Entry group.
 * @param {Function} getMessage - i18n lookup.
 * @param {string} id - Body element id.
 * @return {HTMLElement} Body element.
 */
const createItemBody = (entry, group, getMessage, id) => {
  const body = createElement('div', 'twofas-licenses-item-body');
  const detailsList = createElement('dl', 'twofas-licenses-item-details');
  const files = createElement('div', 'twofas-licenses-item-files');
  const licenseFiles = Object.entries(entry.licenseFiles || {});

  body.id = id;

  for (const detail of getEntryDetails(entry)) {
    const row = createElement('div', 'twofas-licenses-item-detail');
    const value = createElement('dd');

    row.appendChild(createElement('dt', '', getMessage(detail.label)));

    if (detail.kind === 'pairs') {
      const list = createElement('ul');

      for (const [name, pairValue] of detail.value) {
        const item = createElement('li');
        item.appendChild(createElement('span', 'twofas-licenses-item-pair-name', name));
        item.appendChild(createDetailText(pairValue));
        list.appendChild(item);
      }

      value.appendChild(list);
    } else if (detail.key === 'direct') {
      value.appendChild(createDetailText(getMessage(detail.value === 'true' ? 'licensesYes' : 'licensesNo')));
    } else if (detail.key === 'dependencyType') {
      value.appendChild(createDetailText(getMessage(GROUP_LABELS[group])));
    } else {
      value.appendChild(createDetailText(detail.value));
    }

    row.appendChild(value);
    detailsList.appendChild(row);
  }

  if (licenseFiles.length === 0) {
    files.appendChild(createElement('p', 'twofas-licenses-item-no-file', getMessage('licensesNoLicenseText')));
  }

  for (const [fileName, text] of licenseFiles) {
    const section = createElement('section', 'twofas-licenses-item-file');
    section.appendChild(createElement('h3', '', fileName));
    section.appendChild(createElement('pre', '', text));
    files.appendChild(section);
  }

  body.appendChild(detailsList);
  body.appendChild(files);

  return body;
};

/**
 * Creates one entry of the open source license list: a summary row that expands to every detail and the full license texts.
 * The details are built on expand and dropped on collapse, so the closed list stays light.
 * @param {Object} entry - License entry.
 * @param {Function} getMessage - i18n lookup.
 * @return {HTMLLIElement} List item.
 */
const createLicenseItem = (entry, getMessage) => {
  const group = getLicenseGroup(entry);
  const bodyId = `twofas-licenses-item-${itemCounter += 1}`;
  const item = createElement('li', 'twofas-licenses-item');
  const header = createElement('button', 'twofas-licenses-item-header');
  const name = createElement('span', 'twofas-licenses-item-name', entry.name);
  const version = createElement('span', 'twofas-licenses-item-version', entry.installedVersion);
  const license = createElement('span', 'twofas-licenses-item-license', entry.licenseType);
  const chevron = createElement('span', 'twofas-licenses-item-chevron');
  let body = null;

  header.type = 'button';
  header.setAttribute('aria-expanded', 'false');
  header.setAttribute('aria-controls', bodyId);
  name.title = entry.name;
  version.title = entry.installedVersion;
  license.title = entry.licenseType;
  chevron.setAttribute('aria-hidden', 'true');

  header.appendChild(name);
  header.appendChild(version);
  header.appendChild(createElement('span', `twofas-licenses-item-group ${group}`, getMessage(GROUP_LABELS[group])));
  header.appendChild(license);
  header.appendChild(chevron);

  header.addEventListener('click', () => {
    if (body) {
      body.remove();
      body = null;
    } else {
      body = createItemBody(entry, group, getMessage, bodyId);
      item.appendChild(body);
    }

    item.classList.toggle('expanded', Boolean(body));
    header.setAttribute('aria-expanded', String(Boolean(body)));
  });

  item.appendChild(header);

  return item;
};

export default createLicenseItem;
