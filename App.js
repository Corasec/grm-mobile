import React from "react";
import { Provider as PaperProvider } from 'react-native-paper';
import { Provider as ReduxProvider } from "react-redux";
import store from "./src/store";
import "./src/translations/i18n";
import Router from "./src/router";
import AppUpdatePrompt from "./src/components/AppUpdatePrompt/AppUpdatePrompt";
import { applyFontScaleLimit } from "./src/utils/fontScale";
import CrashScreen, { installCrashHandler } from "./src/components/CrashScreen/CrashScreen";

installCrashHandler();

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
      <ReduxProvider store={store}>
          <PaperProvider>
            <Router />
            {/* Offers newer APKs published on the server (self-update) */}
            <AppUpdatePrompt />
          </PaperProvider>
      </ReduxProvider>
    </CrashScreen>
  );
};

export default App;