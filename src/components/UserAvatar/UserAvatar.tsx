/**
 * Round avatar: the photo when there is one, else the initials of the user name on a colour
 * derived from the name (replaces @muhzi/react-native-user-avatar, which relied on defaultProps,
 * ignored by React 19 on function components).
 */
import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

const COLORS = ['#24c38b', '#2f80ed', '#f2994a', '#9b51e0', '#eb5757', '#219653', '#56ccf2'];

export function initialsOf(name?: string | null): string {
  const words = (name ?? '').replace(/[@._-]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  const letters = words.length > 1 ? words[0][0] + words[1][0] : words[0].slice(0, 2);
  return letters.toUpperCase();
}

export function colorOf(name?: string | null): string {
  let hash = 0;
  for (const char of name ?? '') hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return COLORS[hash % COLORS.length];
}

export default function UserAvatar({ userName, src, size = 80 }: { userName?: string | null; src?: string | null; size?: number }) {
  const round = { width: size, height: size, borderRadius: size / 2 };
  if (src) return <Image source={{ uri: src }} style={round} />;
  return (
    <View style={[styles.center, round, { backgroundColor: colorOf(userName) }]}>
      <Text style={[styles.text, { fontSize: size * 0.38 }]}>{initialsOf(userName)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  text: { color: 'white', fontWeight: '700' },
});
