<template>
  <div class="page">
    <a-card class="theme-card">
      <template #title>
        <div class="hdr">
          <span class="title-wrap">
            <span class="sec-title tint-cyan"><LinkOutlined />外链菜单</span>
            <span class="muted small">共 {{ links.length }} 条 · 启用 {{ enabledCount }} 条</span>
            <a-tag v-if="dirty" color="orange" class="m-0">未保存</a-tag>
          </span>
          <div class="tools">
            <a-tooltip :title="links.length >= MAX_LINKS ? `外链最多 ${MAX_LINKS} 条` : ''">
              <a-button size="small" :disabled="links.length >= MAX_LINKS" @click="addLink"
                ><PlusOutlined />新增外链</a-button
              >
            </a-tooltip>
            <a-button size="small" @click="resetDefault"><ReloadOutlined />恢复示例</a-button>
            <a-button type="primary" size="small" :loading="savingLinks" @click="saveLinks"
              >保存</a-button
            >
          </div>
        </div>
      </template>
      <a-alert
        class="mb-3"
        type="info"
        show-icon
        message="保存后外链列表写入本浏览器（演示模式），顶栏右侧的外链九宫格立即更新。"
      />
      <div ref="tableWrap">
        <a-table
          :data-source="links"
          :columns="linkColumns"
          row-key="id"
          size="small"
          :pagination="false"
        >
          <template #bodyCell="{ column, record, index }">
            <template v-if="column.key === 'drag'">
              <HolderOutlined class="drag-handle" title="拖动调整顺序" />
            </template>
            <template v-else-if="column.key === 'title'">
              <a-input
                v-model:value="record.title"
                size="small"
                placeholder="菜单名称"
                :status="fieldError(record, 'title') ? 'error' : undefined"
                @blur="touch(record)"
              />
              <div v-if="fieldError(record, 'title')" class="field-err">
                {{ fieldError(record, 'title') }}
              </div>
            </template>
            <template v-else-if="column.key === 'url'">
              <a-input
                v-model:value="record.url"
                size="small"
                placeholder="https://... 或 /ext/..."
                :status="fieldError(record, 'url') ? 'error' : undefined"
                @blur="touch(record)"
              />
              <div v-if="fieldError(record, 'url')" class="field-err">
                {{ fieldError(record, 'url') }}
              </div>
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
              <a-space :size="4">
                <a-tooltip title="上移">
                  <a-button size="small" :disabled="index === 0" @click="move(index, -1)"
                    ><ArrowUpOutlined
                  /></a-button>
                </a-tooltip>
                <a-tooltip title="下移">
                  <a-button
                    size="small"
                    :disabled="index === links.length - 1"
                    @click="move(index, 1)"
                    ><ArrowDownOutlined
                  /></a-button>
                </a-tooltip>
                <a-button size="small" @click="open(record)">打开</a-button>
                <a-popconfirm title="删除该外链？保存后生效" @confirm="removeLink(index)">
                  <a-button size="small" danger>删除</a-button>
                </a-popconfirm>
              </a-space>
            </template>
          </template>
        </a-table>
      </div>
      <div class="hint mt-2">{{ linkHint }}</div>
    </a-card>

    <StickySaveBar
      :dirty="dirty"
      :saving="savingLinks"
      :count="dirtyCount"
      @save="saveLinks"
      @discard="discard"
    />
  </div>
</template>

