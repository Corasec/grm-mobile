import { useState } from 'react';
import { version } from '../../../../package.json';
import {
  Keyboard,
  Text,
  View,
  TouchableWithoutFeedback,
  KeyboardAvoidingView,
  ScrollView,
  Platform,
} from 'react-native';
import { ActivityIndicator, Button, TextInput } from 'react-native-paper';
import FieldLabel from '../../../components/FieldLabel/FieldLabel';
import { useDispatch } from 'react-redux';
import { Controller, useForm } from 'react-hook-form';
import { login } from '../../../store/ducks/authentication.duck';
import EADLLogo from '../../../../assets/eadl-logo.svg';
import styles from './Login.style';
import MESSAGES from '../../../utils/formErrorMessages';
import { emailRegex } from '../../../utils/formUtils';
import {
  canLogInOnThisPhone,
  LOCAL_DATA_OWNER_ID_KEY,
  LOCAL_DATA_OWNER_KEY,
  mustPurgeLocalData,
  normalizeAccount,
} from '../../../utils/session';
import { getData, hasUnsentLocalChanges, purgeLocalData, storeData } from '../../../utils/storageManager';
import { fetchAuthCredentials } from '../../../services/authService';
import { i18n } from "../../../translations/i18n";
import { colors } from '../../../utils/colors';
import { DB_VERSION } from "../../../services/shared/SyncService";

const theme = {
  roundness: 12,
  colors: {
    ...colors,
    background: 'white',
    placeholder: '#dedede',
    text: '#707070',
  },
};

