import { useCallback, useRef, type ComponentRef, type Ref } from 'react';
import { ScrollView, type ScrollViewProps } from 'react-native';
import { stayAt } from './frame-size';

const SETTLE = 600;   // a fold draws a page a few times before its new height is known

/** A page that scrolls and keeps its place when the phone is folded or turned or the screen is shared: the words get another
 *  width, so the page gets another height, and the same words are at another height. A finger on the page always wins. */
export function StayScroll({ ref, ...p }: ScrollViewProps & { ref?: Ref<ComponentRef<typeof ScrollView>> }) {
  const view = useRef<ComponentRef<typeof ScrollView>>(null);
  const place = useRef({ y: 0, high: 0 });   // where the person last scrolled to, and how high the page was then
  const now = useRef({ wide: 0, high: 0, until: 0 });
  const both = useCallback((v: ComponentRef<typeof ScrollView> | null) => { view.current = v; if (typeof ref === 'function') ref(v); else if (ref) ref.current = v; }, [ref]);
  const back = () => { if (Date.now() < now.current.until && place.current.y > 0) view.current?.scrollTo({ y: stayAt(place.current, now.current.high), animated: false }); };
  const other = (wide: number) => { if (now.current.wide && wide !== now.current.wide) { now.current.until = Date.now() + SETTLE; setTimeout(back, 80); setTimeout(back, 300); } now.current.wide = wide; };
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" scrollEventThrottle={32} {...p} ref={both}
      onLayout={(e) => { other(e.nativeEvent.layout.width); p.onLayout?.(e); }}
      onContentSizeChange={(w, h) => { if (!place.current.high) place.current.high = h; now.current.high = h; back(); p.onContentSizeChange?.(w, h); }}
      onScrollBeginDrag={(e) => { now.current.until = 0; p.onScrollBeginDrag?.(e); }}
      onScroll={(e) => {
        const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
        other(layoutMeasurement.width);
        if (Date.now() >= now.current.until) place.current = { y: contentOffset.y, high: contentSize.height };
        p.onScroll?.(e);
      }} />
  );
}
/** For a list (FlatList `renderScrollComponent`). */
export const stay = (p: ScrollViewProps) => <StayScroll {...p} />;
