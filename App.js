import React from "react";
import { Provider as PaperProvider } from 'react-native-paper';
import { Provider as ReduxProvider } from "react-redux";
import store from "./src/store";
import "./src/translations/i18n";
import Router from "./src/router";
import AppUpdatePrompt from "./src/components/AppUpdatePrompt/AppUpdatePrompt";

if (__DEV__) {
  // eslint-disable-next-line no-console
  import("./ReactotronConfig").then(() => console.log("Reactotron Configured"));
}

const App = () =>
{
  return (
      <ReduxProvider store={store}>
          <PaperProvider>
            <Router />
            {/* Offers newer APKs published on the server (self-update) */}
            <AppUpdatePrompt />
          </PaperProvider>
      </ReduxProvider>
  );
};

export default App;