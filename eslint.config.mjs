import next from 'eslint-config-next/core-web-vitals';
import ts from 'eslint-config-next/typescript';

const config = [
  { ignores: ['.next/**', 'legacy/**', 'packages/**', 'node_modules/**', 'next-env.d.ts', '.data/**'] },
  ...next,
  ...ts,
  { rules: { '@next/next/no-img-element': 'off', 'react/no-unescaped-entities': 'off' } }
];
export default config;