function Login()
{
  const dispatch = useDispatch();
  const [loading, setLoading] = useState(false);
  const [isPasswordSecure, setIsPasswordSecure] = useState(true);
  const [responseError, setResponseError] = useState();

  const onLoginPress = async (data) =>
  {
    setResponseError(null);
    setLoading(true);

    // Unsent data belongs to the account that created it: another account must not send it
    const owner = await getData(LOCAL_DATA_OWNER_KEY);
    if (owner && normalizeAccount(owner) !== normalizeAccount(data?.email)) {
      const hasUnsentData = await hasUnsentLocalChanges();
      if (!canLogInOnThisPhone(owner, data?.email, hasUnsentData)) {
        setResponseError(i18n.t('unsent_data_of_other_account', { account: owner }));
        setLoading(false);
        return;
      }
    }

    const response = await fetchAuthCredentials({ username: data?.email, password: data?.password })
        
    if (response.error) {
      setResponseError(response.error);
      setLoading(false);
      return;
    }

    // Shared phone: erase the data of the previous account before the first sync of this one
    const ownerId = await getData(LOCAL_DATA_OWNER_ID_KEY);
    if (mustPurgeLocalData(ownerId, owner, response.user_id, data?.email, await hasUnsentLocalChanges())) {
      try {
        await purgeLocalData();
      } catch (error) {
        console.error(error);
        setResponseError(i18n.t('local_data_purge_failed'));
        setLoading(false);
        return;
      }
    }

    await storeData(LOCAL_DATA_OWNER_KEY, normalizeAccount(data?.email));
    await storeData(LOCAL_DATA_OWNER_ID_KEY, response.user_id);
    setLoading(false);
    dispatch(login(
      response,
    ));
  };

  const { control, handleSubmit, errors } = useForm({
    criteriaMode: 'all',
  });

  return (
    // Android resizes the window for the keyboard (adjustResize, edge-to-edge): a keyboard-avoiding
    // view there moved the form a second time, out of sight. It is only used on iOS.
    <ScrollView
      keyboardShouldPersistTaps="handled"
      style={{
        backgroundColor: 'white',
        flex: 1,
        paddingBottom: 30,
        paddingHorizontal: 30,
      }}
      contentContainerStyle={{ flexGrow: 1 }}
    >
      <KeyboardAvoidingView style={styles.containerView} behavior={Platform.OS === 'ios' ? 'position' : undefined}>
        <View style={{ alignItems: 'center', justifyContent: 'center' }}>
          {/* <MapBg */}
          {/*  width={220} */}
          {/*  height={190} */}
          {/*  style={{ */}
          {/*    marginTop: -50, */}
          {/*  }} */}
          {/* /> */}
        </View>

        <View style={{ marginBottom: 50, marginTop: 70, alignItems: 'center' }}>
          <EADLLogo height={90} width={180} />
          <Text
            style={{
              marginBottom: 15,
              fontFamily: 'Poppins_400Regular',
              fontSize: 19,
              fontWeight: 'bold',
              fontStyle: 'normal',
              lineHeight: 23,
              letterSpacing: 0,
              textAlign: 'center',
              color: '#707070',
            }}
          >
            {i18n.t('welcome_login')}
          </Text>
        </View>
        <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
          <View style={styles.loginScreenContainer}>
            <KeyboardAvoidingView style={styles.containerView} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
              <View style={styles.formContainer}>
                <View style={{ marginBottom: 16 }}>
                  <FieldLabel>{i18n.t('email')}</FieldLabel>
                  <Controller
                    control={control}
                    render={({ onChange, onBlur, value }) => (
                      <TextInput
                        theme={theme}
                        autoCapitalize="none"
                        accessibilityLabel={i18n.t('email')}
                        mode="outlined"
                        style={styles.loginFormTextInput}
                        left={<TextInput.Icon icon="account" color="#24c38b" />}
                        onBlur={onBlur}
                        onChangeText={(value) => onChange(value)}
                        value={value}
                      />
                    )}
                    name="email"
                    rules={{
                      required: {
                        value: true,
                        message: MESSAGES.required,
                      },
                      pattern: {
                        value: emailRegex,
                        message: 'Please enter a valid email address',
                      },
                    }}
                    defaultValue=""
                  />
                  {errors.email && <Text style={styles.errorText}>{errors.email.message}</Text>}
                  <FieldLabel>{i18n.t('password')}</FieldLabel>
                  <Controller
                    control={control}
                    render={({ onChange, onBlur, value }) => (
                      <TextInput
                        theme={theme}
                        mode="outlined"
                        accessibilityLabel={i18n.t('password')}
                        style={styles.loginFormTextInput}
                        left={
                          <TextInput.Icon
                            onPress={() => setIsPasswordSecure(!isPasswordSecure)}
                            icon={isPasswordSecure ? 'eye-off-outline' : 'eye-outline'}
                            color="#24c38b"
                          />
                        }
                        value={value}
                        onBlur={onBlur}
                        onChangeText={onChange}
                        secureTextEntry={isPasswordSecure}
                      />
                    )}
                    name="password"
                    rules={{
                      required: {
                        value: true,
                        message: MESSAGES.required,
                      },
                      // No strength rule at login: the server checks the password (accounts created in the
                      // dashboard may use any password). The rule belongs to the password change screen.
                    }}
                    defaultValue=""
                  />
                  {errors.password && (
                    <Text style={styles.errorText}>{errors.password.message}</Text>
                  )}
                </View>

                {/* <TouchableOpacity style={styles.hintContainer}> */}
                {/*  <Text style={styles.textHint}>Forgo?</Text> */}
                {/* </TouchableOpacity> */}
              </View>
              {responseError && <Text style={styles.errorText}>{responseError}</Text>}
            </KeyboardAvoidingView>
            {loading ? (
              <ActivityIndicator size="large" color="#24c38b" />
            ) : (
              <Button
                theme={theme}
                style={[
                  styles.loginButton,
                  {
                    backgroundColor: errors ? '#24c38b' : '#dedede',
                  },
                ]}
                onPress={handleSubmit(onLoginPress)}
                textColor="white"
              >
                {i18n.t('connect')}
              </Button>
            )}
          </View>
        </TouchableWithoutFeedback>

      </KeyboardAvoidingView>
      <View style={{ marginTop: "auto" }}>
           <Text style={{ color: colors.secondary, fontSize: 12, textAlign: "center" }}>
              v {version} - {DB_VERSION}
           </Text>
      </View>
    </ScrollView>
  );
}

export default Login;
