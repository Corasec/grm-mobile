import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Image,
  Modal,
  PanResponder,
  Pressable,
  StatusBar,
  StyleSheet,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { i18n } from '../../translations/i18n';
import { clampOffset, clampScale, distance, DOUBLE_TAP_MS, DOUBLE_TAP_SCALE, MIN_SCALE } from './zoom';

/**
 * Full screen photo: pinch to enlarge (up to 5 times), one finger to move the enlarged photo,
 * double tap to enlarge or come back, cross or Android back button to close.
 * React Native gestures only (PanResponder, Animated): no extra native library.
 */
export default function ImageViewer({ uri, visible, onClose }: { uri: string | null; visible: boolean; onClose: () => void }) {
  const { width, height } = Dimensions.get('window');
  const scale = useRef(new Animated.Value(1)).current;
  const translateX = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(0)).current;
  // Current values (Animated.Value cannot be read synchronously)
  const state = useRef({ scale: 1, x: 0, y: 0 });
  const gesture = useRef({ startDistance: 0, startScale: 1, startX: 0, startY: 0, lastTap: 0, moved: false });
  const [zoomed, setZoomed] = useState(false);

  const apply = (next: { scale: number; x: number; y: number }, animated = false) => {
    const s = clampScale(next.scale);
    const x = clampOffset(next.x, s, width);
    const y = clampOffset(next.y, s, height);
    state.current = { scale: s, x, y };
    setZoomed(s > MIN_SCALE);
    if (animated) {
      Animated.parallel([
        Animated.spring(scale, { toValue: s, useNativeDriver: true }),
        Animated.spring(translateX, { toValue: x, useNativeDriver: true }),
        Animated.spring(translateY, { toValue: y, useNativeDriver: true }),
      ]).start();
    } else {
      scale.setValue(s);
      translateX.setValue(x);
      translateY.setValue(y);
    }
  };

  useEffect(() => {
    if (visible) apply({ scale: 1, x: 0, y: 0 });
  }, [visible, uri]);

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (event) => {
          const touches = event.nativeEvent.touches;
          gesture.current.moved = false;
          gesture.current.startScale = state.current.scale;
          gesture.current.startX = state.current.x;
          gesture.current.startY = state.current.y;
          gesture.current.startDistance = touches.length >= 2 ? distance(touches[0], touches[1]) : 0;
        },
        onPanResponderMove: (event, move) => {
          const touches = event.nativeEvent.touches;
          if (Math.abs(move.dx) > 4 || Math.abs(move.dy) > 4) gesture.current.moved = true;
          if (touches.length >= 2) {
            const current = distance(touches[0], touches[1]);
            if (!gesture.current.startDistance) {
              // Second finger put down during the move: the pinch starts now
              gesture.current.startDistance = current;
              gesture.current.startScale = state.current.scale;
              return;
            }
            gesture.current.moved = true;
            apply({ ...state.current, scale: (gesture.current.startScale * current) / gesture.current.startDistance });
          } else if (state.current.scale > MIN_SCALE) {
            apply({ ...state.current, x: gesture.current.startX + move.dx, y: gesture.current.startY + move.dy });
          }
        },
        onPanResponderRelease: () => {
          gesture.current.startDistance = 0;
          if (gesture.current.moved) return;
          const now = Date.now();
          if (now - gesture.current.lastTap < DOUBLE_TAP_MS) {
            gesture.current.lastTap = 0;
            apply(state.current.scale > MIN_SCALE ? { scale: 1, x: 0, y: 0 } : { scale: DOUBLE_TAP_SCALE, x: 0, y: 0 }, true);
          } else {
            gesture.current.lastTap = now;
          }
        },
        onPanResponderTerminationRequest: () => false,
      }),
    [width, height]
  );

  if (!uri) return null;
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <StatusBar barStyle="light-content" />
      <View style={styles.backdrop} {...responder.panHandlers} testID="image-viewer">
        <Animated.View
          style={{ width, height, transform: [{ translateX }, { translateY }, { scale }] }}
        >
          <Image source={{ uri }} style={{ width, height }} resizeMode="contain" />
        </Animated.View>
      </View>
      <Pressable
        onPress={onClose}
        style={styles.close}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel={i18n.t('close')}
        testID="image-viewer-close"
      >
        <MaterialCommunityIcons name="close" size={28} color="white" />
      </Pressable>
      {zoomed && (
        <Pressable
          onPress={() => apply({ scale: 1, x: 0, y: 0 }, true)}
          style={styles.reset}
          hitSlop={12}
          testID="image-viewer-reset"
        >
          <MaterialCommunityIcons name="fit-to-screen-outline" size={26} color="white" />
        </Pressable>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'black', alignItems: 'center', justifyContent: 'center' },
  close: {
    position: 'absolute',
    top: (StatusBar.currentHeight ?? 24) + 12,
    right: 16,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 22,
    padding: 8,
  },
  reset: {
    position: 'absolute',
    bottom: 32,
    alignSelf: 'center',
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 22,
    padding: 8,
  },
});
