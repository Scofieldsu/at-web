import { onBeforeUnmount, onMounted, ref } from 'vue';
import http from '@/api/platform/http';

/**
 * 抓包代理状态（/proxy/status）：是否在跑、已安装的 WS 报文规则数。
 * 挂载期间按 pollMs 轮询；running 为 null 表示接口失败、状态未知。
 */
export function useProxyStatus(pollMs = 15000) {
  const running = ref<boolean | null>(null);
  const rulesCount = ref(0);
  let timer: number | undefined;

  async function refresh() {
    try {
      const { data } = await http.get('/proxy/status');
      running.value = !!data?.running;
      rulesCount.value = data?.running ? Number(data.rules_count || 0) : 0;
    } catch {
      running.value = null;
      rulesCount.value = 0;
    }
  }

  onMounted(() => {
    refresh();
    timer = window.setInterval(refresh, pollMs);
  });
  onBeforeUnmount(() => window.clearInterval(timer));

  return { running, rulesCount, refresh };
}
