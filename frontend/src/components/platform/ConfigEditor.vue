<template>
  <div ref="rootEl" class="cfg">
    <!-- 左：文件列表 -->
    <a-card class="theme-card file-list">
      <template #title>
        <div class="hdr">
          <span class="sec-title tint-blue"><FolderOpenOutlined />配置文件</span>
          <div class="tools">
            <a-button :loading="loadingList" size="small" @click="loadFiles">刷新</a-button>
          </div>
        </div>
      </template>
      <div class="tree-search">
        <a-input v-model:value="keyword" size="small" allow-clear placeholder="搜索文件名或路径">
          <template #prefix><SearchOutlined class="muted" /></template>
        </a-input>
      </div>
      <!-- 按真实子文件夹层级展示；文件夹带主题色 logo。搜索时换 key 重建，让过滤结果全部展开 -->
      <a-tree
        v-if="dirTree.length"
        :key="treeKey"
        class="cfg-tree"
        :tree-data="dirTree"
        :field-names="{ title: 'name', key: 'key', children: 'children' }"
        default-expand-all
        :selected-keys="selectedKeys"
        @select="onTreeSelect"
      >
        <template #title="node">
          <span v-if="node.type === 'dir'" class="tn-row tn-dir">
            <FolderFilled class="dir-icon" :style="{ color: node.color }" />
            <span class="dir-name">{{ node.name }}</span>
          </span>
          <span v-else class="tn-row tn-file">
            <FileOutlined class="fi-icon" />
            <span class="fi-path">{{ node.name }}</span>
            <a-tooltip v-if="FORM_EDITORS[node.path]" title="这个文件有表单可以编辑">
              <FormOutlined class="form-icon" />
            </a-tooltip>
            <a-tag v-if="node.entry.broken" color="red">本机层损坏</a-tag>
            <a-tag v-else-if="node.entry.orphan" color="default">仓库已删除</a-tag>
            <a-tag v-else-if="node.entry.local" color="blue">本机已修改</a-tag>
            <a-tag v-if="!node.editable" color="default">只读</a-tag>
          </span>
        </template>
      </a-tree>
      <div v-if="!dirTree.length && !loadingList" class="muted pad">
        {{ keyword.trim() ? `没有匹配「${keyword.trim()}」的文件` : 'config/ 下暂无文件' }}
      </div>
    </a-card>

    <!-- 右：未选文件时的起始页 -->
    <a-card v-if="!current" class="theme-card editor-area home-area">
      <template #title>
        <span class="sec-title tint-blue"><AppstoreOutlined />从左侧选择文件，或从这里打开</span>
      </template>
      <div class="home-grid">
        <section class="home-sec">
          <div class="home-title"><StarOutlined />常用文件</div>
          <div v-for="c in commonFiles" :key="c.path" class="home-item" @click="openPath(c.path)">
            <FileOutlined class="fi-icon" />
            <span class="home-path">{{ c.path }}</span>
            <a-tag v-if="c.entry.local" color="blue">本机已修改</a-tag>
            <FormOutlined v-if="FORM_EDITORS[c.path]" class="form-icon" />
            <span class="home-desc">{{ c.desc }}</span>
          </div>
          <div v-if="!commonFiles.length" class="muted small">
            {{ loadingList ? '加载中…' : '没有找到常用文件' }}
          </div>
        </section>

        <section class="home-sec">
          <div class="home-title">
            <HistoryOutlined />最近编辑
            <a v-if="recentItems.length" class="home-clear" @click="clearRecent">清空</a>
          </div>
          <div v-for="r in recentItems" :key="r.path" class="home-item" @click="openPath(r.path)">
            <FileOutlined class="fi-icon" />
            <span class="home-path">{{ r.path }}</span>
            <span class="home-desc">{{ r.action }} · {{ fmtTime(r.at) }}</span>
          </div>
          <div v-if="!recentItems.length" class="muted small">
            还没有在本页保存过文件（记录只存在这个浏览器里）
          </div>
        </section>

        <section v-if="localFiles.length" class="home-sec">
          <div class="home-title"><DiffOutlined />本机已修改（{{ localFiles.length }}）</div>
          <div v-for="f in localFiles" :key="f.path" class="home-item" @click="openPath(f.path)">
            <FileOutlined class="fi-icon" />
            <span class="home-path">{{ f.path }}</span>
            <a-tag v-if="f.broken" color="red">本机层损坏</a-tag>
            <a-tag v-else-if="f.orphan" color="default">仓库已删除</a-tag>
            <span class="home-desc">
              {{ f.orphan ? '仓库里已没有这个文件' : '打开后点「对比默认」看本机改了什么' }}
            </span>
          </div>
        </section>
      </div>
    </a-card>

    <!-- 右：编辑区 -->
    <a-card v-else class="theme-card editor-area">
      <template #title>
        <div class="hdr">
          <div class="title-wrap">
            <span class="cur-path sec-title tint-blue" :title="current"><EditOutlined />{{ current }}</span>
            <a-tag v-if="editorLabel" class="mode-tag">{{ editorLabel }}</a-tag>
            <a-tag v-if="fileLocal" color="blue">本机已修改</a-tag>
            <a-tag v-if="currentEntry?.restart" color="orange">改后需重启</a-tag>
            <a-tooltip v-if="formLinks.length === 1" :title="formLinks[0].label">
              <a-button type="link" size="small" class="form-link" @click="goForm(formLinks[0].to)">
                去表单编辑 →
              </a-button>
            </a-tooltip>
            <a-dropdown v-else-if="formLinks.length > 1" trigger="click">
              <a-button type="link" size="small" class="form-link">去表单编辑 <DownOutlined /></a-button>
              <template #overlay>
                <a-menu @click="({ key }) => goForm(String(key))">
                  <a-menu-item v-for="l in formLinks" :key="l.to">{{ l.label }}</a-menu-item>
                </a-menu>
              </template>
            </a-dropdown>
          </div>
          <div class="tools">
            <a-radio-group
              v-if="diffAvailable"
              size="small"
              :value="showDiff ? 'diff' : 'edit'"
              :disabled="loadingDefault"
              @change="onModeChange"
            >
              <a-radio-button value="edit">编辑</a-radio-button>
              <a-radio-button value="diff">对比默认</a-radio-button>
            </a-radio-group>
            <a-button size="small" :loading="loadingFile" :disabled="!editable" @click="reloadFile">
              重新加载
            </a-button>
            <a-dropdown trigger="click">
              <a-button size="small">更多 <DownOutlined /></a-button>
              <template #overlay>
                <a-menu @click="onMore">
                  <a-menu-item v-if="fileLocal && hasDefault && editable" key="view" :disabled="loadingFile">
                    {{ viewDefault ? '回到生效内容' : '查看仓库默认' }}
                  </a-menu-item>
                  <a-menu-item v-if="fileLocal" key="reset" danger>
                    {{ hasDefault ? '恢复仓库默认' : '删除本机文件' }}
                  </a-menu-item>
                  <a-menu-item key="upload" title="上传同名文件，写到本机配置，仓库文件不动">
                    <UploadOutlined /> 上传覆盖
                  </a-menu-item>
                </a-menu>
              </template>
            </a-dropdown>
            <a-button type="primary" size="small" :loading="saving"
                       :disabled="!editable || !dirty || viewDefault" @click="save">
              保存
            </a-button>
            <a-tooltip title="关闭文件，回到常用文件">
              <a-button size="small" type="text" @click="closeFile"><CloseOutlined /></a-button>
            </a-tooltip>
          </div>
        </div>
      </template>

      <a-alert v-if="!editable" type="info" :closable="false" show-icon
                message="该文件类型不支持在线编辑，仅可通过「更多 → 上传覆盖」替换。" style="margin-bottom:10px" />
      <a-alert v-else-if="viewDefault" type="info" :closable="false" show-icon
                :message="`正在查看仓库默认 config/${current}（只读）。`" style="margin-bottom:10px" />
      <a-alert v-else-if="dirty" type="warning" :closable="false" show-icon class="warn-tip"
                message="有未保存的修改。部分配置（端口、代理）需重启服务后生效。" style="margin-bottom:10px" />
      <a-alert v-else-if="regenerated" type="info" :closable="false" show-icon style="margin-bottom:10px"
                :message="`本机已修改：这里是仓库默认与本机修改合并后的生效内容，仓库文件里的注释不会显示。保存时只把与仓库默认不同的部分写到 var/config/${current}。`" />
      <a-alert v-else type="info" :closable="false" show-icon style="margin-bottom:10px"
                :message="`保存写到本机配置 var/config/${current}，仓库文件 config/${current} 不动，拉代码不会冲突。`" />

      <ConfigDiffView
        v-if="editable && showDiff && diffAvailable"
        class="diff-pane"
        :old-text="diffOld"
        :new-text="diffNew"
        :old-label="`仓库默认 config/${current}`"
        :new-label="dirty ? '当前内容（含未保存修改）' : '本机生效内容'"
        :note="diffNote"
        empty-text="与仓库默认没有差异"
      >
        <template #extra>
          <a-popconfirm
            v-if="fileLocal"
            title="删掉本机修改，回到仓库里的默认内容？"
            ok-text="恢复"
            :ok-button-props="{ danger: true }"
            @confirm="resetFile"
          >
            <a-button size="small" danger :loading="resetting">恢复仓库默认</a-button>
          </a-popconfirm>
        </template>
      </ConfigDiffView>
      <CodeEditor v-else-if="editable" :key="viewDefault ? 'default' : 'effective'" :value="raw"
                   :mode="editorMode" :readonly="viewDefault" bordered
                   class="code-editor" @change="onRawChange" />

      <StickySaveBar :dirty="dirty && !viewDefault" :saving="saving" @save="save" @discard="discardChanges">
        <template #extra><span class="muted small">Ctrl+S 保存</span></template>
      </StickySaveBar>
    </a-card>

    <input ref="uploadInput" type="file" class="hidden-input" @change="onPickUpload" />
  </div>
