import next from 'eslint-config-next/core-web-vitals';
import ts from 'eslint-config-next/typescript';

const config = [
  { ignores: ['.next/**', 'legacy/**', 'packages/**', 'node_modules/**', 'next-env.d.ts', '.data/**'] },
  ...next,
  ...ts,
  // set-state-in-effect: reading browser storage after mount (cart draft, currency, cookie notice) is the intended use
  { rules: { '@next/next/no-img-element': 'off', 'react/no-unescaped-entities': 'off', 'react-hooks/set-state-in-effect': 'off' } }
];
export default config;
