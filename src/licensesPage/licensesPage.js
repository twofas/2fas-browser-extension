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

import browser from 'webextension-polyfill';
import i18n from '@partials/i18n.js';
import renderLicensesList from './functions/renderLicensesList.js';
import licenses from '../../open-source-licenses.json';

/**
 * Reads the extension version from the manifest.
 * @return {string} Version or an empty string.
 */
const getVersion = () => {
  try {
    return browser.runtime.getManifest().version;
  } catch {
    return '';
  }
};

/**
 * Returns a translated message, or the key when it is missing.
 * @param {string} key - Message key.
 * @return {string} Message.
 */
const getMessage = key => browser.i18n.getMessage(key) || key;

/**
 * Opens links of the page in new tabs on Safari, which ignores target="_blank" in extension pages.
 * Delegated, because the detail links are created when an entry is expanded.
 * @param {MouseEvent} e - Click event.
 * @return {void}
 */
const openSafariLink = e => {
  const link = e.target?.closest?.('a.twofas-new-tab-link');

  if (!link?.href) {
    return;
  }

  e.preventDefault();
  e.stopPropagation();
  browser.tabs.create({ url: link.href });
};

/**
 * Renders the open source licenses page.
 * @return {void}
 */
const init = () => {
  i18n();

  document.documentElement.lang = browser.i18n.getUILanguage?.() || 'en';
  document.title = getMessage('licensesPageTitle');
  document.querySelector('.js-twofas-licenses-description').textContent = getMessage('licensesPageDescription').replace('VERSION', getVersion());

  if (process.env.EXT_PLATFORM === 'Safari') {
    document.addEventListener('click', openSafariLink);
  }

  renderLicensesList(document.querySelector('.js-twofas-licenses-main'), { entries: licenses, getMessage });
};

init();
