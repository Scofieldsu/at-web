<template>
  <a-popover v-if="fault.items.length" v-model:open="open" trigger="click" placement="bottomRight">
    <template #content>
      <div class="fault-pop">
        <div class="fault-pop__head">以下模拟正在生效，会影响这台机器上的测试</div>
        <div v-for="item in fault.items" :key="item.key" class="fault-pop__row" @click="go(item.path)">
          <span class="fault-pop__dot"></span>
          <span class="fault-pop__label">{{ item.label }}</span>
          <span class="fault-pop__detail" :title="item.detail">{{ item.detail }}</span>
          <RightOutlined class="fault-pop__go" />
        </div>
      </div>
    </template>
    <span class="fault-chip" :title="fault.items.map((i) => i.label).join('、')">
      <span class="fault-chip__dot"></span>
      故障注入中 · {{ fault.items.length }}
    </span>
  </a-popover>
</template>

<script lang="ts" setup>
  import { onMounted, onUnmounted, ref } from 'vue';
  import { useRouter } from 'vue-router';
  import { RightOutlined } from '@ant-design/icons-vue';
  import { useFaultStatusStore } from '@/store/modules/faultStatus';

  const fault = useFaultStatusStore();
  const router = useRouter();
  const open = ref(false);

  function go(path: string) {
    open.value = false;
    router.push(path);
  }

  onMounted(fault.start);
  onUnmounted(fault.stop);
</script>

<style lang="less" scoped>
  .fault-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 24px;
    margin-right: 8px;
    padding: 0 10px;
    border: 1px solid rgba(var(--hue-orange-rgb), 0.35);
    border-radius: 12px;
    background: rgba(var(--hue-orange-rgb), 0.12);
    color: var(--hue-orange-text);
    font-size: 12px;
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;

    &:hover {
      background: rgba(var(--hue-orange-rgb), 0.2);
    }
  }

  .fault-chip__dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--hue-orange);
    animation: fault-pulse 1.6s ease-in-out infinite;
  }

  @keyframes fault-pulse {
    0%,
    100% {
      opacity: 1;
    }

    50% {
      opacity: 0.35;
    }
  }

  .fault-pop {
    display: flex;
    flex-direction: column;
    gap: 2px;
    width: 320px;
  }

  .fault-pop__head {
    margin-bottom: 6px;
    color: var(--text-secondary);
    font-size: 12px;
  }

  .fault-pop__row {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px;
    border-radius: 6px;
    cursor: pointer;

    &:hover {
      background: rgba(var(--fg-rgb), 0.05);
    }
  }

  .fault-pop__dot {
    flex: none;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--hue-orange);
  }

  .fault-pop__label {
    flex: none;
    color: var(--text-primary);
    font-weight: 600;
  }

  .fault-pop__detail {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    color: var(--text-secondary);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .fault-pop__go {
    flex: none;
    color: var(--text-muted);
    font-size: 11px;
  }
</style>