</template>

<script lang="ts" setup>
import { ref, computed, onMounted, onActivated, onDeactivated, onBeforeUnmount, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { message, Modal } from 'ant-design-vue'
import {
  AppstoreOutlined,
  CloseOutlined,
  DiffOutlined,
  DownOutlined,
  EditOutlined,
  FileOutlined,
  FolderFilled,
  FolderOpenOutlined,
  FormOutlined,
  HistoryOutlined,
  SearchOutlined,
  StarOutlined,
  UploadOutlined,
} from '@ant-design/icons-vue'
import { CodeEditor, MODE } from '@/components/CodeEditor'
import http from '@/api/platform/http'
import ConfigDiffView from '@/views/platform/components/ConfigDiffView.vue'
import StickySaveBar from '@/views/platform/components/StickySaveBar.vue'
import { confirmDiscard, useUnsavedGuard } from '@/views/platform/composables/useUnsavedGuard'
import { fmtTime } from '@/views/platform/settings/common'

const emit = defineEmits<{ 'dirty-change': [dirty: boolean] }>()

const router = useRouter()
const rootEl = ref<HTMLElement>()
const uploadInput = ref<HTMLInputElement>()

const files = ref<any[]>([])
const loadingList = ref(false)
const fileByPath = (p: string) => files.value.find((f) => f.path === p)

// 有表单可以编辑的配置文件 → 表单页面；须与表单实际写入的文件一致。
// 目前各设置页都存在浏览器里，没有表单直接写 config/ 下的文件，所以为空
const FORM_EDITORS: Record<string, { label: string; to: string }[]> = {}

const COMMON_FILES = [
  { path: 'env.json', desc: '当前环境 dev / prod' },
  { path: 'main/config.yaml', desc: '服务端口、登录账号、执行引擎、代理（改后需重启服务）' },
  { path: 'platforms/platforms.json', desc: '各平台名称、端口、安装路径、可执行文件和可用版本' },
  { path: 'agents/agents.json', desc: '各环境的演示店铺、客服 Agent 和联系人' },
  { path: 'accounts/accounts.yaml', desc: '各平台浏览器登录账号和端口' },
  { path: 'common.json', desc: '对象存储、安装包下载目录、远程机器' },
  { path: 'mock_templates.json', desc: 'Mock Server 下发的消息模板' },
  { path: 'phrases/shopping_faq.json', desc: '消息发送用的演示话术库' },
]

// ── 最近编辑：只记在本浏览器 ──
const RECENT_KEY = 'at-web.config.recent'
const RECENT_MAX = 8
interface RecentItem {
  path: string
  at: number
  action: string
}

function readRecent(): RecentItem[] {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]')
    return Array.isArray(list) ? list.filter((x) => x && typeof x.path === 'string') : []
  } catch {
    return []
  }
}

