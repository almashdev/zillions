// The one UI set is the kit's (@almash/kit/native-app/ui). This file only binds the Zillions theme and keeps the names
// the screens already use. No component is written here.
import type { ReactNode } from 'react';
import { ThemeProvider as KitTheme } from '@almash/kit/native-app/theme';
import { Reveal, Skeleton as KitSkeleton } from '@almash/kit/native-app/ui';
import { zillionsTheme } from './theme';

export { Button, Card, Empty, Field, H1, H2, Note, P, Photo, Pressy, Reveal, Row, Screen, Sheet, success, Badge } from '@almash/kit/native-app/ui';
export { useTheme } from '@almash/kit/native-app/theme';
export const ThemeProvider = ({ children }: { children: ReactNode }) => <KitTheme theme={zillionsTheme}>{children}</KitTheme>;
export const Enter = ({ index, children }: { index: number; children: ReactNode }) => <Reveal i={index}>{children}</Reveal>;
export const Skeleton = ({ rows = 3 }: { rows?: number; height?: number }) => <KitSkeleton lines={rows} />;
