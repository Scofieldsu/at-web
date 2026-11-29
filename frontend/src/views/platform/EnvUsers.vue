<template>
  <div class="page env-page">
    <!-- 左列：安装测试版本 + Agent 上线（与右列各自独立，不共用行高） -->
    <div class="env-col">
      <a-card class="theme-card env-cell">
        <template #title><span class="sec-title tint-blue"><DownloadOutlined />安装测试版本</span></template>
        <template #extra>
          <a-tooltip :title="planTip">
            <router-link to="/test/params" class="plan-link">默认取自测试参数 →</router-link>
          </a-tooltip>
        </template>
        <a-form label-align="left" :label-col="{ style: { width: '96px' } }">
          <a-form-item label="平台">
            <a-select v-model:value="install.platform" placeholder="选择平台" style="width: 100%">
              <a-select-option value="platform_a">平台A (platform_a)</a-select-option>
              <a-select-option value="platform_b">平台B (platform_b)</a-select-option>
              <a-select-option value="platform_c">平台C (platform_c)</a-select-option>
              <a-select-option value="platform_d">平台D (platform_d)</a-select-option>
            </a-select>
          </a-form-item>
          <a-form-item label="版本">
            <a-auto-complete
              v-model:value="install.version"
              :options="versionOptions"
              :filter-option="false"
              placeholder="选择或输入版本，如 2.0.1.2"
              style="width: 100%"
              @dropdownVisibleChange="onVersionDropdown"
            >
              <template #notFoundContent>
                <span v-if="versionsLoading">加载中...</span>
                <span v-else>无可用版本，可直接输入</span>
              </template>
            </a-auto-complete>
          </a-form-item>
          <a-form-item label="安装类型">
            <a-select v-model:value="install.install_type" placeholder="选择安装类型" style="width: 100%">
              <a-select-option value="main">main</a-select-option>
              <a-select-option value="full">full</a-select-option>
            </a-select>
          </a-form-item>
          <a-form-item label="下载地址">
            <a-input v-model:value="install.download_url" placeholder="可选，留空则按照平台及版本下载" />
          </a-form-item>
          <a-form-item label="目标机器">
            <MachineSelect v-model:value="install.target_machine" placeholder="可选，留空在本机安装" style="width: 100%" />
          </a-form-item>
          <a-button type="primary" :loading="installing" @click="installVersion">安装测试版本</a-button>
        </a-form>
        <ActionResult v-if="installResult" v-bind="installResult" @close="installResult = null" />
      </a-card>

      <a-card class="theme-card env-cell">
        <template #title><span class="sec-title tint-green"><PoweroffOutlined />Agent 上线</span></template>
        <template #extra>
          <a-tooltip :title="planTip">
            <router-link to="/test/params" class="plan-link">默认取自测试参数 →</router-link>
          </a-tooltip>
        </template>
        <a-form label-align="left" :label-col="{ style: { width: '96px' } }">
          <a-form-item label="平台">
            <a-select v-model:value="agent.platform" placeholder="选择平台" style="width: 100%">
              <a-select-option value="platform_a">平台A (platform_a)</a-select-option>
              <a-select-option value="platform_b">平台B (platform_b)</a-select-option>
              <a-select-option value="platform_c">平台C (platform_c)</a-select-option>
              <a-select-option value="platform_d">平台D (platform_d)</a-select-option>
            </a-select>
          </a-form-item>
          <a-form-item label="店铺">
            <a-select
              v-model:value="agent.shop"
              show-search
              allow-clear
              placeholder="选择或输入店铺"
              style="width: 100%"
              :options="agentShopList.map((s) => ({ label: s, value: s }))"
              @change="onAgentShopChange"
            />
          </a-form-item>
          <a-form-item label="Agent">
            <a-select
              v-model:value="agent.agent"
              show-search
              allow-clear
              placeholder="选择或输入 agent"
              style="width: 100%"
              :options="agentAgentList.map((a) => ({ label: a, value: a }))"
            />
          </a-form-item>
          <a-button type="primary" :loading="onlining" @click="onlineAgent">上线</a-button>
        </a-form>
        <ActionResult v-if="agentResult" v-bind="agentResult" @close="agentResult = null" />
      </a-card>
    </div>

    <!-- 右列：创建浏览器用户 + 已创建用户 -->
    <div class="env-col">
      <a-card class="theme-card env-cell">
        <template #title>
          <div class="hdr">
            <span class="sec-title tint-orange"><UserAddOutlined />创建浏览器用户</span>
          </div>
        </template>
        <a-alert type="info" :closable="false" show-icon style="margin-bottom: 14px">
          <template #icon>
            <!-- 与模拟中控页提示同款：info 蓝感叹号（conn-tip-icon 视觉） -->
            <ExclamationCircleOutlined style="color: var(--hue-blue-text); font-size: 13px" />
          </template>
          <template #message>
            <ul class="create-tips">
              <li>启动 Chrome 浏览器实例并自动登录</li>
              <li>凭证模式读 <code>accounts.yaml</code> 的端口和密码自动填入；扫码模式弹二维码人工扫码</li>
              <li>创建的用户在服务器上，可以在服务器的浏览器上进行下一步操作</li>
            </ul>
          </template>
        </a-alert>

        <a-form label-align="left" :label-col="{ style: { width: '100px' } }">
          <a-form-item label="平台">
            <a-select v-model:value="form.platform" style="width: 100%">
              <a-select-option value="platform_a">平台A (platform_a)</a-select-option>
              <a-select-option value="platform_b">平台B (platform_b)</a-select-option>
              <a-select-option value="platform_c">平台C (platform_c)</a-select-option>
              <a-select-option value="platform_d">平台D (platform_d)</a-select-option>
            </a-select>
            <div class="muted">
              移动端平台请到「<router-link to="/prepare/android-debug">Android 设备</router-link>」页连接 Android 设备后操作。
            </div>
          </a-form-item>
          <a-form-item label="数量">
            <a-input-number v-model:value="form.count" :min="1" :max="50" style="width: 100%" />
          </a-form-item>
          <a-form-item label="登录模式">
            <a-radio-group v-model:value="form.login_mode">
              <a-radio value="credential">凭证自动登录</a-radio>
              <a-radio value="qr">扫码登录</a-radio>
            </a-radio-group>
          </a-form-item>
          <a-form-item v-if="form.login_mode === 'qr'" label="起始端口">
            <a-input-number v-model:value="form.start_port" :min="7000" :max="65535" style="width: 100%" />
            <div class="muted" style="font-size: 12px; margin-top: 4px">
              从该端口起连续分配 count 个端口
            </div>
          </a-form-item>
          <a-form-item>
            <a-button
              type="primary"
              :loading="creating"
              :disabled="!form.platform || !form.count"
              @click="createUsers"
            >
              创建用户
            </a-button>
          </a-form-item>
        </a-form>

        <ActionResult v-if="createResult" v-bind="createResult" @close="createResult = null" />
      </a-card>

      <a-card class="theme-card env-cell env-users">
        <template #title>
          <div class="hdr">
            <span class="sec-title tint-purple"><UsergroupAddOutlined />已创建的用户</span>
            <div>
              <a-select
                v-model:value="userFilterPlatform"
                style="width: 130px; margin-right: 8px"
                placeholder="全部平台"
                allow-clear
                @change="loadUsers"
              >
                <a-select-option value="platform_a">平台A</a-select-option>
                <a-select-option value="platform_b">平台B</a-select-option>
                <a-select-option value="platform_c">平台C</a-select-option>
                <a-select-option value="platform_d">平台D</a-select-option>
              </a-select>
              <a-button :loading="loadingUsers" size="small" @click="loadUsers">刷新</a-button>
            </div>
          </div>
        </template>

        <a-table
          :data-source="users"
          :columns="userColumns"
          :pagination="false"
          row-key="port"
          size="small"
          class="theme-table"
          :locale="{ emptyText: '暂无已创建的用户' }"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'logged_in'">
              <a-tag :class="record.logged_in ? 'tag-online' : 'tag-offline'">
                {{ record.logged_in ? '在线' : '离线' }}
              </a-tag>
            </template>
            <template v-else-if="column.key === 'platform'">
              {{ platformLabel(record.platform_type) }}
            </template>
          </template>
        </a-table>
      </a-card>
    </div>
  </div>
