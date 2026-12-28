import { webSites } from './shared/webSites';
import { defineConfig } from 'wxt';

const icons = {
  16: 'icons/16.png',
  24: 'icons/24.png',
  32: 'icons/32.png',
  48: 'icons/48.png',
  128: 'icons/128.png',
};

export default defineConfig({
  hooks: {
    'build:manifestGenerated'(wxt, manifest) {
      if (wxt.config.mode !== 'guest') return;
      const script = manifest.content_scripts?.find((s) =>
        s.js?.includes('content-scripts/lab.js'),
      );
      if (!script) throw new Error('채팅 스크립트 없음');
      script.matches = Object.values(webSites).flatMap((url) => [url, `${url}?*`]);
    },
  },
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: '모종(mojong)',
    icons,
    permissions: ['storage'],
    action: { default_title: '모종 열기', default_icon: icons },
  },
});
