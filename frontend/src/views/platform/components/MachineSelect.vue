<template>
  <a-select
    :value="value || undefined"
    :loading="loading"
    :placeholder="placeholder"
    allow-clear
    show-search
    :filter-option="filter"
    class="machine-select"
    @update:value="(v: unknown) => emit('update:value', (v as string) || '')"
    @dropdown-visible-change="(open: boolean) => open && !machines.length && load(true)"
  >
    <a-select-option v-for="m in options" :key="m.ip" :value="m.ip" :label="`${m.name} ${m.ip}`">
      <span class="ms-dot" :class="m.online ? 'ok' : 'off'"></span>
      <span class="ms-name">{{ m.name }}</span>
      <span v-if="m.name !== m.ip" class="ms-ip">{{ m.ip }}</span>
      <span v-if="m.unknown" class="ms-ip">（未登记）</span>
    </a-select-option>
  </a-select>
</template>

<script lang="ts">
  import { getMachinesList } from '@/api/platform/distributed';
  import type { Machine } from '@/api/platform/distributed';

  // 同页多个实例（如测试参数每个平台一列）共用一次请求：/machines/list 会逐台探测在线状态，较重
  const TTL_MS = 30000;
  let cached: { at: number; list: Machine[] } | null = null;
  let pending: Promise<Machine[]> | null = null;

  function fetchMachines(force: boolean): Promise<Machine[]> {
    if (!force && cached && Date.now() - cached.at < TTL_MS) return Promise.resolve(cached.list);
    if (!pending) {
      pending = getMachinesList()
        .then(({ data }) => {
          const list = data?.data || [];
          cached = { at: Date.now(), list };
          return list;
        })
        .finally(() => {
          pending = null;
        });
    }
    return pending;
  }
</script>

<script lang="ts" setup>
  import { computed, onMounted, ref } from 'vue';
  import { isMachineOnline, machineName } from '@/api/platform/distributed';

  const props = withDefaults(defineProps<{ value?: string; placeholder?: string; onlineOnly?: boolean }>(), {
    value: '',
    placeholder: '选择机器',
    onlineOnly: false,
  });
  const emit = defineEmits<{ 'update:value': [value: string] }>();

  const machines = ref<Machine[]>([]);
  const loading = ref(false);

  const options = computed(() => {
    const list = machines.value
      .filter((m) => !props.onlineOnly || isMachineOnline(m))
      .map((m) => ({ ip: m.ip, name: machineName(m), online: isMachineOnline(m), unknown: false }));
    // 以前手填的地址不在机器列表里时也要能显示出来
    if (props.value && !list.some((m) => m.ip === props.value)) {
      list.unshift({ ip: props.value, name: props.value, online: false, unknown: true });
    }
    return list;
  });

  function filter(input: string, option: any) {
    return String(option?.label || '').toLowerCase().includes(input.toLowerCase());
  }

  async function load(force = false) {
    loading.value = true;
    try {
      machines.value = await fetchMachines(force);
    } catch {
      /* 拉不到机器列表时仍可显示当前值 */
    } finally {
      loading.value = false;
    }
  }

  onMounted(() => load());
  defineExpose({ reload: () => load(true) });
</script>

<style scoped>
  .machine-select :deep(input) {
    min-width: 0;
  }

  .ms-dot {
    display: inline-block;
    width: 6px;
    height: 6px;
    margin-right: 6px;
    border-radius: 50%;
    vertical-align: 1px;
    background: var(--text-muted);
  }

  .ms-dot.ok {
    background: var(--hue-green);
  }

  .ms-ip {
    margin-left: 6px;
    color: var(--text-muted);
    font-size: 12px;
  }
</style>
