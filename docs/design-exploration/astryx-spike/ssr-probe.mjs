import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { View } from 'react-native-web';
import { Theme } from '@astryxdesign/core/theme';
import { neutralTheme } from '@astryxdesign/theme-neutral/built';
import { Button } from '@astryxdesign/core/Button';
import { TextInput } from '@astryxdesign/core/TextInput';
import { Card } from '@astryxdesign/core/Card';

const e = React.createElement;
const html = renderToString(
  e(Theme, { theme: neutralTheme },
    e(View, { style: { padding: 32 } },
      e(Card, null,
        e(TextInput, { label: 'Search location', placeholder: 'Cabo San Lucas' }),
        e(Button, { label: 'Search' }),
      ),
    ),
  ),
);

assert.match(html, /data-astryx-theme="neutral"/);
assert.match(html, /class="[^"]*astryx-card/);
assert.match(html, /<input\b/);
assert.match(html, /<button\b/);
assert.match(html, /Search location/);
assert.match(html, /Cabo San Lucas/);
console.log(JSON.stringify({ status: 'pass', htmlLength: html.length, theme: 'neutral', input: true, button: true, label: true }));
