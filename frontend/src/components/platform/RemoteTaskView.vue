<template>
  <div v-if="taskId" class="remote-view">
    <!-- 任务概要 -->
    <a-descriptions :column="3" bordered size="small">
      <a-descriptions-item label="状态">
        <a-tag :color="statusColor(taskInfo.status)">{{ taskInfo.status ? statusText(taskInfo.status) : '…' }}</a-tag>
      </a-descriptions-item>
      <a-descriptions-item label="执行机器">{{ targetMachine }}</a-descriptions-item>
      <a-descriptions-item label="平台">{{ taskInfo.platform ? platformName(taskInfo.platform) : '-' }}</a-descriptions-item>
      <a-descriptions-item label="任务 ID"><code class="tid">{{ taskId }}</code></a-descriptions-item>
      <a-descriptions-item label="用例数">{{ taskInfo.cases?.length ?? '-' }}</a-descriptions-item>
      <a-descriptions-item label="退出码">{{ taskInfo.exit_code ?? '-' }}</a-descriptions-item>
      <a-descriptions-item label="开始时间">{{ fmtTime(taskInfo.started_at) }}</a-descriptions-item>
      <a-descriptions-item label="结束时间">{{ fmtTime(taskInfo.finished_at) }}</a-descriptions-item>
      <a-descriptions-item label="耗时">{{ durationText }}</a-descriptions-item>
      <a-descriptions-item label="进度" :span="3">
        <a-progress :percent="taskInfo.progress || 0" :status="progressStatus" size="small" />
      </a-descriptions-item>
    </a-descriptions>

    <a-alert
      v-if="errorText"
      type="error"
      show-icon
      :message="shortErr"
      :description="errorText.length > shortErr.length ? errorText : undefined"
    />

    <div v-if="showActions" class="ops">
      <a-button size="small" :disabled="!logLines.length" @click="downloadLog">下载日志</a-button>
      <a-button size="small" type="primary" :disabled="!isFinished" @click="viewResult">查看结果</a-button>
      <a-button size="small" :loading="downloadingVideo" :disabled="!isFinished" @click="handleDownloadVideo">
        下载录屏
      </a-button>
      <a-popconfirm title="停止该远程任务？将终止执行机上的任务进程。" :disabled="!active" @confirm="stopTask">
        <a-button size="small" danger :loading="stopping" :disabled="!active">
          {{ stopping ? '停止中…' : '停止任务' }}
        </a-button>
      </a-popconfirm>
    </div>

    <!-- 实时日志 -->
    <div>
      <LogViewer :text="logText" :height="logHeight" :auto-scroll="autoScroll" placeholder="暂无日志输出…">
        <template #extra>
          <a-checkbox v-model:checked="autoScroll">自动滚动</a-checkbox>
          <a-checkbox v-model:checked="autoPoll">自动刷新 (2s)</a-checkbox>
          <a-button size="small" :loading="loadingLog" @click="fetchLog(true)">刷新</a-button>
        </template>
      </LogViewer>
      <div class="log-foot">
        <span>已加载 {{ logLines.length }} / {{ logTotal }} 行</span>
        <span v-if="logFinished" class="text-success">（任务已结束）</span>
        <span v-if="logError" class="err-hint">{{ logError }}</span>
      </div>
    </div>

    <!-- 测试结果弹窗 -->
    <a-modal v-model:open="resultVisible" title="测试结果" width="80%" :footer="null">
      <template v-if="testResult">
        <a-descriptions bordered :column="3" size="small" class="mb-3">
          <a-descriptions-item label="总用例">{{ resultSummary.total }}</a-descriptions-item>
          <a-descriptions-item label="通过">
            <span class="text-success">{{ resultSummary.passed }}</span>
          </a-descriptions-item>
          <a-descriptions-item label="失败">
            <span class="text-danger">{{ resultSummary.failed }}</span>
          </a-descriptions-item>
          <a-descriptions-item label="错误">{{ resultSummary.error }}</a-descriptions-item>
          <a-descriptions-item label="跳过">{{ resultSummary.skipped }}</a-descriptions-item>
          <a-descriptions-item label="总耗时">{{ fmtDuration(testResult.duration || 0) }}</a-descriptions-item>
        </a-descriptions>
        <a-table
          :columns="resultColumns"
          :data-source="testResult.tests || []"
          :pagination="false"
          row-key="nodeid"
          size="small"
          bordered
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'outcome'">
              <a-tag :color="statusColor(record.outcome)">{{ statusText(record.outcome) }}</a-tag>
            </template>
            <template v-else-if="column.key === 'duration'">
              {{ (record.duration || 0).toFixed(2) }}s
            </template>
          </template>
        </a-table>
      </template>
    </a-modal>
  </div>