const recent = ref<RecentItem[]>(readRecent())

function writeRecent(list: RecentItem[]) {
  recent.value = list
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list))
  } catch {
    // 隐私模式等写不进 localStorage 时只在本次页面里记
  }
}

function remember(path: string, action: string) {
  writeRecent([{ path, at: Date.now(), action }, ...recent.value.filter((x) => x.path !== path)].slice(0, RECENT_MAX))
}

function clearRecent() {
  writeRecent([])
}

const recentItems = computed(() => recent.value.filter((r) => fileByPath(r.path)))
const commonFiles = computed(() =>
  COMMON_FILES.flatMap((c) => {
    const entry = fileByPath(c.path)
    return entry ? [{ ...c, entry }] : []
  }),
)
const localFiles = computed(() => files.value.filter((f) => f.local))

// ── 目录树：按真实子文件夹层级展开，文件夹带主题色 logo ──
// 顶层文件夹固定配色（系统语义色系），深层继承顶层色；未知目录按顺序回退调色板
const TOP_DIR_COLORS: Record<string, string> = {
  accounts: 'var(--hue-cyan)',
  main: 'var(--hue-indigo)',
  platforms: 'var(--hue-blue)',
  phrases: 'var(--hue-green)',
  changelog: 'var(--hue-orange)',
  agents: 'var(--hue-violet)',
}
const DIR_FALLBACK_COLORS = [
  'var(--hue-indigo)',
  'var(--hue-blue)',
  'var(--hue-green)',
  'var(--hue-orange)',
  'var(--hue-cyan)',
  'var(--hue-violet)',
]
const selectedKeys = ref<string[]>([])
const keyword = ref('')
const treeKey = computed(() => `q:${keyword.value.trim().toLowerCase()}`)