<script lang="ts" setup>
  import { computed, nextTick, onMounted, reactive, ref } from 'vue';
  import { message } from 'ant-design-vue';
  import type { SortableEvent } from 'sortablejs';
  import {
    ArrowDownOutlined,
    ArrowUpOutlined,
    HolderOutlined,
    LinkOutlined,
    PlusOutlined,
    ReloadOutlined,
  } from '@ant-design/icons-vue';
  import Icon from '@/components/Icon/Icon.vue';
  import {
    EXTERNAL_LINKS_STORAGE_KEY,
    SAMPLE_EXTERNAL_LINKS,
    readStoredExternalLinks,
    useExternalStore,
  } from '@/store/modules/external';
  import type { ExternalLinkItem } from '@/store/modules/external';
  import { useSortable } from '@/hooks/web/useSortable';
  import StickySaveBar from '../components/StickySaveBar.vue';
  import { useUnsavedGuard } from '../composables/useUnsavedGuard';
  import { errMsg } from './common';

  defineOptions({ name: 'ExternalLinks' });

  type Field = 'title' | 'url';

  const MAX_LINKS = 30;
  // 演示外链是站内相对地址（/ext/*），外部地址要求 http(s)://
  const URL_RE = /^(https?:\/\/|\/)\S*$/;

  const externalStore = useExternalStore();

  const links = ref<ExternalLinkItem[]>([]);
  const saved = ref<ExternalLinkItem[]>([]);
  const savingLinks = ref(false);
  const linkHint =
    '图标名取自 iconify（如 ion:open-outline、devicon:jenkins）。拖动左侧把手或用上移 / 下移调整顺序，菜单顺序即表格顺序，停用的外链不会出现在菜单里。';
  const linkColumns = [
    { title: '', key: 'drag', width: 36 },
    { title: '菜单名称', key: 'title', width: 170 },
    { title: '地址', key: 'url' },
    { title: '图标', key: 'icon', width: 220 },
    { title: '启用', key: 'enabled', width: 64 },
    { title: '操作', key: 'action', width: 190 },
  ];

  const enabledCount = computed(() => links.value.filter((l) => l.enabled).length);

  // ── 未保存：按 id 比对新增、删除、修改，顺序变化算一处 ──
  const sig = (l: ExternalLinkItem) => JSON.stringify([l.id, l.title, l.url, l.icon, l.enabled]);
  const dirtyCount = computed(() => {
    const before = new Map(saved.value.map((l) => [l.id, sig(l)]));
    const now = new Set(links.value.map((l) => l.id));
    let n = 0;
    for (const l of links.value) if (before.get(l.id) !== sig(l)) n++;
    for (const id of before.keys()) if (!now.has(id)) n++;
    const orderNow = links.value.map((l) => l.id).filter((id) => before.has(id));
    const orderBefore = saved.value.map((l) => l.id).filter((id) => now.has(id));
    if (orderNow.join('\n') !== orderBefore.join('\n')) n++;
    return n;
  });
  const dirty = computed(() => dirtyCount.value > 0);
  useUnsavedGuard(dirty, '外链有未保存的修改，离开后会丢失。确定离开吗？');

  // ── 校验：名称必填、地址 http(s):// 或 / 开头；失焦或点保存后才显示 ──
  const errors = computed(() => {
    const out: Record<string, Partial<Record<Field, string>>> = {};
    for (const l of links.value) {
      const e: Partial<Record<Field, string>> = {};
      if (!l.title.trim()) e.title = '菜单名称必填';
      const url = l.url.trim();
      if (!url) e.url = '地址必填';
      else if (!URL_RE.test(url)) e.url = '地址需以 http://、https:// 或 / 开头，且不能含空格';
      if (e.title || e.url) out[l.id] = e;
    }
    return out;
  });
  const showAllErrors = ref(false);
  const touched = reactive(new Set<string>());
  const touch = (l: ExternalLinkItem) => touched.add(l.id);
  const fieldError = (l: ExternalLinkItem, f: Field) =>
    showAllErrors.value || touched.has(l.id) ? errors.value[l.id]?.[f] : undefined;

  const clone = (list: ExternalLinkItem[]): ExternalLinkItem[] => JSON.parse(JSON.stringify(list));
  function setLinks(list: ExternalLinkItem[]) {
    links.value = list;
    saved.value = clone(list);
    showAllErrors.value = false;
    touched.clear();
  }

  async function load() {
    setLinks(readStoredExternalLinks());
    await nextTick();
    initDrag();
  }

  function addLink() {
    links.value.push({
      id: `link${Date.now().toString(36)}`,
      title: '',
      url: '',
      icon: 'ion:open-outline',
      enabled: true,
    });
  }

  function removeLink(i: number) {
    links.value.splice(i, 1);
  }

  function move(i: number, delta: number) {
    const arr = links.value;
    [arr[i], arr[i + delta]] = [arr[i + delta], arr[i]];
  }

  function discard() {
    links.value = clone(saved.value);
    showAllErrors.value = false;
    touched.clear();
  }

  function resetDefault() {
    links.value = clone(SAMPLE_EXTERNAL_LINKS);
    message.info('已恢复为示例外链，记得保存');
  }

  // ── 拖拽排序：只拖把手；松手后先把 DOM 放回原处，再改数组，由 Vue 按数据重排 ──
  const tableWrap = ref<HTMLElement>();
  let sortBody: HTMLElement | null = null;
  let dragNext: Node | null = null;

  function initDrag() {
    const body = tableWrap.value?.querySelector<HTMLElement>('.ant-table-tbody') || null;
    if (!body || body === sortBody) return;
    sortBody = body;
    useSortable(body, {
      handle: '.drag-handle',
      draggable: '.ant-table-row',
      animation: 150,
      onStart: (evt: SortableEvent) => {
        dragNext = evt.item.nextSibling;
      },
      onEnd: onDragEnd,
    }).initSortable();
  }

  function onDragEnd(evt: SortableEvent) {
    const { item, from, oldDraggableIndex: a, newDraggableIndex: b } = evt;
    from.insertBefore(item, dragNext);
    dragNext = null;
    if (a === undefined || b === undefined || a === b) return;
    const arr = links.value;
    const [moved] = arr.splice(a, 1);
    arr.splice(b, 0, moved);
  }

  function open(link: ExternalLinkItem) {
    const url = link.url.trim();
    if (!URL_RE.test(url)) {
      message.warning('地址需以 http://、https:// 或 / 开头');
      return;
    }
    window.open(url, '_blank');
  }

  async function saveLinks() {
    if (!links.value.length) {
      message.warning('至少保留一条外链');
      return;
    }
    const bad = links.value.findIndex((l) => errors.value[l.id]);
    if (bad >= 0) {
      showAllErrors.value = true;
      const e = errors.value[links.value[bad].id];
      message.error(`第 ${bad + 1} 条：${e.title || e.url}`);
      return;
    }
    savingLinks.value = true;
    try {
      const list = links.value.map((l) => ({ ...l, title: l.title.trim(), url: l.url.trim() }));
      localStorage.setItem(EXTERNAL_LINKS_STORAGE_KEY, JSON.stringify(list));
      setLinks(list);
      externalStore.loadLinks(true);
      message.success('外链已保存');
    } catch (e) {
      message.error(`保存失败：${errMsg(e)}`);
    } finally {
      savingLinks.value = false;
    }
  }

  onMounted(load);
</script>

<style lang="less" scoped>
  @import './layout.less';

  .page {
    padding: 16px;
  }

  .hdr {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .tools {
    display: flex;
    gap: 8px;
  }

  .title-wrap {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  .muted {
    color: var(--text-muted);
  }

  .small {
    font-weight: 400;
  }

  .mt-2 {
    margin-top: 8px;
  }

  .mb-3 {
    margin-bottom: 12px;
  }

  .drag-handle {
    color: var(--text-muted);
    font-size: 15px;
    cursor: grab;

    &:hover {
      color: var(--accent);
    }
  }

  .field-err {
    margin-top: 2px;
    color: var(--hue-red-text);
    font-size: 12px;
    line-height: 16px;
  }

  :deep(.sortable-ghost) td {
    background: rgba(var(--accent-rgb), 0.08) !important;
  }
</style>
