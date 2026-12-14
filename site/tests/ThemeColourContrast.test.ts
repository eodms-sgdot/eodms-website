import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Button, IconButton, Link, PaginationItem, ThemeProvider, ToggleButton } from '@mui/material';
import { getContrastRatio } from '@mui/material/styles';
import { appDesign, darkMode, lightMode } from '../src/theme.ts';

test('theme text and interactive colours contrast with their surfaces', () => {
  for (const [mode, theme, hover, border, focus] of [
    ['light', lightMode, appDesign.lightHover, appDesign.lightBorder, appDesign.lightFocus],
    ['dark', darkMode, appDesign.darkHover, appDesign.darkBorder, darkMode.palette.primary.main],
  ] as const) {
    const { primary, text, background, error } = theme.palette;
    for (const [name, foreground, surface, minimum] of [
      ['primary button', primary.contrastText, primary.main, 4.5],
      ['hovered primary button', primary.contrastText, primary.dark, 4.5],
      ['text', text.primary, background.paper, 4.5],
      ['secondary text', text.secondary, background.paper, 4.5],
      ['hovered control text', text.primary, hover, 4.5],
      ['selected control text', primary.main, background.paper, 4.5],
      ['selected control on hover', primary.main, hover, 4.5],
      ['control border', border, background.paper, 3],
      ['focus indicator', focus, background.paper, 3],
      ['focus on hover', focus, hover, 3],
      ['destructive icon', error.main, background.paper, 3],
    ] as const) {
      const ratio = getContrastRatio(foreground, surface);
      assert.ok(ratio >= minimum, `${mode} ${name}: ${ratio}:1 is below ${minimum}:1`);
    }
  }
  assert.ok(getContrastRatio(lightMode.palette.error.main, '#ffffff') >= 4.5);
});

test('shared theme gives common buttons 40px minimum targets', () => {
  for (const component of [Button, IconButton, ToggleButton, PaginationItem]) {
    const markup = renderToStaticMarkup(createElement(ThemeProvider, { theme: lightMode },
      createElement(component, { 'aria-label': 'test', value: 'test' })));
    assert.match(markup, /min-height:40px/);
    if (component !== Button) assert.match(markup, /min-width:40px/);
  }
});

test('shared theme gives links a consistent text size even with a caption variant', () => {
  for (const variant of ['body2', 'caption'] as const) {
    const markup = renderToStaticMarkup(createElement(ThemeProvider, { theme: lightMode },
      createElement(Link, { href: '#', variant }, 'Details')));
    const styles = markup.match(/MuiTypography-root-MuiLink-root\{([^}]*)\}/)?.[1];
    assert.ok(styles, `missing link styles for ${variant}`);
    const sizes = [...styles.matchAll(/font-size:([^;]+);/g)];
    assert.equal(sizes.at(-1)?.[1], '1rem');
  }
});