const dirTree = computed(() => {
  const q = keyword.value.trim().toLowerCase()
  const list = q ? files.value.filter((f) => f.path.toLowerCase().includes(q)) : files.value
  const root: any[] = []
  const map = new Map<string, any>() // 目录 key → 节点
  for (const f of list) {
    const segs = f.path.split('/')
    let level = root
    let acc = ''
    segs.forEach((seg, i) => {
      acc = acc ? `${acc}/${seg}` : seg
      if (i < segs.length - 1) {
        let node = map.get(acc)
        if (!node) {
          node = { type: 'dir', name: seg, key: acc, children: [] }
          map.set(acc, node)
          level.push(node)
        }
        level = node.children
      } else {
        level.push({
          type: 'file',
          name: seg,
          path: f.path,
          key: `file:${f.path}`,
          editable: f.editable,
          entry: f,
        })
      }
    })
  }
  // 顶层目录取固定主题色（无匹配则按出现顺序回退）；深层目录继承所在顶层目录色
  const paint = (nodes: any[], parentColor?: string) => {
    nodes.forEach((n) => {
      if (n.type !== 'dir') return
      n.color =
        parentColor ||
        TOP_DIR_COLORS[n.name] ||
        DIR_FALLBACK_COLORS[root.indexOf(n) % DIR_FALLBACK_COLORS.length]
      paint(n.children, n.color)
    })
  }
  paint(root)
  return root
})

function onTreeSelect(_keys: any[], info: any) {
  const node = info?.node
  if (!node || node.type !== 'file') return
  if (node.path === current.value) return
  selectFile(node.entry)
}

const current = ref('')        // 当前选中的相对路径
const editable = ref(false)
const raw = ref('')
const original = ref('')
const dirty = ref(false)
const loadingFile = ref(false)
const saving = ref(false)
const resetting = ref(false)
const fileLocal = ref(false)    // var/config/ 下有本机修改
const hasDefault = ref(true)    // config/ 下有仓库文件
const regenerated = ref(false)  // 生效内容是合并后重新生成的（仓库注释不显示）
const viewDefault = ref(false)  // 正在只读查看仓库默认

