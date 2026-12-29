import * as React from 'react';
import { View, Text, Dimensions, StyleSheet } from 'react-native';
import { colors } from '../../../../utils/colors';
import { IconButton } from 'react-native-paper';
const { width } = Dimensions.get('screen');
import { i18n } from '../../../../translations/i18n';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { useState, useEffect } from 'react';

const milliSecondToHHMMSS = (value) => {
  const milliSecond = Number(value / 1000);
  const hour = Math.floor(milliSecond / 3600);
  const minute = Math.floor((milliSecond % 3600) / 60);
  const second = Math.floor((milliSecond % 3600) % 60);

  const hrs = hour > 0 ? (hour < 10 ? `0${hour}:` : `${hour}:`) : '';
  const mins = minute > 0 ? (minute < 10 ? `0${minute}:` : `${minute}:`) : '00:';
  const scnds = second > 0 ? (second < 10 ? `0${second}` : second) : '00';
  return `${hrs}${mins}${scnds}`;
};

/**
 * Voice note of a step: record (full mode), play, pause, delete; playback mode for a note already
 * saved. expo-audio (expo-av is no longer maintained): the recorder and the player are released by
 * their hooks when the card closes.
 */
const RecordingCard = ({ onRecordingSaved, mode = 'full', initialURI }) => {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder, 250);
  const [recordingURI, setRecordingURI] = useState(mode === 'playback' && initialURI ? initialURI : null);
  const player = useAudioPlayer(recordingURI ? { uri: recordingURI } : null);
  const playerStatus = useAudioPlayerStatus(player);
  const [isRecording, setIsRecording] = useState(false);

  useEffect(() => {
    if (mode === 'playback' && initialURI) setRecordingURI(initialURI);
  }, [mode, initialURI]);

  // Back to the start once played to the end
  useEffect(() => {
    if (playerStatus.didJustFinish) {
      player.pause();
      player.seekTo(0).catch(() => undefined);
    }
  }, [playerStatus.didJustFinish]);

  const playing = !!playerStatus.playing;
  const duration = playerStatus.duration > 0 ? milliSecondToHHMMSS(playerStatus.duration * 1000) : '00:00';
  const current = isRecording
    ? milliSecondToHHMMSS(recorderState.durationMillis ?? 0)
    : playing
      ? milliSecondToHHMMSS((playerStatus.currentTime ?? 0) * 1000)
      : recordingURI
        ? duration
        : '00:00';

  const startRecording = async () => {
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) return;
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setRecordingURI(null);
      setIsRecording(true);
    } catch (err) {
      console.error('Failed to start recording', err);
    }
  };

  const stopRecording = async () => {
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
      const uri = recorder.uri;
      setIsRecording(false);
      setRecordingURI(uri);
      if (onRecordingSaved) onRecordingSaved(uri);
    } catch (err) {
      setIsRecording(false);
      console.error('Failed to stop recording', err);
    }
  };

  const playRecording = async () => {
    if (!recordingURI) return;
    try {
      if (playerStatus.duration > 0 && playerStatus.currentTime >= playerStatus.duration) await player.seekTo(0);
      player.play();
    } catch (err) {
      console.error('Failed to play recording', err);
    }
  };

  const pausePlayback = async () => {
    player.pause();
    await player.seekTo(0).catch(() => undefined);
  };

  const deleteRecording = async () => {
    player.pause();
    setRecordingURI(null);
    onRecordingSaved(null);
  };

  return (
    <View style={[styles.post]}>
      <View style={[styles.play, styles.alignCenter, { flexDirection: 'column' }]}>
        {mode === 'full' && isRecording && (
          <IconButton
            size={35}
            iconColor="#f80102"
            onPress={stopRecording}
            icon="record-circle-outline"
          />
        )}
        {mode === 'full' && !isRecording && !recordingURI && (
          <IconButton size={35} iconColor={colors.primary} icon="microphone" onPress={startRecording} />
        )}
        {recordingURI && !playing && (
          <IconButton size={35} iconColor={colors.primary} icon="play" onPress={playRecording} />
        )}
        {recordingURI && playing && (
          <IconButton size={35} iconColor={colors.primary} icon="pause" onPress={pausePlayback} />
        )}
      </View>
      <View style={[styles.alignCenter, { flexDirection: 'column', width: '70%' }]}>
        <Text style={styles.title}>{current}</Text>
        {mode === 'full' && isRecording && (
          <Text style={{ color: colors.primary }}>{i18n.t('recording_in_progress')}</Text>
        )}
        {playing && <Text style={{ color: colors.primary }}>{i18n.t('playing_in_progress')}</Text>}
      </View>
      {mode === 'full' && !isRecording && recordingURI && (
        <View style={[styles.remove, styles.alignCenter, { flexDirection: 'column' }]}>
          <IconButton size={30} iconColor="#f80102" onPress={deleteRecording} icon="close" />
        </View>
      )}
      <View />
    </View>
  );
};

export default RecordingCard;

const styles = StyleSheet.create({
  error: {
    backgroundColor: 'red',
    height: 50,
    color: 'white',
    textAlign: 'center',
  },
  play: {
    borderWidth: 0.5,
    borderColor: '#c0c0c0',
    width: '15%',
    color: colors.primary,
  },
  remove: {
    borderWidth: 0.5,
    borderColor: '#c0c0c0',
    width: '15%',
    color: colors.error,
  },
  title: {
    fontWeight: '500',
    color: 'black',
    fontSize: 17,
    justifyContent: 'center',
    alignItems: 'center',
  },
  btnText: {
    fontSize: 15,
    color: '#fff',
  },
  img: {
    height: 250,
    width: width - 5,
    borderRadius: 5,
  },
  alignCenter: {
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
  },
  posts: {
    display: 'flex',
    flexDirection: 'column',
  },
  post: {
    width: width - 45,
    borderWidth: 1,
    borderRadius: 8,
    borderColor: '#c0c0c0',
    display: 'flex',
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    height: 70,
    marginVertical: 10,
  },
  button: {
    borderColor: '#28BFFD',
    backgroundColor: '#28BFFD',
    height: 47,
    width: width - 25,
    borderWidth: 1,
    color: '#fff',
    fontSize: 16,
    borderRadius: 5,
  },
});