</template>

<script lang="ts" setup>
  defineOptions({ name: 'RemoteTaskView' });
  import { ref, computed, watch, onUnmounted } from 'vue';
  import { message } from 'ant-design-vue';
  import { getTaskStatus, getTaskLog, getTaskResult, downloadVideo } from '@/api/platform/distributed';
  import http from '@/api/platform/http';
  import LogViewer from '@/views/platform/components/LogViewer.vue';
  import { platformName, fmtTime, fmtDuration, statusText, statusColor } from '@/views/platform/settings/common';

  const props = withDefaults(
    defineProps<{
      taskId?: string;
      /** 日志区高度（CSS），任务详情页传 calc(100vh - Npx) */
      logHeight?: string;
      /** 下载 / 结果 / 停止按钮；页面自己有页头操作时传 false */
      showActions?: boolean;
    }>(),
    { taskId: '', logHeight: '460px', showActions: true },
  );

  const emit = defineEmits<{ info: [info: Record<string, any>] }>();

  // ── 状态 ─────────────────────────────────────────────
  const taskInfo = ref<any>({ status: 'pending', progress: 0 });
  const errorText = ref('');
  const logError = ref('');

  // ── 日志 ─────────────────────────────────────────────
  const logLines = ref<string[]>([]);
  const logOffset = ref(0);
  const logTotal = ref(0);
  const logFinished = ref(false);
  const loadingLog = ref(false);
  const autoScroll = ref(true);
  const autoPoll = ref(true);

  // ── 结果 / 录屏 / 停止 ──────────────────────────────
  const resultVisible = ref(false);
  const testResult = ref<any>(null);
  const downloadingVideo = ref(false);
  const stopping = ref(false);

  let timer: ReturnType<typeof setInterval> | null = null;

  const active = computed(() => ['pending', 'running'].includes(taskInfo.value.status || ''));
  const isFinished = computed(() => ['success', 'failed', 'stopped'].includes(taskInfo.value.status || ''));
  // task_1724582400_10_0_0_11 → 10.0.0.11
  const targetMachine = computed(() => {
    const parts = props.taskId.split('_');
    return parts.length >= 6 ? parts.slice(2, 6).join('.') : '未知';
  });
  const progressStatus = computed(() => {
    if (taskInfo.value.status === 'success') return 'success';
    if (taskInfo.value.status === 'failed') return 'exception';
    if (taskInfo.value.status === 'running') return 'active';
    return 'normal';
  });
  const shortErr = computed(() => (errorText.value || '').slice(0, 120));
  const durationText = computed(() => {
    const s = taskInfo.value.started_at;
    if (!s) return '-';
    const end = taskInfo.value.finished_at || Date.now() / 1000;
    return fmtDuration(Math.max(0, Math.floor(end - s)));
  });
  const logText = computed(() => logLines.value.join(''));

  const resultColumns = [
    { title: '用例', dataIndex: 'nodeid', key: 'nodeid', ellipsis: true },
    { title: '结果', key: 'outcome', width: 100 },
    { title: '耗时', key: 'duration', width: 100 },
  ];
  const resultSummary = computed(() => {
    const s = testResult.value?.summary || {};
    return {
      total: s.total ?? 0,
      passed: s.passed ?? 0,
      failed: s.failed ?? 0,
      error: s.error ?? 0,
      skipped: s.skipped ?? 0,
    };
  });

  // ── 拉取：状态 + 日志增量 ──────────────────────────────
  async function fetchStatus() {
    if (!props.taskId) return;
    try {
      const { data } = await getTaskStatus(props.taskId);
      taskInfo.value = data || {};
      errorText.value = data?.error || '';
      emit('info', taskInfo.value);
    } catch (e: any) {
      errorText.value = e?.response?.data?.error || e?.message || '获取任务状态失败';
    }
  }

  async function fetchLog(reset = false) {
    if (!props.taskId || loadingLog.value) return;
    loadingLog.value = true;
    logError.value = '';
    try {
      if (reset) {
        logLines.value = [];
        logOffset.value = 0;
        logTotal.value = 0;
      }
      const res = await getTaskLog(props.taskId, logOffset.value, 500);
      const { lines, offset, total, finished } = res.data;
      if (lines?.length) logLines.value.push(...lines);
      logOffset.value = offset;
      logTotal.value = total;
      logFinished.value = finished;
      // 后端只在「日志读完 + 任务终态」时返回 finished，此时停止轮询不会丢尾部
      if (finished) autoPoll.value = false;
    } catch (e: any) {
      logError.value = e?.response?.data?.error || e?.message || '拉取日志失败';
    } finally {
      loadingLog.value = false;
    }
  }

  function startPolling() {
    stopPolling();
    if (!autoPoll.value || !props.taskId) return;
    timer = setInterval(async () => {
      if (!autoPoll.value) return;
      await fetchStatus();
      await fetchLog();
    }, 2000);
  }

  function stopPolling() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  // ── 操作：下载日志 / 查看结果 / 下载录屏 / 停止 ─────────
  function downloadLog() {
    const blob = new Blob([logText.value], { type: 'text/plain;charset=utf-8' });
    triggerDownload(blob, `${props.taskId}.log`);
  }

  async function viewResult() {
    try {
      const res = await getTaskResult(props.taskId);
      testResult.value = res.data;
      resultVisible.value = true;
    } catch (e: any) {
      message.error(e?.response?.data?.error || '获取结果失败');
    }
  }

  async function handleDownloadVideo() {
    downloadingVideo.value = true;
    try {
      const res = await downloadVideo(props.taskId);
      triggerDownload(new Blob([res.data], { type: 'video/mp4' }), `${props.taskId}.mp4`);
      message.success('开始下载');
    } catch {
      message.error('下载失败，可能该任务未录屏');
    } finally {
      downloadingVideo.value = false;
    }
  }

  async function stopTask() {
    stopping.value = true;
    try {
      const { data } = await http.post(`/tasks/${props.taskId}/cancel`);
      if (data.success) {
        message.success('已发送停止指令');
        await fetchStatus();
        await fetchLog();
      } else {
        message.error(data.error || '停止失败');
      }
    } catch (e: any) {
      message.error(e?.response?.data?.error || '停止失败');
    } finally {
      stopping.value = false;
    }
  }

  function triggerDownload(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  // 任务 ID 变化：重置并立即拉取 + 启动轮询
  watch(
    () => props.taskId,
    (id) => {
      stopPolling();
      if (!id) return;
      taskInfo.value = { status: 'pending', progress: 0 };
      errorText.value = '';
      logLines.value = [];
      logOffset.value = 0;
      logTotal.value = 0;
      logFinished.value = false;
      logError.value = '';
      autoPoll.value = true;
      fetchStatus();
      fetchLog();
      startPolling();
    },
    { immediate: true },
  );

  watch(autoPoll, (on) => {
    if (on) startPolling();
    else stopPolling();
  });

  onUnmounted(stopPolling);

  defineExpose({
    active,
    isFinished,
    stopping,
    downloadingVideo,
    logLines,
    stopTask,
    downloadLog,
    viewResult,
    handleDownloadVideo,
    refresh: () => Promise.all([fetchStatus(), fetchLog()]),
  });
</script>

<style scoped>
.remote-view {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.tid {
  color: var(--accent);
  font-size: 12px;
  word-break: break-all;
}
.ops {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.log-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
  color: var(--text-secondary);
  font-size: 12px;
}
.err-hint {
  color: var(--hue-red-text);
  font-size: 12px;
}
.text-success {
  color: var(--hue-green-text);
}
.text-danger {
  color: var(--hue-red-text);
}
.mb-3 {
  margin-bottom: 12px;
}
</style>