</template>

<script lang="ts" setup>
  defineOptions({ name: 'EnvUsers' });
  import { ref, reactive, computed, watch, onMounted } from 'vue';
  import { message } from 'ant-design-vue';
  import { DownloadOutlined, ExclamationCircleOutlined, PoweroffOutlined, UserAddOutlined, UsergroupAddOutlined } from '@ant-design/icons-vue';
  import http from '@/api/platform/http';
  import ActionResult from './components/ActionResult.vue';
  import MachineSelect from './components/MachineSelect.vue';
  import { platformName } from './settings/common';

  // ── 执行结果摘要 ──────────────────────────────────────
  interface ResultView {
    ok: boolean;
    warn?: boolean;
    title: string;
    lines: string[];
    raw: unknown;
  }
  type Step = { step?: string; success?: boolean; detail?: unknown };

  function detailText(d: unknown) {
    if (d === undefined || d === null || d === '') return '';
    const s = typeof d === 'string' ? d : JSON.stringify(d);
    return `（${s.length > 160 ? `${s.slice(0, 160)}…` : s}）`;
  }

  /** 安装的 steps：列出失败的步骤，再给总步数和停在哪一步 */
  function stepLines(steps: unknown, ok: boolean): string[] {
    const list = (Array.isArray(steps) ? steps : []) as Step[];
    const bad = list.filter((s) => s.success === false);
    const lines = bad.slice(0, 3).map((s) => `失败：${s.step || '-'}${detailText(s.detail)}`);
    if (bad.length > 3) lines.push(`另有 ${bad.length - 3} 条，见原始返回`);
    if (list.length) {
      const last = list[list.length - 1]?.step;
      lines.push(`共 ${list.length} 步${!ok && last ? `，停在「${last}」` : ''}`);
    }
    return lines;
  }

  // ── 测试参数（默认值来源，与测试参数页同一接口） ─────────
  const planData = ref<Record<string, any>>({});
  const planEnv = ref('');
  const planTip = computed(
    () => `字段默认带入「测试参数」${planEnv.value ? `（${planEnv.value} 环境）` : ''}里该平台的值，这里改了不会写回`,
  );
  const planOf = (platform: string): Record<string, string> => planData.value[platform] || {};

  async function loadPlan() {
    try {
      const { data } = await http.get('/plan/');
      planData.value = data?.plan || {};
      planEnv.value = data?.env || '';
    } catch {
      planData.value = {};
    }
  }

  // ── 测试版本安装 ──────────────────────────────────────
  const install = ref<any>({
    platform: 'platform_a',
    version: '',
    install_type: 'main',
    download_url: '',
    target_machine: '',
  });
  const installing = ref(false);
  const installResult = ref<ResultView | null>(null);

  const INSTALL_PLAN_DEFAULTS = { install_type: 'main', download_url: '', target_machine: '' };
  type InstallPlanKey = keyof typeof INSTALL_PLAN_DEFAULTS;
  // 上次从测试参数写入的值：字段仍等于它说明没手动改过，切平台时换成新平台的值；手动改过的保留
  const installApplied: Partial<Record<InstallPlanKey, string>> = {};

  function applyPlanToInstall() {
    const p = planOf(install.value.platform);
    install.value.version = p.version || '';
    for (const k of Object.keys(INSTALL_PLAN_DEFAULTS) as InstallPlanKey[]) {
      const last = installApplied[k] ?? INSTALL_PLAN_DEFAULTS[k];
      if ((install.value[k] ?? '') !== last) continue;
      install.value[k] = p[k] || INSTALL_PLAN_DEFAULTS[k];
      installApplied[k] = install.value[k];
    }
  }

  const versionOptions = ref<{ value: string }[]>([]);
  const versionsLoading = ref(false);

  async function loadVersions() {
    if (!install.value.platform) return;
    versionsLoading.value = true;
    try {
      const { data } = await http.get('/env/versions', {
        params: { platform: install.value.platform },
      });
      const versions: string[] = data.versions || [];
      versionOptions.value = versions.map((v) => ({ value: v }));
    } catch (e: any) {
      versionOptions.value = [];
      message.error(e.response?.data?.error || '获取版本列表失败');
    } finally {
      versionsLoading.value = false;
    }
  }

  function onVersionDropdown(open: boolean) {
    if (open && versionOptions.value.length === 0) loadVersions();
  }

  watch(
    () => install.value.platform,
    () => {
      versionOptions.value = [];
      applyPlanToInstall();
      loadVersions();
    },
  );

  async function installVersion() {
    if (!install.value.platform || !install.value.version) {
      message.warning('平台和版本为必填');
      return;
    }
    installing.value = true;
    const req = { ...install.value };
    const target = req.target_machine ? `目标 ${req.target_machine}` : '本机';
    const head = `${platformName(req.platform)} ${req.version} · ${req.install_type} · ${target}`;
    try {
      const { data } = await http.post('/env/install-rpa', req);
      const ok = !!data.success;
      installResult.value = {
        ok,
        title: ok ? '测试版本安装成功' : '安装失败',
        lines: [
          head,
          ...(ok && data.version ? [`安装后版本 ${data.version}`] : []),
          ...(!ok && data.error ? [String(data.error)] : []),
          ...stepLines(data.steps, ok),
        ],
        raw: data,
      };
      ok ? message.success('测试版本安装成功') : message.error(data.error || '安装失败');
    } catch (e: any) {
      const body = e.response?.data || { error: String(e) };
      installResult.value = {
        ok: false,
        title: '安装失败',
        lines: [head, ...(body.error ? [String(body.error)] : []), ...stepLines(body.steps, false)],
        raw: body,
      };
      message.error(e.response?.data?.error || '安装请求失败');
    } finally {
      installing.value = false;
    }
  }

  // ── Agent 上线 ────────────────────────────────────────
  const agent = ref<any>({ platform: 'platform_a', shop: '', agent: '' });
  const onlining = ref(false);
  const agentResult = ref<ResultView | null>(null);
  const planOptions = ref<any>({});

  const agentShopList = computed(() =>
    Object.keys(planOptions.value[agent.value.platform] || {}),
  );
  const agentAgentList = computed(() => {
    const shops = planOptions.value[agent.value.platform] || {};
    const shop = agent.value.shop;
    if (shop && shops[shop]) return shops[shop];
    return [...new Set(Object.values(shops).flat())] as string[];
  });

  function onAgentShopChange() {
    if (agent.value.agent && !agentAgentList.value.includes(agent.value.agent)) {
      agent.value.agent = '';
    }
  }

  async function loadAgentOptions() {
    try {
      const { data } = await http.get('/plan/options');
      planOptions.value = data.options ?? data ?? {};
    } catch (e) {
      planOptions.value = {};
    }
  }

  /** 测试参数里该平台的店铺 / agent */
  function applyPlanToAgent() {
    const p = planOf(agent.value.platform);
    agent.value.shop = p.shop || '';
    agent.value.agent = p.agent || '';
  }

  watch(() => agent.value.platform, applyPlanToAgent);

  async function onlineAgent() {
    if (!agent.value.platform || !agent.value.shop || !agent.value.agent) {
      message.warning('平台、店铺、Agent 为必填');
      return;
    }
    onlining.value = true;
    const head = `${platformName(agent.value.platform)} · ${agent.value.shop} · ${agent.value.agent}`;
    try {
      const { data } = await http.post('/env/online-agent', agent.value);
      const ok = !!data.success;
      agentResult.value = {
        ok,
        title: ok ? '上线成功' : '上线失败',
        lines: [head, ...(!ok && data.error ? [String(data.error)] : []), ...stepLines(data.steps, ok)],
        raw: data,
      };
      ok ? message.success('上线成功') : message.error(data.error || '上线失败');
    } catch (e: any) {
      const body = e.response?.data || { error: String(e) };
      agentResult.value = {
        ok: false,
        title: '上线失败',
        lines: [head, ...(body.error ? [String(body.error)] : []), ...stepLines(body.steps, false)],
        raw: body,
      };
      message.error(e.response?.data?.error || '上线请求失败');
    } finally {
      onlining.value = false;
    }
  }

  // ── 创建浏览器用户 ────────────────────────────────────
  const PLATFORM_LABELS: Record<number, string> = {
    1: '平台B', 2: '平台A', 3: '平台D', 4: '平台C',
  };

  const form = reactive<any>({
    platform: 'platform_a',
    count: 1,
    login_mode: 'credential',
    start_port: 7000,
  });

  const creating = ref(false);
  const createResult = ref<ResultView | null>(null);

  const users = ref<any[]>([]);
  const loadingUsers = ref(false);
  const userFilterPlatform = ref('');

  const userColumns = [
    {
      title: '端口', dataIndex: 'port', key: 'port', width: 90,
      sorter: (a: any, b: any) => Number(a.port) - Number(b.port),
    },
    { title: '用户名', dataIndex: 'username', key: 'username', width: 200, ellipsis: true },
    {
      title: '平台', key: 'platform', width: 90,
      sorter: (a: any, b: any) =>
        String(platformLabel(a.platform_type)).localeCompare(String(platformLabel(b.platform_type))),
    },
    {
      title: '在线状态', key: 'logged_in', width: 100,
      sorter: (a: any, b: any) => Number(!!b.logged_in) - Number(!!a.logged_in),
    },
  ];

  function platformLabel(type: number) {
    return PLATFORM_LABELS[type] || `平台${type}`;
  }

  async function createUsers() {
    if (!form.platform || !form.count) {
      message.warning('请填写平台和数量');
      return;
    }
    creating.value = true;
    createResult.value = null;
    try {
      const payload: any = {
        platform: form.platform,
        count: form.count,
        login_mode: form.login_mode,
      };
      if (form.login_mode === 'qr') payload.start_port = form.start_port;

      const { data } = await http.post('/env/create-users', payload, { timeout: 900000 });
      const created = (data.users || []).map((u: { port: number }) => u.port).join('、');
      createResult.value = {
        ok: !!data.success,
        title: data.success ? `成功创建 ${data.users?.length || 0} 个用户` : '创建失败',
        lines: [
          ...(created ? [`端口：${created}`] : []),
          ...(!data.success && data.error ? [String(data.error)] : []),
        ],
        raw: data,
      };
      if (data.success) {
        message.success(`成功创建 ${data.users?.length || 0} 个用户`);
        await loadUsers();
      } else {
        message.error(data.error || '创建失败');
      }
    } catch (e: any) {
      const body = e.response?.data || { error: String(e) };
      createResult.value = {
        ok: false,
        title: '创建失败',
        lines: body.error ? [String(body.error)] : [],
        raw: body,
      };
      message.error(body.error || '创建请求失败');
    } finally {
      creating.value = false;
    }
  }

  async function loadUsers() {
    loadingUsers.value = true;
    try {
      await http.post('/env/users/rescan').catch(() => {
        // 扫描失败不阻塞列表加载
      });

      const params: any = {};
      if (userFilterPlatform.value) params.platform = userFilterPlatform.value;
      const { data } = await http.get('/env/users', { params });
      users.value = Array.isArray(data?.users) ? data.users : [];
    } catch (e: any) {
      message.error('加载用户列表失败');
    } finally {
      loadingUsers.value = false;
    }
  }

  onMounted(async () => {
    loadUsers();
    loadAgentOptions();
    // 先拿到测试参数再填默认值
    await loadPlan();
    applyPlanToInstall();
    applyPlanToAgent();
    loadVersions();
  });
