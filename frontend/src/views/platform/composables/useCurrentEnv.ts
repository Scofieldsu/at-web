import { computed, watch } from 'vue';
import { useEnvStore, useEnvStoreWithOut } from '@/store/modules/env';

type EnvName = 'dev' | 'prod';

const asEnv = (v?: string): EnvName | '' => (v === 'prod' ? 'prod' : v === 'dev' ? 'dev' : '');

/**
 * 当前运行环境（与左上角环境标识同源，后端按 env.json + local 覆盖层解析）。
 * onReady 在环境首次可用时调用一次，页面用它把环境切换的默认值对齐到当前环境。
 */
export function useCurrentEnv(onReady?: (env: EnvName) => void) {
  const envStore = useEnvStore();
  const env = computed(() => asEnv(envStore.getEnv));

  if (onReady) {
    const stop = watch(
      env,
      (v) => {
        if (!v) return;
        onReady(v);
        queueMicrotask(() => stop());
      },
      { immediate: true },
    );
  }
  if (!envStore.loaded) envStore.loadEnv();
  return env;
}

/** 等环境加载完再取当前环境；取不到时用 fallback（如接口里带的 current_env） */
export async function resolveCurrentEnv(fallback?: string): Promise<EnvName> {
  const envStore = useEnvStoreWithOut();
  if (!envStore.loaded) await envStore.loadEnv();
  return asEnv(envStore.getEnv) || asEnv(fallback) || 'dev';
}
