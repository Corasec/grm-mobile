import React from "react";
import { Provider as PaperProvider } from 'react-native-paper';
import { SafeAreaProvider, initialWindowMetrics } from "react-native-safe-area-context";
import { Provider as ReduxProvider } from "react-redux";
import store from "./src/store";
import "./src/translations/i18n";
import Router from "./src/router";
import { paperTheme } from "./src/utils/paperTheme";
import AppUpdatePrompt from "./src/components/AppUpdatePrompt/AppUpdatePrompt";
import { applyFontScaleLimit } from "./src/utils/fontScale";
import CrashScreen, { installCrashHandler } from "./src/components/CrashScreen/CrashScreen";
import { startActivityLog } from "./src/utils/activityWatchers";

installCrashHandler();
// Activity log of the test versions (Profile > Journal de l'appli); nothing in the published one
startActivityLog();

// The phone's font size still applies, up to a limit, so screens keep fitting
// (field report 2026-12-04: "Next" out of reach with a large font).
applyFontScaleLimit();

if (__DEV__) {
  // eslint-disable-next-line no-console
  import("./ReactotronConfig").then(() => console.log("Reactotron Configured"));
}

const App = () =>
{
  return (
    <CrashScreen>
      {/* One safe-area provider for the whole app: components above the navigator (training banner)
          read the status bar height from it too. */}
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <ReduxProvider store={store}>
            <PaperProvider theme={paperTheme}>
              <Router />
              {/* Offers newer APKs published on the server (self-update) */}
              <AppUpdatePrompt />
            </PaperProvider>
        </ReduxProvider>
      </SafeAreaProvider>
    </CrashScreen>
  );
};

export default App;