const currentEntry = computed(() => fileByPath(current.value))
const formLinks = computed(() => FORM_EDITORS[current.value] || [])
const canSave = computed(
  () => !!current.value && editable.value && dirty.value && !viewDefault.value && !saving.value,
)

watch(dirty, (v) => emit('dirty-change', v))
useUnsavedGuard(dirty, '当前配置文件有未保存的修改，离开后会丢失。确定离开吗？')

// 根据文件后缀选择编辑器模式
const editorMode = computed(() => {
  const name = current.value.toLowerCase()
  if (name.endsWith('.json')) return MODE.JSON
  if (name.endsWith('.yaml') || name.endsWith('.yml')) return MODE.YAML
  return MODE.JSON  // 默认
})

const editorLabel = computed(() => {
  const name = current.value.toLowerCase()
  if (name.endsWith('.json')) return 'JSON'
  if (name.endsWith('.yaml') || name.endsWith('.yml')) return 'YAML'
  return ''
})

// ── 与仓库默认对比：默认内容用「查看默认」接口取，按文件缓存 ──
const showDiff = ref(false)
const defaultRaw = ref('')
const defaultPath = ref('')
const loadingDefault = ref(false)

const diffAvailable = computed(
  () => editable.value && hasDefault.value && !viewDefault.value && (fileLocal.value || dirty.value),
)
watch(diffAvailable, (ok) => {
  if (!ok) showDiff.value = false
})

const isJson = computed(() => current.value.toLowerCase().endsWith('.json'))

// 编辑器把 JSON 按 2 空格缩进展示，后端合并后的生效内容也是重新生成的；两边统一排版后再比，只剩内容差异
function normalizeForDiff(text: string) {
  if (!isJson.value) return text
  try {
    return JSON.stringify(JSON.parse(text), null, 2)
  } catch {
    return text
  }
}

const diffOld = computed(() => normalizeForDiff(defaultRaw.value))
const diffNew = computed(() => normalizeForDiff(raw.value))
const diffNote = computed(() => {
  if (isJson.value) return 'JSON 两边按同一格式排版后再对比，只显示内容差异。'
  if (regenerated.value)
    return '本机已修改的 YAML 显示的是合并后重新生成的文本：仓库文件里的注释和空行在这里会显示为删除，以键值为准。'
  return ''
})

async function openDiff() {
  if (defaultPath.value !== current.value) {
    loadingDefault.value = true
    try {
      const { data } = await http.get('/config/file', { params: { path: current.value, view: 'default' } })
      defaultRaw.value = data.raw || ''
      defaultPath.value = current.value
    } catch (e: any) {
      message.error(e.response?.data?.error || '读取仓库默认失败')
      return
    } finally {
      loadingDefault.value = false
    }
  }
  showDiff.value = true
}

function onModeChange(e: any) {
  if (e?.target?.value === 'diff') openDiff()
  else showDiff.value = false
}

function onRawChange(val: string) {
  raw.value = val
  dirty.value = true
}

function discardChanges() {
  raw.value = original.value
  dirty.value = false
}

async function loadFiles() {
  loadingList.value = true
  try {
    const { data } = await http.get('/config/files')
    files.value = data.files || []
  } catch {
    message.error('读取配置文件列表失败')
  } finally {
    loadingList.value = false
  }
}

async function confirmSwitch(): Promise<boolean> {
  if (!dirty.value) return true
  return confirmDiscard('当前文件有未保存的修改，切换将丢失，确定继续？')
}

async function selectFile(f: any) {
  if (!(await confirmSwitch())) return
  selectedKeys.value = [`file:${f.path}`]
  current.value = f.path
  editable.value = f.editable
  fileLocal.value = !!f.local
  hasDefault.value = !f.orphan
  regenerated.value = false
  viewDefault.value = false
  showDiff.value = false
  defaultPath.value = ''
  defaultRaw.value = ''
  raw.value = ''
  original.value = ''
  dirty.value = false
  if (f.editable) await reloadFile()
}

