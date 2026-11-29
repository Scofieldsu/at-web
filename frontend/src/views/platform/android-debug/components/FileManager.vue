<template>
  <div class="file-manager">
    <div class="fm-grid">
      <!-- 左侧：一键推送 + 上传 -->
      <div class="fm-col">
        <a-card size="small" class="theme-card">
          <template #title>
            <span class="sec-title tint-green"><CloudUploadOutlined />一键推送测试资产</span>
          </template>
          <a-alert
            message="发图片 / 发视频类用例依赖设备相册里有测试资产"
            description="推送图片到 /sdcard/Pictures/，视频到 /sdcard/DCIM/Camera/，并触发媒体扫描让相册识别（演示：内存记录，不落地真实设备）。"
            type="info"
            show-icon
            style="margin-bottom: 16px"
          />

          <a-button
            type="primary"
            block
            :loading="pushingAssets"
            :disabled="!currentOnline"
            @click="handlePushAssets"
          >
            <template #icon><CloudUploadOutlined /></template>
            推送项目测试资产
          </a-button>

          <div v-if="pushResult" style="margin-top: 16px">
            <a-alert
              v-if="pushResult.pushed.length"
              :message="`成功推送 ${pushResult.pushed.length} 个文件`"
              type="success"
              show-icon
            >
              <template #description>
                <div class="file-list">
                  <a-tag v-for="name in pushResult.pushed" :key="name" color="green" style="margin: 4px">
                    {{ name }}
                  </a-tag>
                </div>
              </template>
            </a-alert>

            <a-alert
              v-if="pushResult.failed.length"
              :message="`${pushResult.failed.length} 个文件推送失败`"
              type="error"
              show-icon
              style="margin-top: 12px"
            >
              <template #description>
                <div v-for="item in pushResult.failed" :key="item.name" style="margin: 4px 0">
                  {{ item.name }}: {{ item.error }}
                </div>
              </template>
            </a-alert>
          </div>
        </a-card>

        <a-card size="small" class="theme-card">
          <template #title>
            <span class="sec-title tint-blue"><UploadOutlined />上传文件到设备</span>
          </template>
          <a-upload-dragger
            :file-list="fileList"
            :before-upload="handleBeforeUpload"
            :disabled="!currentOnline"
            multiple
            @remove="handleRemove"
          >
            <p class="ant-upload-drag-icon">
              <InboxOutlined class="drag-icon" />
            </p>
            <p class="ant-upload-text">点击或拖拽文件到此区域</p>
            <p class="ant-upload-hint">
              图片自动推送到 /sdcard/Pictures/，视频推送到 /sdcard/DCIM/Camera/
            </p>
          </a-upload-dragger>

          <a-form layout="vertical" style="margin-top: 16px">
            <a-form-item label="自定义远程目录（可选）">
              <a-input
                v-model:value="customRemoteDir"
                placeholder="留空则按扩展名自动选择"
                allow-clear
              />
            </a-form-item>
          </a-form>

          <a-button
            type="primary"
            block
            :loading="uploading"
            :disabled="!currentOnline || !fileList.length"
            @click="handleUpload"
          >
            <template #icon><UploadOutlined /></template>
            推送 {{ fileList.length }} 个文件
          </a-button>
        </a-card>
      </div>

      <!-- 右侧：设备相册内容 -->
      <div class="fm-col">
        <a-card size="small" class="theme-card">
          <template #title>
            <span class="sec-title tint-orange"><PictureOutlined />设备相册内容</span>
          </template>
          <template #extra>
            <a-button size="small" :loading="listingFiles" :disabled="!currentOnline" @click="listAlbumFiles">
              <template #icon><ReloadOutlined /></template>
              刷新
            </a-button>
          </template>

          <div class="album-bar">
            <a-radio-group v-model:value="albumTab" size="small">
              <a-radio-button value="pictures">
                图片<span v-if="pictureRows.length" class="cnt">{{ pictureRows.length }}</span>
              </a-radio-button>
              <a-radio-button value="videos">
                视频<span v-if="videoRows.length" class="cnt">{{ videoRows.length }}</span>
              </a-radio-button>
            </a-radio-group>
            <span class="album-path mono">{{ albumTab === 'pictures' ? '/sdcard/Pictures/' : '/sdcard/DCIM/Camera/' }}</span>
          </div>

          <!-- ls 输出解析不出文件行（目录不存在、权限不足等）时原样显示 -->
          <pre v-if="albumFallback" class="file-output">{{ albumOutput }}</pre>
          <a-table
            v-else
            size="small"
            class="theme-table"
            row-key="key"
            :columns="albumColumns"
            :data-source="albumRows"
            :pagination="false"
            :scroll="{ y: 380 }"
            :locale="{ emptyText: albumOutput ? '目录为空' : '点击右上角「刷新」查看' }"
          >
            <template #bodyCell="{ column, record }">
              <template v-if="column.key === 'name'">
                <span class="file-name" :title="record.name">
                  <FolderOutlined v-if="record.isDir" class="file-icon" />
                  <VideoCameraOutlined v-else-if="albumTab === 'videos'" class="file-icon" />
                  <FileImageOutlined v-else class="file-icon" />
                  {{ record.name }}
                </span>
              </template>
            </template>
          </a-table>

          <a-collapse v-if="albumOutput && !albumFallback" ghost class="raw-collapse">
            <a-collapse-panel key="raw" header="原始输出（ls -lh）">
              <pre class="file-output">{{ albumOutput }}</pre>
            </a-collapse-panel>
          </a-collapse>
        </a-card>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { message } from 'ant-design-vue';
