import { chatgpt } from './chatgpt';
import { gemini } from './gemini';
import { claude } from './claude';

import type { Site } from './dom';
import { webSites, webMembers, type WebMember } from '@/shared/webSites';

const sites: Record<WebMember, Site> = { A: chatgpt, B: gemini, C: claude };

export function siteFor(hostname: string): Site {
  for (const member of webMembers) {
    if (new URL(webSites[member]).hostname === hostname) return sites[member];
  }
  throw new Error('지원하지 않는 채팅 탭입니다.');
}
