import { reactive, ref } from 'vue';
import http from '@/api/platform/http';

/** 测试参数（test_plan.json）里每个平台的字段，与后端 plan/store.py 的 EMPTY_PLATFORM 一致 */
export type PlanFieldKey = 'version' | 'install_type' | 'download_url' | 'target_machine' | 'shop' | 'agent';
export type PlatformPlan = Record<PlanFieldKey, string>;

export const PLAN_FIELDS: { key: PlanFieldKey; label: string; placeholder: string }[] = [
  { key: 'version', label: '版本', placeholder: '选择或输入版本，留空用用例默认' },
  { key: 'install_type', label: '安装类型', placeholder: '留空用用例默认' },
  { key: 'shop', label: '店铺', placeholder: '选择店铺' },
  { key: 'agent', label: 'Agent', placeholder: '选择 Agent' },
  { key: 'download_url', label: '下载地址', placeholder: '可选，留空则按平台及版本下载' },
  { key: 'target_machine', label: '目标机器', placeholder: '可选，留空则自动回归时选空闲机器' },
];

export const planFieldLabel = (key: string) => PLAN_FIELDS.find((f) => f.key === key)?.label || key;

export const emptyPlan = (): PlatformPlan => ({
  version: '',
  install_type: 'main',
  download_url: '',
  target_machine: '',
  shop: '',
  agent: '',
});

/** Agent 候选：选中的店铺有配置时用它，否则汇总该平台全部 Agent */
export function agentsOf(shops: Record<string, string[]> | undefined, shop?: string): string[] {
  const all = shops || {};
  if (shop && all[shop]) return all[shop];
  return [...new Set(Object.values(all).flat())];
}

/**
 * 测试参数的下拉数据：/plan/options（各平台店铺 → Agent）和 /env/versions（可选版本，最新的在前）。
 * 每个页面各建一份，版本按平台懒加载。
 */
export function usePlanOptions() {
  const shopOptions = ref<Record<string, Record<string, string[]>>>({});
  const env = ref('');
  const versions = reactive<Record<string, string[]>>({});
  const versionsLoading = reactive<Record<string, boolean>>({});

  async function loadOptions() {
    try {
      const { data } = await http.get('/plan/options');
      // 后端返回 {options, env}；兼容旧结构（直接返回映射）
      shopOptions.value = data.options ?? data ?? {};
      if (data.env) env.value = data.env;
    } catch {
      shopOptions.value = {};
    }
  }

  async function loadVersions(platform: string) {
    if (!platform) return;
    versionsLoading[platform] = true;
    try {
      const { data } = await http.get('/env/versions', { params: { platform } });
      versions[platform] = Array.isArray(data.versions) ? data.versions : [];
    } catch {
      // 拉取失败不阻断，仍可手填
      versions[platform] = [];
    } finally {
      versionsLoading[platform] = false;
    }
  }

  function ensureVersions(platform: string) {
    if (platform && !versions[platform] && !versionsLoading[platform]) loadVersions(platform);
  }

  const shopList = (platform: string) => Object.keys(shopOptions.value[platform] || {});
  const agentList = (platform: string, shop?: string) => agentsOf(shopOptions.value[platform], shop);
  const hasShopOptions = (platform: string) => shopList(platform).length > 0;
  const latestVersion = (platform: string) => versions[platform]?.[0] || '';

  return {
    shopOptions,
    env,
    versions,
    versionsLoading,
    loadOptions,
    loadVersions,
    ensureVersions,
    shopList,
    agentList,
    hasShopOptions,
    latestVersion,
  };
}

export type PlanOptions = ReturnType<typeof usePlanOptions>;