function openPath(path: string) {
  const f = fileByPath(path)
  if (f) selectFile(f)
  else message.warning(`config/ 下没有 ${path}`)
}

async function closeFile() {
  if (!(await confirmSwitch())) return
  current.value = ''
  selectedKeys.value = []
  viewDefault.value = false
  showDiff.value = false
  raw.value = ''
  original.value = ''
  dirty.value = false
}

function goForm(to: string) {
  router.push(to)
}

async function reloadFile() {
  if (!current.value) return
  loadingFile.value = true
  try {
    const view = viewDefault.value ? 'default' : 'effective'
    const { data } = await http.get('/config/file', { params: { path: current.value, view } })
    raw.value = data.raw || ''
    original.value = data.raw || ''
    editable.value = data.editable !== false
    fileLocal.value = !!data.local
    hasDefault.value = data.has_default !== false
    regenerated.value = !!data.regenerated
    dirty.value = false
  } catch (e: any) {
    message.error(e.response?.data?.error || '读取文件失败')
  } finally {
    loadingFile.value = false
  }
}

async function toggleView() {
  if (!(await confirmSwitch())) return
  viewDefault.value = !viewDefault.value
  showDiff.value = false
  await reloadFile()
}

function onMore({ key }: { key: string | number }) {
  if (key === 'view') toggleView()
  else if (key === 'reset') confirmReset()
  else if (key === 'upload') uploadInput.value?.click()
}

function confirmReset() {
  Modal.confirm({
    title: hasDefault.value ? '删掉本机修改，回到仓库里的默认内容？' : '仓库里已经没有这个文件，删掉本机这份？',
    content: hasDefault.value && editable.value ? '可以先点右上角「对比默认」看清本机改了什么。' : undefined,
    okText: hasDefault.value ? '恢复' : '删除',
    okButtonProps: { danger: true },
    cancelText: '取消',
    onOk: resetFile,
  })
}

async function resetFile() {
  const path = current.value
  const action = hasDefault.value ? '恢复默认' : '删除本机文件'
  resetting.value = true
  try {
    const { data } = await http.post('/config/reset', { path })
    message.success(data.note || '已恢复仓库默认')
    remember(path, action)
    viewDefault.value = false
    await loadFiles()
    if (hasDefault.value) {
      await reloadFile()
    } else {
      current.value = ''
      selectedKeys.value = []
    }
  } catch (e: any) {
    message.error(e.response?.data?.error || '恢复失败')
  } finally {
    resetting.value = false
  }
}

async function save() {
  saving.value = true
  try {
    const { data } = await http.put('/config/file', { path: current.value, raw: raw.value })
    if (data.success) {
      original.value = raw.value
      dirty.value = false
      message.success(data.note || '已保存')
      remember(current.value, '保存')
      // 重新取生效内容：结构化文件保存后是合并重新生成的文本
      await Promise.all([loadFiles(), reloadFile()])
    } else {
      message.error(data.error || '保存失败')
    }
  } catch (e: any) {
    message.error(e.response?.data?.error || '保存失败（请检查语法）')
  } finally {
    saving.value = false
  }
}

function onPickUpload(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (file) uploadFile(file)
}

// 上传覆盖：拿到文件后手动 POST，便于带上目标 path
async function uploadFile(file: File) {
  if (!current.value) return
  const path = current.value
  const form = new FormData()
  form.append('file', file)
  form.append('path', path)
  try {
    const { data } = await http.post('/config/upload', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    })
    if (data.success) {
      message.success(data.note || '已覆盖')
      remember(path, '上传覆盖')
      await loadFiles()
      if (editable.value) await reloadFile()
    } else {
      message.error(data.error || '上传失败')
    }
  } catch (e: any) {
    message.error(e.response?.data?.error || '上传失败')
  }
}

// ── Ctrl+S：焦点在本页（含编辑器）或页面空白处时拦下浏览器的「另存为」，有改动就保存 ──
function onKeydown(e: KeyboardEvent) {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return
  if (e.key.toLowerCase() !== 's' && e.code !== 'KeyS') return
  const root = rootEl.value
  if (!root || !root.isConnected || !root.offsetParent) return
  const scope = root.closest('.page') || root
  const target = e.target as Node | null
  if (target && target !== document.body && !scope.contains(target)) return
  e.preventDefault()
  if (canSave.value) save()
}
const listenKeys = () => window.addEventListener('keydown', onKeydown)
const unlistenKeys = () => window.removeEventListener('keydown', onKeydown)
onActivated(listenKeys)
onDeactivated(unlistenKeys)
onBeforeUnmount(unlistenKeys)

