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

import createLicenseItem from './createLicenseItem.js';
import { matchesLicenseFilters, summarizeLicenses } from './licenseGroups.js';

const GROUP_TILES = Object.freeze([
  ['extension', 'licensesSummaryExtension'],
  ['development', 'licensesSummaryDevelopment'],
  ['fonts', 'licensesSummaryFonts']
]);

/**
 * Creates a summary tile button.
 * @param {number} count - Number shown in the tile.
 * @param {string} label - Tile label.
 * @return {HTMLButtonElement} Tile.
 */
const createTile = (count, label) => {
  const tile = document.createElement('button');
  const strong = document.createElement('strong');
  const span = document.createElement('span');

  tile.type = 'button';
  tile.className = 'twofas-licenses-summary-tile';
  strong.textContent = String(count);
  span.textContent = label;
  tile.appendChild(strong);
  tile.appendChild(span);

  return tile;
};

/**
 * Renders the open source license list into a container: a summary of the list (tiles that filter by group),
 * a search box and the expandable entries. Every entry is created once; filtering only hides entries.
 * @param {HTMLElement} container - Element to render into (its content is replaced).
 * @param {Object} options - Options.
 * @param {Object[]} options.entries - License entries (open-source-licenses.json).
 * @param {Function} options.getMessage - i18n lookup.
 * @return {void}
 */
const renderLicensesList = (container, { entries, getMessage }) => {
  const list = Array.isArray(entries) ? entries : [];
  const summary = summarizeLicenses(list);
  const state = { group: null, query: '' };

  const summarySection = document.createElement('section');
  const totalTile = createTile(summary.total, getMessage('licensesSummaryTotal'));
  const groupTiles = GROUP_TILES.map(([group, label]) => {
    const tile = createTile(summary.groups[group], getMessage(label));
    tile.dataset.group = group;
    return tile;
  });

  const toolbar = document.createElement('div');
  const search = document.createElement('input');
  const count = document.createElement('p');
  const clear = document.createElement('button');
  const empty = document.createElement('p');
  const listElement = document.createElement('ul');
  const items = list.map(entry => ({ entry, element: createLicenseItem(entry, getMessage) }));

  summarySection.className = 'twofas-licenses-summary';
  summarySection.setAttribute('aria-label', getMessage('licensesSummaryLabel'));
  summarySection.appendChild(totalTile);
  groupTiles.forEach(tile => summarySection.appendChild(tile));

  toolbar.className = 'twofas-licenses-toolbar';
  search.type = 'search';
  search.className = 'twofas-licenses-search';
  search.placeholder = getMessage('licensesSearchPlaceholder');
  search.setAttribute('aria-label', getMessage('licensesSearchPlaceholder'));
  search.spellcheck = false;
  search.autocomplete = 'off';
  count.className = 'twofas-licenses-count';
  count.setAttribute('aria-live', 'polite');
  clear.type = 'button';
  clear.className = 'twofas-licenses-clear';
  clear.textContent = getMessage('licensesClearFilters');
  toolbar.appendChild(search);
  toolbar.appendChild(count);
  toolbar.appendChild(clear);

  empty.className = 'twofas-licenses-empty';
  empty.textContent = getMessage('licensesNoResults');
  listElement.className = 'twofas-licenses-list';
  items.forEach(({ element }) => listElement.appendChild(element));

  /**
   * Applies the current filters to the entries, the tiles and the toolbar.
   * @return {void}
   */
  const update = () => {
    let shown = 0;

    for (const { entry, element } of items) {
      const visible = matchesLicenseFilters(entry, state);
      element.hidden = !visible;
      shown += visible ? 1 : 0;
    }

    totalTile.classList.toggle('active', state.group === null);

    for (const tile of groupTiles) {
      const active = tile.dataset.group === state.group;
      tile.classList.toggle('active', active);
      tile.setAttribute('aria-pressed', String(active));
    }

    count.textContent = getMessage('licensesShowing').replace('COUNT', String(shown)).replace('TOTAL', String(summary.total));
    clear.hidden = state.group === null && state.query === '';
    empty.hidden = shown > 0;
    listElement.hidden = shown === 0;
  };

  /**
   * Clears the search and the group filter.
   * @return {void}
   */
  const clearFilters = () => {
    state.group = null;
    state.query = '';
    search.value = '';
    update();
  };

  totalTile.addEventListener('click', clearFilters);
  clear.addEventListener('click', clearFilters);

  for (const tile of groupTiles) {
    tile.addEventListener('click', () => {
      state.group = state.group === tile.dataset.group ? null : tile.dataset.group;
      update();
    });
  }

  search.addEventListener('input', () => {
    state.query = search.value;
    update();
  });

  container.replaceChildren(summarySection, toolbar, empty, listElement);
  update();
};

export default renderLicensesList;
