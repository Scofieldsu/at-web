<template>
  <a-card v-if="taskId" class="monitor-card theme-card">
    <template #title>
      <div class="card-header">
        <span>任务 <code>{{ taskId.slice(0, 8) }}…</code></span>
        <a-tag :color="statusColor(status)">{{ status ? statusText(status) : '…' }}</a-tag>
        <span v-if="name" class="task-name" :title="name">{{ name }}</span>
      </div>
    </template>

    <!-- 步骤进度 -->
    <div v-if="steps.length" class="steps">
      <div v-for="(s, i) in steps" :key="i" class="step">
        <a-tag :color="statusColor(s.status)" class="step-tag">{{ statusText(s.status) }}</a-tag>
        <span class="step-name">{{ s.name }}</span>
      </div>
    </div>

    <!-- 错误信息 -->
    <pre v-if="error" class="logs error">{{ error }}</pre>

    <!-- 结果摘要 -->
    <pre v-if="result" class="logs">{{ resultText }}</pre>

    <div v-if="!steps.length && !error && !result" class="empty">等待任务进度…</div>

    <!-- 服务端日志 -->
    <div class="server-log-section">
      <div class="log-header" @click="logExpanded = !logExpanded">
        <span class="log-title">📋 服务端日志 (app.log)</span>
        <a-tag class="log-line-count">{{ logLines }} 行</a-tag>
        <DownOutlined :class="{ rotated: logExpanded }" class="log-toggle" />
      </div>
      <div v-show="logExpanded" class="log-body-wrap">
        <LogViewer :text="logContent" height="360px" placeholder="等待日志…" />
      </div>
    </div>
  </a-card>
</template>

<script lang="ts" setup>
  import { ref, watch, onUnmounted, computed } from 'vue';
  import { DownOutlined } from '@ant-design/icons-vue';
  import http from '@/api/platform/http';
  import LogViewer from '@/views/platform/components/LogViewer.vue';
  import { statusText, statusColor } from '@/views/platform/settings/common';

  const props = defineProps({ taskId: String });
  const status = ref('');
  const name = ref('');
  const steps = ref<any[]>([]);
  const result = ref<any>(null);
  const error = ref('');

  // 服务端日志
  const logContent = ref('');
  const logLines = ref(0);
  const logExpanded = ref(true);

  let timer: any = null;
  let logTimer: any = null;

  const resultText = computed(() => {
    if (result.value == null) return '';
    try {
      return typeof result.value === 'string' ? result.value : JSON.stringify(result.value, null, 2);
    } catch {
      return String(result.value);
    }
  });

  async function poll() {
    if (!props.taskId) return;
    try {
      const { data } = await http.get(`/tasks/${props.taskId}`);
      status.value = data.status;
      name.value = data.name || '';
      steps.value = data.steps || [];
      result.value = data.result ?? null;
      error.value = data.error || '';
      if (data.status === 'success' || data.status === 'failed') stop();
    } catch {
      /* 忽略轮询错误 */
    }
  }

  async function pollAppLog() {
    if (!props.taskId) return;
    try {
      const { data } = await http.get(`/cases/live-log/${props.taskId}`, {
        params: { tail: 200 },
        responseType: 'text',
      });
      const text = typeof data === 'string' ? data : JSON.stringify(data);
      logContent.value = text;
      logLines.value = text ? text.split('\n').length : 0;
    } catch {
      /* 忽略日志轮询错误 */
    }
  }

  function stop() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    if (logTimer) {
      clearInterval(logTimer);
      logTimer = null;
    }
  }

  watch(
    () => props.taskId,
    (id) => {
      stop();
      steps.value = [];
      result.value = null;
      error.value = '';
      status.value = '';
      name.value = '';
      logContent.value = '';
      logLines.value = 0;
      logExpanded.value = true;
      if (id) {
        poll();
        pollAppLog();
        timer = setInterval(poll, 2000);
        logTimer = setInterval(pollAppLog, 3000);
      }
    },
    { immediate: true },
  );

  onUnmounted(stop);
</script>

<style scoped>
.monitor-card {
  margin-top: 16px;
  border: 1px solid var(--border-color);
  background: var(--bg-card-alt);
  color: var(--text-primary);
}
.card-header {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.card-header code {
  color: var(--accent);
  font-size: 13px;
}
.task-name {
  overflow: hidden;
  margin-left: auto;
  color: var(--text-muted);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.steps {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 10px;
}
.step {
  display: flex;
  align-items: center;
  gap: 8px;
}
.step-tag {
  min-width: 64px;
  text-align: center;
}
.step-name {
  color: var(--text-secondary);
  font-size: 13px;
}
.logs {
  max-height: 360px;
  margin: 0 0 8px;
  padding: 12px;
  overflow: auto;
  border: 1px solid var(--border-color);
  border-radius: 6px;
  background: var(--bg-card);
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.6;
  white-space: pre-wrap;
}
.logs.error {
  border-color: rgba(var(--hue-red-rgb), 0.35);
  background: rgba(var(--hue-red-rgb), 0.06);
  color: var(--hue-red-text);
}
.empty {
  color: var(--text-muted);
  font-size: 13px;
}
.server-log-section {
  margin-top: 16px;
  padding-top: 8px;
  border-top: 1px solid var(--border-color);
}
.log-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 0;
  cursor: pointer;
  user-select: none;
}
.log-title {
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 600;
}
.log-line-count {
  font-size: 11px;
}
.log-toggle {
  margin-left: auto;
  transition: transform 0.2s ease;
  color: var(--text-muted);
  font-size: 14px;
}
.log-toggle.rotated {
  transform: rotate(-180deg);
}
.log-body-wrap {
  margin-top: 4px;
}
</style>
