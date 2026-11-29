import { defineStore } from 'pinia';
import { store } from '@/store';

export interface ExternalLinkItem {
  id: string;
  title: string;
  url: string;
  icon: string;
  enabled: boolean;
}

interface ExternalState {
  links: ExternalLinkItem[];
  loaded: boolean;
}

/** 演示版外链存在本浏览器，key 与「系统配置 → 外链管理」页共用 */
export const EXTERNAL_LINKS_STORAGE_KEY = 'at_web_external_links';

export const SAMPLE_EXTERNAL_LINKS: ExternalLinkItem[] = [
  { id: '1', title: '缺陷跟踪平台', url: '/ext/defects', icon: 'ion:bug-outline', enabled: true },
  { id: '2', title: '文件存储', url: '/ext/files', icon: 'ion:folder-open-outline', enabled: true },
];

export function readStoredExternalLinks(): ExternalLinkItem[] {
  try {
    const raw = localStorage.getItem(EXTERNAL_LINKS_STORAGE_KEY);
    if (raw) return JSON.parse(raw) as ExternalLinkItem[];
  } catch (e) {
    console.warn('[external store] 外链配置解析失败，使用示例数据', e);
  }
  return SAMPLE_EXTERNAL_LINKS.map((item) => ({ ...item }));
}

// 相对地址（演示页 /ext/*）补成绝对 URL：dev 由 vite 代理转发到后端，prod 由后端同源直出
function absUrl(url: string): string {
  if (/^https?:\/\//i.test(url)) return url;
  return `${window.location.origin}${url.startsWith('/') ? '' : '/'}${url}`;
}

/** 外链直达（顶栏九宫格） */
export const useExternalStore = defineStore({
  id: 'app-external',
  state: (): ExternalState => ({
    links: [],
    loaded: false,
  }),
  getters: {
    getLinks(state): ExternalLinkItem[] {
      return state.links;
    },
  },
  actions: {
    loadLinks(force = false) {
      if (this.loaded && !force) return;
      this.links = readStoredExternalLinks()
        .filter((link) => link.enabled && link.title && link.url)
        .map((link) => ({ ...link, url: absUrl(link.url) }));
      this.loaded = true;
    },
  },
});

export function useExternalStoreWithOut() {
  return useExternalStore(store);
}
