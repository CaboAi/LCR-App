import React, { useState } from 'react';
import { View } from 'react-native';
import { Theme } from '@astryxdesign/core/theme';
import { neutralTheme } from '@astryxdesign/theme-neutral/built';
import { Button } from '@astryxdesign/core/Button';
import { TextInput } from '@astryxdesign/core/TextInput';
import { Card } from '@astryxdesign/core/Card';

export default function Index() {
  const [count, setCount] = useState(0);
  return (
    <Theme theme={neutralTheme}>
      <View style={{ padding: 32, maxWidth: 640 }}>
        <h1>LCR Astryx compatibility test</h1>
        <Card><div style={{padding: 20}}><h2>Find a home</h2><TextInput label="Search location" placeholder="Cabo San Lucas"/><Button label="Search" clickAction={() => setCount(x => x + 1)} /><p data-testid="count">Searches: {count}</p></div></Card>
      </View>
    </Theme>
  );
}
