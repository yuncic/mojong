import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: { permissions: ['storage'], action: { default_title: '모종 열기' } },
});