import {
  CloudUploadOutlined,
  FileImageOutlined,
  FolderOutlined,
  InboxOutlined,
  PictureOutlined,
  UploadOutlined,
  ReloadOutlined,
  VideoCameraOutlined,
} from '@ant-design/icons-vue';
import { useAndroidDemo } from '../demo/store';

const props = defineProps<{
  device1: string;
  device2: string;
  online1?: boolean;
  online2?: boolean;
  activeDevice: 1 | 2;
}>();

defineEmits<{
  'update:activeDevice': [value: 1 | 2];
}>();

const demo = useAndroidDemo();

const pushingAssets = ref(false);
const pushResult = ref<{ pushed: string[]; failed: any[] } | null>(null);
const fileList = ref<any[]>([]);
const uploading = ref(false);
const customRemoteDir = ref('');
const albumTab = ref('pictures');
const picturesOutput = ref('');
const videosOutput = ref('');
const listingFiles = ref(false);

const currentDevice = computed(() => (props.activeDevice === 1 ? props.device1 : props.device2));
const currentOnline = computed(() => (props.activeDevice === 1 ? props.online1 : props.online2));

interface AlbumFile {
  key: string;
  name: string;
  size: string;
  time: string;
  isDir: boolean;
}

// toybox: -rw-rw---- 1 u0_a1 media_rw 1.2M 2024-01-01 12:00 a.jpg
// busybox: -rw-rw---- 1 root sdcard_rw 1.2M Jan  1 12:00 a.jpg
const LS_LINE =
  /^([-dlcbps][-rwxsStT]{9}\S*)\s+\d+\s+\S+\s+\S+\s+(\S+)\s+(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}|[A-Za-z]{3}\s+\d{1,2}\s+(?:\d{2}:\d{2}|\d{4}))\s+(.+)$/;

function parseLs(output: string): AlbumFile[] {
  const rows: AlbumFile[] = [];
  for (const line of output.split(/\r?\n/)) {
    const m = line.trim().match(LS_LINE);
    if (!m) continue;
    const [, perm, size, time, name] = m;
    rows.push({ key: name, name, size, time: time.replace(/\s+/g, ' '), isDir: perm.startsWith('d') });
  }
  return rows;
}

