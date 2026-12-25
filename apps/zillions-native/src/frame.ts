import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { frameOf, type FrameSize } from './frame-size';

/** How much room a screen has now, read each time it is drawn. Every screen takes its width and columns from here. */
export function useFrame(): FrameSize & { left: number; right: number; height: number; /** how much larger the phone sets its text */ grow: number } {
  const { width, height, fontScale } = useWindowDimensions(); const i = useSafeAreaInsets();
  return { ...frameOf(width, i.left, i.right), left: i.left, right: i.right, height, grow: Math.max(1, fontScale || 1) };
}
