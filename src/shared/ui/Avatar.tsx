import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { initials } from '../lib/format';
import { avatarPalette, colors } from '../theme/tokens';

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

export function Avatar({
  name,
  uri,
  size = 48,
}: {
  name?: string | null;
  /** Photo de profil réelle (expo-image) — initiales en fallback. */
  uri?: string | null;
  size?: number;
}) {
  const [failed, setFailed] = useState(false);
  const text = initials(name);
  const bg = avatarPalette[hash(name ?? text) % avatarPalette.length];

  if (uri && !failed) {
    return (
      <Image
        accessibilityLabel={name ? `Avatar de ${name}` : 'Avatar'}
        source={{ uri }}
        style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg }}
        contentFit="cover"
        transition={150}
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={name ? `Avatar de ${name}` : 'Avatar'}
      style={[
        styles.circle,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: bg },
      ]}
    >
      <AppText style={{ color: colors.white, fontWeight: '800', fontSize: size * 0.36 }}>
        {text}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center' },
});
