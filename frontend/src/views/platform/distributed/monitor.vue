<template>
  <div class="page">
    <!-- 吸附页头：名称、状态、进度 + 操作 -->
    <div class="sticky-head">
      <div class="sh-main">
        <div class="sh-title">
          <span class="sh-name" :title="info.name || taskId">{{ info.name || taskId }}</span>
          <a-tag :color="statusColor(info.status)" class="m-0">{{ info.status ? statusText(info.status) : '…' }}</a-tag>
        </div>
        <div class="sh-sub">
          <a-progress :percent="info.progress || 0" :status="progressStatus" size="small" class="sh-progress" />
          <span class="muted small">
            {{ targetMachine }}<template v-if="info.platform"> · {{ platformName(info.platform) }}</template>
            · 耗时 {{ durationText }}
          </span>
        </div>
      </div>
      <a-space wrap>
        <a-popconfirm title="停止该任务？将终止执行机上的任务进程。" :disabled="!active" @confirm="view?.stopTask()">
          <a-button danger :disabled="!active" :loading="view?.stopping"><StopOutlined />停止</a-button>
        </a-popconfirm>
        <a-dropdown-button type="primary" :disabled="!isFinished" @click="goReport">
          <FileTextOutlined />查看报告
          <template #overlay>
            <a-menu @click="onReportMenu">
              <a-menu-item key="quick">在本页快速查看结果</a-menu-item>
              <a-menu-item key="html">HTML 报告（新窗口）</a-menu-item>
            </a-menu>
          </template>
        </a-dropdown-button>
        <a-dropdown trigger="click">
          <a-button :loading="view?.downloadingVideo"><DownloadOutlined />下载 <DownOutlined /></a-button>
          <template #overlay>
            <a-menu @click="onDownload">
              <a-menu-item key="log" :disabled="!view?.logLines?.length">日志（.log）</a-menu-item>
              <a-menu-item key="video" :disabled="!isFinished">录屏（.mp4）</a-menu-item>
            </a-menu>
          </template>
        </a-dropdown>
        <a-button @click="backToList"><RollbackOutlined />返回任务记录</a-button>
      </a-space>
    </div>

    <a-card class="theme-card">
      <template #title><span class="sec-title tint-blue"><FileSearchOutlined />任务信息与实时日志</span></template>
      <RemoteTaskView ref="view" :task-id="taskId" :show-actions="false" :log-height="LOG_HEIGHT" @info="onInfo" />
    </a-card>
  </div>
</template>

<script lang="ts" setup>
  defineOptions({ name: 'DistributedMonitor' });
  import { ref, computed } from 'vue';
  import { useRouter, useRoute } from 'vue-router';
  import {
    FileSearchOutlined,
    FileTextOutlined,
    StopOutlined,
    DownloadOutlined,
    DownOutlined,
    RollbackOutlined,
  } from '@ant-design/icons-vue';
  import http from '@/api/platform/http';
  import RemoteTaskView from '@/components/platform/RemoteTaskView.vue';
  import { platformName, fmtDuration, statusText, statusColor } from '../settings/common';

  // 页头吸附后日志区占满视口：页头 56 + 标签栏 + 吸附页头 + 卡头 + 日志工具栏约 330px
  const LOG_HEIGHT = 'max(360px, calc(100vh - 330px))';

  const router = useRouter();
  const route = useRoute();
  const taskId = route.params.id as string;

  const view = ref<InstanceType<typeof RemoteTaskView> | null>(null);
  const info = ref<Record<string, any>>({ status: 'pending', progress: 0 });

  function onInfo(v: Record<string, any>) {
    info.value = v;
  }

  // task_1724582400_10_0_0_20 → 10.0.0.20
  const targetMachine = computed(() => {
    const parts = taskId.split('_');
    return parts.length >= 6 ? parts.slice(2, 6).join('.') : '未知';
  });
  const active = computed(() => ['pending', 'running'].includes(info.value.status || ''));
  const isFinished = computed(() => ['success', 'failed', 'stopped'].includes(info.value.status || ''));
  const progressStatus = computed(() => {
    if (info.value.status === 'success') return 'success';
    if (info.value.status === 'failed') return 'exception';
    if (info.value.status === 'running') return 'active';
    return 'normal';
  });
  const durationText = computed(() => {
    const s = info.value.started_at;
    if (!s) return '-';
    const end = info.value.finished_at || Date.now() / 1000;
    return fmtDuration(Math.max(0, Math.floor(end - s)));
  });

  function goReport() {
    router.push({ path: '/test/report', query: { task: taskId } });
  }

  function onReportMenu({ key }: { key: string | number }) {
    if (key === 'quick') view.value?.viewResult();
    else if (key === 'html') window.open(`${http.defaults.baseURL}/tasks/${taskId}/report`, '_blank');
  }

  function onDownload({ key }: { key: string | number }) {
    if (key === 'log') view.value?.downloadLog();
    else if (key === 'video') view.value?.handleDownloadVideo();
  }

  function backToList() {
    router.push({ path: '/test/monitor', query: { mode: 'remote', focus: taskId } });
  }
</script>

<style lang="less" scoped>
  @import '../settings/layout.less';

  .page {
    padding: 16px;
  }

  .sticky-head {
    display: flex;
    position: sticky;
    z-index: 10;
    top: 0;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px 24px;
    margin-bottom: 16px;
    padding: 12px 16px;
    border: 1px solid var(--border-color);
    border-radius: 8px;
    background: var(--bg-card);
    box-shadow: 0 4px 16px rgba(var(--fg-rgb), 0.06);
  }

  .sh-main {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 4px;
    min-width: 280px;
  }

  .sh-title {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  .sh-name {
    overflow: hidden;
    color: var(--text-primary);
    font-size: 18px;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .sh-sub {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 16px;
  }

  .sh-progress {
    width: 240px;
    margin: 0;
  }

  .muted {
    color: var(--text-muted);
  }
</style>