// ?file=main/config.yaml 打开时直接选中该文件
const route = useRoute()
onMounted(async () => {
  listenKeys()
  await loadFiles()
  const want = String(route.query.file || '')
  if (!want) return
  const f = fileByPath(want)
  if (f) await selectFile(f)
  else message.warning(`config/ 下没有 ${want}`)
})
</script>

<style scoped>
.cfg {
  display: grid;
  grid-template-columns: 360px minmax(0, 1fr);
  grid-template-rows: 1fr;
  gap: 16px;
  height: 100%;
  min-height: 0;
}
.file-list,
.editor-area {
  min-width: 0;
  min-height: 0;
}
/* 左侧配置文件结构：不设卡内强制滚动，紧凑行高让全部文件可见、无竖向滚动条 */
.file-list {
  overflow: hidden;
}
.hdr {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.title-wrap {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  overflow: hidden;
}
.title-wrap :deep(.ant-tag) {
  flex-shrink: 0;
  margin-inline-end: 0;
}
.tools {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 8px;
}
.cur-path {
  min-width: 0;
  overflow: hidden;
  font-family: monospace;
  font-weight: 600;
  color: var(--text-primary);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.form-link {
  flex-shrink: 0;
  padding-inline: 4px;
}
/* 未保存提示：系统 warning 语义色（浅橙底 + 橙色边框 + 同色感叹号） */
.warn-tip.ant-alert-warning {
  background: rgba(var(--hue-orange-rgb), 0.06) !important;
  border: 1px solid rgba(var(--hue-orange-rgb), 0.25) !important;
}
.warn-tip :deep(.ant-alert-icon) {
  color: var(--hue-orange-text) !important;
}
.tree-search {
  position: sticky;
  top: 0;
  z-index: 1;
  margin-bottom: 8px;
  padding-bottom: 2px;
  background: var(--bg-card);
}
/* 左栏目录树（按真实子文件夹层级 + 文件夹彩色 logo） */
.cfg-tree {
  background: transparent;
}
.cfg-tree :deep(.ant-tree-node-content-wrapper) {
  display: inline-flex;
  align-items: center;
  min-width: 0;
  min-height: 22px;
  line-height: 22px;
  padding: 0 4px;
  font-size: 13px;
}
/* 紧凑行距：压缩树节点默认上下内边距，容纳更多文件而不出现竖向滚动条 */
.cfg-tree :deep(.ant-tree-treenode) {
  padding: 0 !important;
}
.cfg-tree :deep(.ant-tree-node-content-wrapper.ant-tree-node-selected) {
  background: rgba(var(--accent-rgb), 0.12);
}
.cfg-tree :deep(.ant-tree-treenode-selected .tn-file .fi-path) {
  color: var(--accent);
  font-weight: 500;
}
.tn-row {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  overflow: hidden;
}
.dir-icon {
  font-size: 15px;
  flex-shrink: 0;
}
.dir-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
  color: var(--text-primary);
}
.fi-icon {
  color: var(--text-muted);
  flex-shrink: 0;
}
.fi-path {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text-secondary);
}
.form-icon {
  flex-shrink: 0;
  color: var(--hue-cyan-text);
}
.muted {
  color: var(--text-muted);
}
.small {
  font-size: 12px;
}
.pad {
  padding: 12px;
}
.tn-file :deep(.ant-tag) {
  margin-inline-end: 0;
  font-size: 11px;
  line-height: 16px;
  padding: 0 4px;
}
.mode-tag {
  flex-shrink: 0;
  font-weight: 600;
  margin-left: 2px;
}
/* 起始页：常用文件 / 最近编辑 / 本机已修改 */
.home-area :deep(.ant-card-body) {
  overflow: auto;
}
.home-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(340px, 1fr));
  gap: 16px 24px;
  max-width: 1280px;
}
.home-sec {
  min-width: 0;
}
.home-title {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 8px;
  padding-bottom: 6px;
  border-bottom: 1px solid var(--border-color);
  color: var(--text-primary);
  font-weight: 600;
}
.home-clear {
  margin-left: auto;
  font-size: 12px;
  font-weight: 400;
}
.home-item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 6px;
  padding: 6px 8px;
  border-radius: 6px;
  cursor: pointer;
}
.home-item:hover {
  background: rgba(var(--accent-rgb), 0.06);
}
.home-item :deep(.ant-tag) {
  margin-inline-end: 0;
  font-size: 11px;
  line-height: 16px;
  padding: 0 4px;
}
.home-path {
  min-width: 0;
  overflow: hidden;
  font-family: Consolas, Monaco, monospace;
  font-size: 13px;
  color: var(--text-primary);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.home-desc {
  flex-basis: 100%;
  padding-left: 20px;
  color: var(--text-muted);
  font-size: 12px;
}
.hidden-input {
  display: none;
}
.diff-pane {
  flex: 1 1 auto;
}
/* CodeEditor 自带 h-full 类，这里用 !important 压过 Tailwind 的 height:100%，
   由 card body 的 flex 分配剩余空间，避免和外层各算一套 vh 导致底部溢出。 */
.code-editor {
  flex: 1 1 auto !important;
  height: auto !important;
  min-height: 0;
  border: 1px solid var(--border-color);
  border-radius: 6px;
  overflow: hidden;
}
/* CodeEditor.vue 内层包装（div.h-full）需撑满，否则 CodeMirror 拿不到高度 */
.code-editor > :deep(*) {
  height: 100%;
}
/* CodeMirror 默认 height:300px，需覆盖为 100% 才能随容器铺满。
   注意：本文件是纯 CSS scoped，:deep() 不能写在嵌套块里，
   否则编译出的选择器会把 data-v 属性插到中间层而失效。 */
.code-editor :deep(.CodeMirror) {
  height: 100% !important;
}
/* CodeMirror 容器在 bordered 模式下带 ant-input class（模拟边框），
   全局 .ant-input 的 height:32px !important 会把它压成单行，这里还原为撑满父级 */
.code-editor :deep(.ant-input) {
  height: 100% !important;
}
/* JSON/YAML 语法高亮 token 配色：与系统语义色一致（键靛蓝/串绿/数橙/布尔紫/注释灰） */
.code-editor :deep(.cm-property),
.code-editor :deep(.cm-variable),
.code-editor :deep(.cm-variable-2),
.code-editor :deep(.cm-def) {
  color: var(--accent);
}
.code-editor :deep(.cm-string),
.code-editor :deep(.cm-string-2) {
  color: var(--hue-green-text);
}
.code-editor :deep(.cm-number) {
  color: var(--hue-orange-text);
}
.code-editor :deep(.cm-atom) {
  color: var(--hue-violet-text);
}
.code-editor :deep(.cm-comment) {
  color: var(--text-muted);
}
.code-editor :deep(.cm-keyword) {
  color: var(--hue-blue-text);
}
.code-editor :deep(.cm-tag) {
  color: var(--hue-red-text);
}
.code-editor :deep(.cm-error) {
  color: var(--hue-red-text);
  text-decoration: underline dotted;
}
/* JSON 键名通常同时带 cm-string + cm-property 双类：显式压成键色（靛蓝），
   与字符串值（绿）区分开 —— 否则键和值同色会让整份 JSON 看起来没有高亮 */
.code-editor :deep(.cm-string.cm-property),
.code-editor :deep(.cm-property.cm-string) {
  color: var(--accent);
}
.editor-area {
  display: flex;
  flex-direction: column;
  height: 100%;
}
.editor-area :deep(.ant-card-body) {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
  padding-bottom: 12px;
}
.file-list {
  height: 100%;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  min-height: 0;
}
/* 左栏与右编辑区同高（.cfg 已撑满 100%），卡片体内滚动直达底部；
   不再用 vh 估高，避免不同分辨率/文件多时左栏高度与右栏不齐 */
.file-list :deep(.ant-card-body) {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding-bottom: 12px;
}
</style>
