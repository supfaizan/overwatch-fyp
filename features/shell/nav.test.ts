import { existsSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SETTINGS_PAGES } from './nav';

describe('SETTINGS_PAGES', () => {
  it('lists every settings page there is', () => {
    const settings = new URL('../../app/(platform)/(app)/(shell)/settings/', import.meta.url);
    const pages = readdirSync(settings, { withFileTypes: true }).filter((entry) => {
      return entry.isDirectory() && existsSync(new URL(`${entry.name}/page.tsx`, settings));
    }).map((entry) => {
      return `/settings/${entry.name}`;
    });

    expect(
      SETTINGS_PAGES.map((page) => {
        return page.href;
      }).toSorted(),
    ).toEqual(pages.toSorted());
  });
});
