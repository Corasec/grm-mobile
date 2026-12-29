import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { colors } from '../../utils/colors';

/**
 * Label above an outlined text field. The floating label of react-native-paper 4 is drawn badly
 * with the new architecture of React Native (cut at the top, crossed by the outline).
 */
export default function FieldLabel({ children }: { children: React.ReactNode }) {
  return <Text style={styles.label}>{children}</Text>;
}

const styles = StyleSheet.create({
  label: {
    fontSize: 13,
    color: colors.secondary,
    marginLeft: 4,
    marginBottom: 2,
    marginTop: 6,
  },
});