const pictureRows = computed(() => parseLs(picturesOutput.value));
const videoRows = computed(() => parseLs(videosOutput.value));
const albumOutput = computed(() => (albumTab.value === 'pictures' ? picturesOutput.value : videosOutput.value));
const albumRows = computed(() => (albumTab.value === 'pictures' ? pictureRows.value : videoRows.value));
const albumFallback = computed(() => {
  const out = albumOutput.value.trim();
  if (!out || out === '(空)' || albumRows.value.length) return false;
  return !/^total\s+0$/i.test(out);
});

const albumColumns = [
  { title: '文件名', key: 'name', dataIndex: 'name', ellipsis: true },
  { title: '大小', key: 'size', dataIndex: 'size', width: 90, align: 'right' as const },
  { title: '修改时间', key: 'time', dataIndex: 'time', width: 150 },
];
function handlePushAssets() {
  if (!currentOnline.value) {
    message.warning('请先连接设备');
    return;
  }
  pushingAssets.value = true;
  pushResult.value = null;
  window.setTimeout(() => {
    const res = demo.pushAssets(currentDevice.value);
    pushResult.value = { pushed: res.pushed, failed: res.failed };
    if (res.pushed.length) message.success(`已推送 ${res.pushed.length} 个文件（演示）`);
    else message.warning('没有找到可推送的资产文件');
    pushingAssets.value = false;
  }, 500);
}

function handleBeforeUpload(file: File) {
  fileList.value = [...fileList.value, file];
  return false; // 阻止自动上传
}

function handleRemove(file: any) {
  fileList.value = fileList.value.filter((f) => f.uid !== file.uid && f !== file);
}

function handleUpload() {
  if (!currentOnline.value || !fileList.value.length) return;
  uploading.value = true;
  let ok = 0;
  const errors: string[] = [];

  fileList.value.forEach((file) => {
    try {
      const ext = (file.name.includes('.') ? file.name.split('.').pop() : '').toLowerCase();
      demo.pushFile(currentDevice.value, file.name, ext, customRemoteDir.value || undefined);
      ok += 1;
    } catch (error: any) {
      errors.push(`${file.name}: ${error.message}`);
    }
  });

  uploading.value = false;
  if (ok) {
    message.success(`已推送 ${ok} 个文件（演示）`);
    fileList.value = [];
  }
  if (errors.length) message.error(`${errors.length} 个失败: ${errors[0]}`);
}

function listAlbumFiles() {
  if (!currentOnline.value) {
    message.warning('请先连接设备');
    return;
  }
  listingFiles.value = true;
  window.setTimeout(() => {
    const res = demo.listAlbum(currentDevice.value);
    picturesOutput.value = res.pictures || '(空)';
    videosOutput.value = res.videos || '(空)';
    listingFiles.value = false;
  }, 300);
}
</script>

<style scoped lang="less">
.file-manager {
  padding: 16px;
}

/* 按标签区实际宽度自动排成一列或两列（单屏时更宽） */
.fm-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(340px, 1fr));
  gap: 16px;
  align-items: start;
}

.fm-col {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}

.drag-icon {
  color: var(--accent);
}

.file-list {
  margin-top: 8px;
  max-height: 160px;
  overflow: auto;
}

.album-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin-bottom: 12px;

  .cnt {
    margin-left: 6px;
    color: inherit;
    opacity: 0.7;
  }

  .album-path {
    color: var(--text-muted);
    font-size: 12px;
  }
}

.mono {
  font-family: 'Consolas', 'Monaco', monospace;
}

.file-name {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  max-width: 100%;

  .file-icon {
    flex-shrink: 0;
    color: var(--text-muted);
  }
}

.raw-collapse {
  margin-top: 8px;

  :deep(.ant-collapse-header) {
    padding: 4px 0 !important;
    color: var(--text-secondary);
    font-size: 12px;
  }

  :deep(.ant-collapse-content-box) {
    padding: 4px 0 0 !important;
  }
}

.file-output {
  max-height: 420px;
  overflow: auto;
  padding: 12px;
  background: var(--bg-card-alt);
  border: 1px solid var(--border-input);
  border-radius: 6px;
  color: var(--text-primary);
  font-size: 12px;
  font-family: 'Consolas', 'Monaco', monospace;
  margin: 0;
  line-height: 1.6;
}
</style>
