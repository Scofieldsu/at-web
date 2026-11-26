<template>
  <div class="page">
    <a-card class="theme-card">
      <template #title>
        <div class="hdr">
          <span class="sec-title tint-cyan"><LinkOutlined />外链菜单</span>
          <a-space>
            <a-button size="small" @click="addLink"><PlusOutlined />新增外链</a-button>
            <a-button size="small" @click="resetDefault"><ReloadOutlined />恢复示例</a-button>
            <a-button type="primary" size="small" :loading="saving" @click="save">保存</a-button>
          </a-space>
        </div>
      </template>

      <a-alert
        class="mb-3"
        type="info"
        show-icon
        :message="`保存后外链列表写入本浏览器（演示模式），刷新页面后左侧「外链直达」菜单即更新。`"
      />

      <a-table
        :data-source="links"
        :columns="linkColumns"
        row-key="id"
        size="small"
        :pagination="false"
      >
        <template #bodyCell="{ column, record, index }">
          <template v-if="column.key === 'title'">
            <a-input v-model:value="record.title" size="small" placeholder="菜单名称" />
          </template>
          <template v-else-if="column.key === 'url'">
            <a-input v-model:value="record.url" size="small" placeholder="https://..." />
          </template>
          <template v-else-if="column.key === 'icon'">
            <a-input v-model:value="record.icon" size="small" placeholder="ion:open-outline">
              <template #prefix><Icon :icon="record.icon || 'ion:open-outline'" /></template>
            </a-input>
          </template>
          <template v-else-if="column.key === 'enabled'">
            <a-switch v-model:checked="record.enabled" size="small" />
          </template>
          <template v-else-if="column.key === 'action'">
            <a-space>
              <a-button size="small" :disabled="index === 0" @click="move(index, -1)">上移</a-button>
              <a-button size="small" :disabled="index === links.length - 1" @click="move(index, 1)">下移</a-button>
              <a-button size="small" @click="open(record)">打开</a-button>
              <a-popconfirm title="删除该外链？保存后生效" @confirm="removeLink(index)">
                <a-button size="small" danger>删除</a-button>
              </a-popconfirm>
            </a-space>
          </template>
        </template>
      </a-table>
      <div class="hint mt-2">
        图标名取自 iconify（如 ion:open-outline、devicon:jenkins）。菜单顺序即表格顺序，停用的外链不会出现在菜单里。
      </div>
    </a-card>
  </div>
</template>

<script lang="ts" setup>
  import { ref } from 'vue';
  import { message } from 'ant-design-vue';
  import { LinkOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons-vue';
  import Icon from '@/components/Icon/Icon.vue';

  defineOptions({ name: 'ExternalLinks' });

  interface ExternalLink {
    id: string;
    title: string;
    url: string;
    icon: string;
    enabled: boolean;
  }

  const STORAGE_KEY = 'at_web_external_links';
  const saving = ref(false);

  const DEFAULT_LINKS: ExternalLink[] = [
    { id: '1', title: '缺陷跟踪平台', url: '/ext/defects', icon: 'ion:bug-outline', enabled: true },
    { id: '2', title: '文件存储', url: '/ext/files', icon: 'ion:folder-open-outline', enabled: true },
  ];

  const links = ref<ExternalLink[]>(loadLinks());

  const linkColumns = [
    { title: '菜单名称', key: 'title', width: 150 },
    { title: '地址', key: 'url' },
    { title: '图标', key: 'icon', width: 220 },
    { title: '启用', key: 'enabled', width: 70 },
    { title: '操作', key: 'action', width: 300 },
  ];

  function loadLinks(): ExternalLink[] {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        return JSON.parse(stored);
      } catch (e) {
        console.warn('Failed to parse external links', e);
      }
    }
    return [...DEFAULT_LINKS];
  }

  function addLink() {
    links.value.push({
      id: Date.now().toString(),
      title: '',
      url: '',
      icon: 'ion:open-outline',
      enabled: true,
    });
  }

  function removeLink(index: number) {
    links.value.splice(index, 1);
  }

  function move(index: number, direction: number) {
    const newIndex = index + direction;
    if (newIndex < 0 || newIndex >= links.value.length) return;
    const temp = links.value[index];
    links.value[index] = links.value[newIndex];
    links.value[newIndex] = temp;
  }

  function open(link: ExternalLink) {
    if (!link.url) return;
    window.open(link.url, '_blank');
  }

  function resetDefault() {
    links.value = [...DEFAULT_LINKS];
    message.info('已恢复为示例外链，记得保存');
  }

  async function save() {
    for (const link of links.value) {
      if (!link.title || !link.url) {
        message.error('菜单名称和地址不能为空');
        return;
      }
    }
    saving.value = true;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(links.value));
      message.success('保存成功，刷新页面后菜单生效');
    } finally {
      saving.value = false;
    }
  }
</script>

<style lang="less" scoped>
  .hdr {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .hint {
    font-size: 12px;
    color: var(--vben-text-tertiary);
  }
</style>
