import next from 'eslint-config-next';
import nextTs from 'eslint-config-next/typescript';

/** Next 16 起 `next lint` 已移除，改用 ESLint CLI（npm run lint）。 */
const config = [
  { ignores: ['**/.next/**', '**/node_modules/**', 'dist/**', '**/.data/**', 'design/**', 'design_update/**', 'next-env.d.ts'] },
  ...next,
  ...nextTs,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  {
    // 字型用 <link> 而不是 next/font：next/font 會在 build 時去抓 Google Fonts，
    // 使用者的 VM 若連不到就整個 build 失敗；<link> 連不到只會退回系統字型。
    files: ['app/layout.tsx'],
    rules: { '@next/next/no-page-custom-font': 'off' },
  },
];

export default config;
