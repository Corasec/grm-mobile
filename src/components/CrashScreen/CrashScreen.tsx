/**
 * Instead of closing, the app shows what went wrong (render errors and fatal JS errors), so that a
 * committee can send a screenshot, then go back. The data on the phone are not touched.
 */
import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { version } from '../../../package.json';

type State = { error: Error | null };
let showError: ((error: Error) => void) | null = null;

/** Fatal JS errors outside rendering (e.g. in a button handler) are shown too instead of closing the app. */
export function installCrashHandler() {
  const ErrorUtils = (global as any).ErrorUtils;
  if (!ErrorUtils?.setGlobalHandler) return;
  const previous = ErrorUtils.getGlobalHandler?.();
  ErrorUtils.setGlobalHandler((error: Error, isFatal?: boolean) => {
    if (isFatal && showError) {
      showError(error instanceof Error ? error : new Error(String(error)));
      return;
    }
    previous?.(error, isFatal);
  });
}

export default class CrashScreen extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidMount() {
    showError = (error) => this.setState({ error });
  }

  componentWillUnmount() {
    showError = null;
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const stack = (error.stack ?? '').split('\n').slice(0, 12).join('\n');
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Une erreur est survenue / An error occurred</Text>
        <Text style={styles.hint}>
          Faites une capture de cet écran et envoyez-la à l'équipe MGP. Vos données restent sur le téléphone.
        </Text>
        <ScrollView style={styles.box}>
          <Text selectable style={styles.code}>
            v{version}
            {'\n'}
            {error.name}: {error.message}
            {'\n\n'}
            {stack}
          </Text>
        </ScrollView>
        <TouchableOpacity style={styles.button} onPress={() => this.setState({ error: null })}>
          <Text style={styles.buttonText}>Revenir / Back</Text>
        </TouchableOpacity>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'white', padding: 24, paddingTop: 64 },
  title: { fontSize: 18, fontWeight: '700', color: '#ef6a78', marginBottom: 8 },
  hint: { fontSize: 14, color: '#333', marginBottom: 12 },
  box: { flex: 1, backgroundColor: '#f4f4f4', borderRadius: 8, padding: 10 },
  code: { fontSize: 11, color: '#222', fontFamily: 'monospace' },
  button: { marginTop: 16, backgroundColor: '#24c38b', borderRadius: 10, padding: 14, alignItems: 'center' },
  buttonText: { color: 'white', fontWeight: '700', fontSize: 16 },
});
