import { ImageResponse } from 'next/og';
import { ogHandler } from '@almash/kit/seo';

// The share image, drawn from the page title in the Zillions colours.
export const GET = ogHandler({ ImageResponse, brand: 'Zillions', style: { background: '#0a0a0a', foreground: '#ffffff', accent: '#cc0000' }, logo: { file: 'zillions-logo-white.png', width: 302, height: 100 } });