</script>

<style scoped>
.page {
  padding: 16px;
}
/* 左列略窄（安装/Agent），右列略宽（创建/列表）；两列各自从上往下排，互不对齐行高 */
.env-page {
  display: grid;
  grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
  gap: 16px;
  align-items: start;
}
.env-col {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}
@media (max-width: 1100px) {
  .env-page {
    grid-template-columns: minmax(0, 1fr);
  }
}
/* 表单控件宽度收窄：下拉/输入/数字框等以适合尺寸为主，不撑满整卡 */
.env-cell :deep(.ant-form-item-control-input-content) {
  max-width: 340px;
}
/* 已创建用户的筛选下拉保持窄宽度 */
.env-users .ant-select {
  max-width: 160px;
}
.plan-link {
  font-size: 12px;
  font-weight: normal;
}
.hdr {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  row-gap: 6px;
  column-gap: 12px;
}
/* 标题不收缩不换行：避免右侧筛选/刷新控件变宽时挤压标题导致左移/截断 */
.hdr .sec-title {
  flex-shrink: 0;
  white-space: nowrap;
  min-width: 0;
}
/* 右侧操作区（筛选下拉 + 刷新）整体不收缩 */
.hdr > div {
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
  min-width: 0;
}
.muted {
  color: var(--text-muted);
}
.create-tips {
  margin: 0;
  padding-left: 16px;
  color: var(--text-secondary);
  line-height: 1.8;
}
.create-tips li::marker {
  color: var(--text-muted);
}
.create-tips code {
  padding: 1px 5px;
  border-radius: 4px;
  background: rgba(var(--fg-rgb), 0.06);
  color: var(--text-primary);
  font-size: 12px;
}
/* 在线/离线状态：与全系统语义色一致（绿 success / 红 error，浅色底不突兀） */
.tag-online {
  color: var(--hue-green-text);
  background: rgba(var(--hue-green-rgb), 0.12);
  border-color: rgba(var(--hue-green-rgb), 0.35);
}
.tag-offline {
  color: var(--hue-red-text);
  background: rgba(var(--hue-red-rgb), 0.12);
  border-color: rgba(var(--hue-red-rgb), 0.35);
}
</style>
