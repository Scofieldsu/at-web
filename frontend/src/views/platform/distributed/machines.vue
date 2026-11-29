<template>
  <div class="page">
    <!-- 状态条：汇总 + 远程版本 + 操作 -->
    <div class="status-bar">
      <span class="stat"><CloudServerOutlined />共 <span class="strong">{{ summary.total }}</span> 台</span>
      <span class="stat"><span class="dot" :class="summary.online ? 'ok' : ''" />在线 {{ summary.online }}</span>
      <span class="stat"><span class="dot" :class="summary.offline ? 'bad' : ''" />离线 {{ summary.offline }}</span>
      <span class="stat text-muted">空闲 {{ summary.idle }} · 运行中 {{ summary.busy }}</span>
      <a-tooltip :title="versionState.tip">
        <span class="stat">
          <span class="dot" :class="versionState.cls" />代码版本
          <span :class="{ 'err': versionState.cls === 'bad', 'warn-text': versionState.cls === 'warn' }">
            {{ versionState.text }}
          </span>
        </span>
      </a-tooltip>
      <span v-if="remoteHash" class="stat text-muted">
        origin/main
        <a-tag color="blue" class="m-0">{{ remoteHash }}</a-tag>
        {{ remoteVersion?.commit_date }}
      </span>
      <span class="grow" />
      <span class="hint">每 60 秒自动刷新 · 最后刷新 {{ lastRefreshTime }}</span>
      <a-button size="small" :loading="loading" @click="refreshMachines"><ReloadOutlined />刷新</a-button>
      <a-tooltip :title="outdated.length ? '' : '没有与 origin/main 不一致的在线机器'">
        <a-button size="small" class="btn-soft-orange" :disabled="!outdated.length" @click="openBatch">
          <CloudSyncOutlined />批量更新{{ outdated.length ? `（${outdated.length}）` : '' }}
        </a-button>
      </a-tooltip>
      <a-button type="primary" size="small" @click="showAddModal"><PlusOutlined />添加机器</a-button>
    </div>

    <!-- 机器列表 -->
    <a-card class="theme-card table-card">
      <div class="filter-bar">
        <SegTabs
          :value="statusFilter"
          :options="statusOptions"
          size="small"
          @update:value="(v: string) => (statusFilter = v as StatusFilter)"
        />
        <a-select
          v-model:value="envFilter"
          size="small"
          allow-clear
          placeholder="全部环境"
          class="env-filter"
          :options="envFilterOptions"
        />
        <a-input v-model:value="keyword" size="small" allow-clear placeholder="搜索 IP / 备注 / 主机名" class="kw-input">
          <template #prefix><SearchOutlined /></template>
        </a-input>
        <span v-if="filterActive" class="text-xs text-muted">
          显示 {{ filteredMachines.length }} / {{ machines.length }}
          <a-button type="link" size="small" class="link-btn" @click="clearFilters">清除</a-button>
        </span>
        <span class="grow" />
        <SegTabs
          :value="density"
          :options="densityOptions"
          size="small"
          @update:value="(v: string) => (density = v as Density)"
        />
      </div>

      <a-table
        :columns="columns"
        :data-source="filteredMachines"
        :loading="loading"
        :pagination="false"
        :scroll="{ x: 1100 }"
        row-key="id"
        :size="dense ? 'small' : 'middle'"
        :class="{ dense }"
      >
        <template #emptyText>
          <a-empty v-if="!loaded" :image="Empty.PRESENTED_IMAGE_SIMPLE" description="正在读取机器列表" />
          <a-empty v-else-if="!machines.length" description="还没有登记测试机器">
            <a-button type="primary" size="small" @click="showAddModal"><PlusOutlined />添加机器</a-button>
          </a-empty>
          <a-empty v-else :image="Empty.PRESENTED_IMAGE_SIMPLE" description="没有符合筛选条件的机器">
            <a-button size="small" @click="clearFilters">清除筛选</a-button>
          </a-empty>
        </template>

        <template #bodyCell="{ column, record }">
          <!-- 状态（含当前任务）：运行中 / 空闲 / 离线 / 超时 / 异常 -->
          <template v-if="column.key === 'status'">
            <div class="cell-flex">
              <span class="status-dot" :class="`dot-${record.status}`" />
              <a-tooltip :title="stateTip(record)">
                <a-tag :color="stateColor(record)" class="m-0">{{ stateText(record) }}</a-tag>
              </a-tooltip>
            </div>
            <div v-if="record.current_task" class="task-line">
              <span class="text-xs ellipsis" :title="record.current_task.name">{{ record.current_task.name }}</span>
              <a-button type="link" size="small" class="link-btn" @click="gotoMonitor(record.current_task.task_id)">
                查看日志
              </a-button>
            </div>
            <div v-if="record.error && !dense" class="text-xs text-danger mt-1">
              {{ record.error }}
            </div>
          </template>

          <!-- 机器 -->
          <template v-else-if="column.key === 'machine'">
            <div class="machine-cell" :class="{ inline: dense }">
              <span class="strong">{{ record.hostname || '-' }}</span>
              <!-- IP 编辑：非本机可双击 IP 改，回车保存（二次确认），Esc 取消 -->
              <div class="ip-row">
                <template v-if="editingIpId === record.id">
                  <a-input
                    v-model:value="ipDraft"
                    autofocus
                    size="small"
                    :disabled="savingIp"
                    placeholder="新 IP"
                    class="ip-input"
                    @press-enter="confirmSaveIp(record)"
                    @keyup.esc="cancelIp"
                  />
                </template>
                <template v-else>
                  <div
                    class="text-xs"
                    :class="record.is_local ? 'local-red' : 'text-muted ip-editable'"
                    :title="record.is_local ? '本机 IP 自动维护' : '双击修改 IP'"
                    @dblclick="!record.is_local && startEditIp(record)"
                  >{{ record.ip }}:{{ record.port }}</div>
                </template>
              </div>
              <!-- 本机标记与备注标签并存：ip/hostname 自动维护，备注仍可自己改 -->
              <a-tag v-if="record.is_local" color="blue" class="m-0" title="本机 IP 自动识别">
                {{ dense ? '本机' : '本机 · IP 自动识别' }}
              </a-tag>
              <div class="label-row">
                <template v-if="editingLabelId === record.id">
                  <a-input
                    v-model:value="labelDraft"
                    autofocus
                    size="small"
                    :maxlength="MAX_LABEL_LEN"
                    :disabled="savingLabel"
                    placeholder="备注，留空清除"
                    class="label-input"
                    @press-enter="confirmSaveLabel(record)"
                    @keyup.esc="cancelLabel"
                  />
                </template>
                <!-- 双击标签直接修改备注：回车保存（二次确认），Esc 取消 -->
                <template v-else>
                  <a-tag
                    v-if="record.label"
                    :class="['label-tag', 'm-0', { 'local-label': record.is_local }]"
                    title="双击修改备注"
                    @dblclick="startEditLabel(record)"
                  >
                    {{ record.label }}
                  </a-tag>
                  <span
                    v-else
                    class="text-xs text-muted label-empty"
                    title="双击添加备注"
                    @dblclick="startEditLabel(record)"
                  >无备注</span>
                </template>
              </div>
            </div>
          </template>

          <!-- 环境：tag 展示，点击弹确认切换（在线才可改；运行中任务禁改，避免影响正在跑的用例） -->
          <template v-else-if="column.key === 'env'">
            <a-tag
              v-if="isMachineOnline(record)"
              :color="record.env === 'dev' ? 'success' : record.env ? 'purple' : 'default'"
              class="clickable"
              :title="envTagTitle(record)"
              @click="onEnvTagClick(record)"
            >
              {{ record.env || '未知' }}
            </a-tag>
            <span v-else class="text-muted" title="机器离线，无法读取环境">未知</span>
          </template>

          <!-- 代码版本 -->
          <template v-else-if="column.key === 'version'">
            <template v-if="record.git_info && record.git_info.commit_hash">
              <div class="cell-flex">
                <a-tag
                  color="blue"
                  class="m-0"
                  :title="dense ? `${record.git_info.branch || ''} · ${record.git_info.commit_date || ''}` : ''"
                >{{ record.git_info.commit_hash }}</a-tag>
                <span v-if="!dense" class="text-xs text-muted">{{ record.git_info.branch }}</span>
                <ExclamationCircleOutlined
                  v-if="getVersionStatus(record) === 'mismatch'"
                  class="version-icon text-danger clickable"
                  title="代码版本与远程不一致，点击查看差异"
                  @click="showDiffModal(record)"
                />
                <ExclamationCircleOutlined
                  v-else-if="getVersionStatus(record) === 'uncommitted'"
                  class="version-icon text-warning clickable"
                  title="有未提交的修改，点击查看差异"
                  @click="showDiffModal(record)"
                />
              </div>
              <template v-if="!dense">
                <div class="text-xs text-muted mt-1">
                  {{ record.git_info.commit_date }}
                </div>
                <a-tag
                  v-if="record.git_info.has_uncommitted_changes"
                  color="warning"
                  class="mt-1"
                >
                  有未提交修改
                </a-tag>
              </template>
            </template>
            <span v-else class="text-muted">未知</span>
          </template>

          <!-- 资源 -->
          <template v-else-if="column.key === 'resources'">
            <a-tooltip v-if="dense" :title="resourceTip(record)">
              <div class="res-inline">
                <span>CPU <span :class="levelClass(record.cpu_percent)">{{ record.cpu_percent ?? '-' }}%</span></span>
                <span>内存 <span :class="levelClass(record.memory_percent)">{{ record.memory_percent ?? '-' }}%</span></span>
                <span>磁盘 <span :class="levelClass(record.disk_percent)">{{ record.disk_percent ?? '-' }}%</span></span>
              </div>
            </a-tooltip>
            <template v-else>
              <div
                class="resource-overview"
                :title="record.cpu_model ? `CPU 型号：${record.cpu_model}` : ''"
              >
                <span v-if="record.cpu_cores">{{ record.cpu_cores }} 核</span>
                <span v-else class="text-muted">- 核</span>
                <span v-if="record.memory_total_gb"> · {{ record.memory_total_gb }} GB</span>
                <span v-else class="text-muted"> · - GB</span>
                <span v-if="record.disk_total_gb"> · {{ record.disk_total_gb }} GB</span>
                <span v-else class="text-muted"> · - GB</span>
              </div>
              <div class="resource-row">
                <span class="resource-label">CPU</span>
                <a-progress
                  :percent="record.cpu_percent"
                  :stroke-color="progressColor(record.cpu_percent)"
                  size="small"
                />
              </div>
              <div class="resource-row">
                <span class="resource-label">内存</span>
                <a-progress
                  :percent="record.memory_percent"
                  :stroke-color="progressColor(record.memory_percent)"
                  size="small"
                />
              </div>
              <div class="resource-row">
                <span class="resource-label">磁盘</span>
                <a-progress
                  :percent="record.disk_percent"
                  :stroke-color="progressColor(record.disk_percent)"
                  size="small"
                />
              </div>
            </template>
          </template>

          <!-- 关键服务 -->
          <template v-else-if="column.key === 'services'">
            <div v-if="dense" class="cell-flex wrap">
              <span class="cell-flex">
                <span class="service-dot" :class="record.services?.mitmproxy ? 'dot-ok' : 'dot-off'" />
                <span class="text-xs">mitmproxy</span>
              </span>
              <span v-if="record.services?.minio" class="cell-flex">
                <span class="service-dot dot-ok" />
                <span class="text-xs">MinIO</span>
              </span>
              <span class="text-xs text-muted" title="Python 进程数">py {{ record.services?.python_processes ?? '-' }}</span>
            </div>
            <template v-else>
              <div class="cell-flex">
                <span
                  class="service-dot"
                  :class="record.services?.mitmproxy ? 'dot-ok' : 'dot-off'"
                />
                <span class="text-xs">mitmproxy</span>
              </div>
              <!-- 只有装了 MinIO 的机器才显示 MinIO 行 -->
              <div v-if="record.services?.minio" class="cell-flex mt-1">
                <span class="service-dot dot-ok" />
                <span class="text-xs">MinIO</span>
              </div>
              <div class="text-xs text-muted mt-1">
                Python 进程: {{ record.services?.python_processes ?? '-' }}
              </div>
            </template>
          </template>

          <!-- 操作 -->
          <template v-else-if="column.key === 'action'">
            <div class="action-row">
              <a-tooltip :title="isIdle(record) ? '跳到执行用例并预选这台机器' : '机器离线或有运行中的任务'">
                <a-button
                  type="primary"
                  size="small"
                  :disabled="!isIdle(record)"
                  @click="gotoSubmit(record)"
                >
                  用它执行用例
                </a-button>
              </a-tooltip>
              <a-dropdown trigger="click">
                <a-button size="small">
                  <MoreOutlined />
                </a-button>
                <template #overlay>
                  <a-menu @click="({ key }) => handleActionMenu(key, record)">
                    <a-menu-item key="update" :disabled="!isIdle(record)">
                      更新服务
                    </a-menu-item>
                    <a-menu-item v-if="!record.is_local" key="remove" danger>
                      移除
                    </a-menu-item>
                  </a-menu>
                </template>
              </a-dropdown>
            </div>
          </template>
        </template>
      </a-table>
    </a-card>

    <!-- 批量更新：先勾选确认，再逐台调用更新接口 -->
    <a-modal
      v-model:open="batchVisible"
      title="批量更新版本不一致的机器"
      width="760px"
      :mask-closable="!batchRunning"
      :closable="!batchRunning"
      :keyboard="!batchRunning"
      @after-close="onBatchClosed"
    >
      <template v-if="batchPhase === 'confirm'">
        <a-alert type="warning" show-icon class="mb-3">
          <template #message>
            每台机器会依次执行：停止服务 → 拉取最新代码 → 构建前端 → 重启服务，更新期间该机器不可用。
          </template>
          <template #description>
            这里只列出在线且与 origin/main（{{ remoteHash }}）不一致的机器，有运行中任务的不能勾选。
            本机排在最后，更新本机时控制台会短暂断开。
          </template>
        </a-alert>
        <a-checkbox-group v-model:value="batchPicked" class="batch-list">
          <div v-for="m in batchCandidates" :key="m.id" class="batch-row">
            <a-checkbox :value="m.id" :disabled="!isIdle(m)">
              <span class="strong">{{ machineName(m) }}</span>
              <span class="text-xs text-muted ml-2">{{ m.ip }}:{{ m.port }}</span>
              <a-tag v-if="m.is_local" color="blue" class="ml-2">本机</a-tag>
            </a-checkbox>
            <span class="grow" />
            <span class="text-xs text-muted">{{ m.git_info?.commit_hash }} → {{ remoteHash }}</span>
            <span v-if="m.current_task" class="text-xs warn-text">运行中，跳过</span>
          </div>
        </a-checkbox-group>
      </template>

      <template v-else>
        <a-progress
          :percent="batchPercent"
          :status="batchRunning ? 'active' : batchFailed ? 'exception' : 'success'"
        />
        <div class="text-xs text-muted mb-2">
          已处理 {{ batchDone }} / {{ batchItems.length }}。下发成功后机器会自行更新并重启，几分钟后刷新列表确认版本。
        </div>
        <div class="batch-list">
          <div v-for="item in batchItems" :key="item.id" class="batch-row">
            <span class="dot" :class="BATCH_DOT[item.state]" />
            <span class="strong">{{ item.name }}</span>
            <span class="text-xs text-muted">{{ item.addr }}</span>
            <span class="batch-state" :class="BATCH_TEXT_CLS[item.state]">{{ item.text }}</span>
          </div>
        </div>
      </template>

      <template #footer>
        <template v-if="batchPhase === 'confirm'">
          <a-button @click="batchVisible = false">取消</a-button>
          <a-button type="primary" danger :disabled="!batchPickedIdle.length" @click="runBatch">
            确认更新 {{ batchPickedIdle.length }} 台
          </a-button>
        </template>
        <template v-else>
          <a-button :disabled="batchRunning" :loading="loading" @click="refreshMachines">刷新机器列表</a-button>
          <a-button type="primary" :disabled="batchRunning" @click="batchVisible = false">关闭</a-button>
        </template>
      </template>
    </a-modal>

    <!-- 添加机器 -->
    <a-modal
      v-model:open="addVisible"
      title="添加测试机器"
      :confirm-loading="addLoading"
      @ok="handleAdd"
    >
      <a-form :label-col="{ span: 6 }">
        <a-form-item label="IP 地址" required>
          <a-input v-model:value="addForm.ip" placeholder="10.0.0.20" />
        </a-form-item>
        <a-form-item label="端口">
          <a-input-number
            v-model:value="addForm.port"
            :min="1"
            :max="65535"
            style="width: 100%"
          />
        </a-form-item>
        <a-form-item label="主机名">
          <a-input v-model:value="addForm.hostname" placeholder="留空则自动探测" />
        </a-form-item>
        <a-form-item label="标签">
          <a-input v-model:value="addForm.label" placeholder="如：物理机1" />
        </a-form-item>
      </a-form>
      <a-alert
        type="info"
        show-icon
        message="目标机器需已启动本项目服务（默认 5000 端口）并放通防火墙。"
      />
    </a-modal>

    <!-- 更新服务 -->
    <a-modal
      v-model:open="updateVisible"
      :title="`更新服务 - ${updateTarget?.hostname || updateTarget?.ip}`"
      width="800px"
      :confirm-loading="updateStarting"
      :ok-text="updateStarted ? '关闭' : '确认更新'"
      :cancel-text="updateStarted ? null : '取消'"
      @ok="updateStarted ? (updateVisible = false) : handleUpdate()"
    >
      <template v-if="!updateStarted">
        <a-alert type="warning" show-icon class="mb-3">
          <template #message>
            <div class="strong">更新操作将执行以下步骤：</div>
            <ol class="mt-2 ml-4">
              <li>停止当前服务（mitmweb + Flask）</li>
              <li>拉取最新代码（git pull）</li>
              <li>重新构建前端（web-vben）</li>
              <li>重启服务</li>
            </ol>
            <div class="mt-2 text-danger strong">
              更新期间该机器将无法响应请求，已在运行的任务会被中断。
            </div>
          </template>
        </a-alert>

        <a-alert
          v-if="updateTarget?.is_local"
          type="info"
          show-icon
          class="mb-3"
          message="本机更新说明"
        >
          <template #description>
            <div>更新进程会以孤儿模式运行，即使当前控制台断开连接也不会中断。</div>
            <div class="mt-1">
              服务重启后可通过「刷新」按钮查看更新结果，或在下方日志中查看进度。
            </div>
          </template>
        </a-alert>

        <div v-if="!updatePrivilegeOk" class="mb-3">
          <a-alert type="error" show-icon>
            <template #message>
              <div class="strong">权限不足</div>
              <div class="mt-1">
                服务未以管理员权限运行，无法执行更新操作。请以管理员身份重启服务后重试。
              </div>
            </template>
          </a-alert>
        </div>
      </template>

      <template v-else>
        <a-alert
          :type="updateStatus === 'running' ? 'info' : updateStatus === 'success' ? 'success' : 'error'"
          show-icon
          class="mb-3"
        >
          <template #message>
            <span v-if="updateStatus === 'running'">更新进行中...</span>
            <span v-else-if="updateStatus === 'success'">更新完成</span>
            <span v-else>更新失败</span>
          </template>
          <template v-if="updateError" #description>{{ updateError }}</template>
        </a-alert>

        <div class="update-log-container">
          <div class="log-header">
            <span class="strong">更新日志</span>
            <a-button
              v-if="updateStatus === 'running'"
              type="link"
              size="small"
              :loading="updateLogLoading"
              @click="fetchUpdateLog"
            >
              刷新
            </a-button>
          </div>
          <div class="log-content">
            <pre v-if="updateLogLines.length > 0">{{ updateLogLines.join('') }}</pre>
            <div v-else class="text-muted text-center">暂无日志</div>
          </div>
        </div>
      </template>
    </a-modal>

    <!-- 切换环境 -->
    <a-modal
      v-model:open="envPicking"
      title="切换环境"
      :width="360"
      ok-text="确认切换"
      cancel-text="取消"
      @ok="doSetEnv"
      @cancel="cancelEnvPick"
    >
      <div class="mb-2">
        目标机器：<span class="strong">{{ envPickMachine?.hostname || envPickMachine?.ip || '-' }}</span>
        <span class="text-muted ml-2">当前：{{ envPickMachine?.env || '未知' }}</span>
      </div>
      <a-radio-group v-model:value="envPick" class="env-pick">
        <a-radio v-for="e in envOptions" :key="e" :value="e">
          <a-tag :color="ENV_COLORS[e] || 'default'" class="m-0">{{ e }}</a-tag>
          <span v-if="e === envPickMachine?.env" class="text-muted">（当前）</span>
        </a-radio>
      </a-radio-group>
      <p class="text-xs text-muted env-pick-note">只影响该机之后提交的任务，运行中任务不受影响。</p>
    </a-modal>

    <!-- 代码差异 -->
    <a-modal
      v-model:open="diffVisible"
      :title="`代码差异 - ${diffTarget?.hostname || diffTarget?.ip}`"
      width="900px"
      :footer="null"
    >
      <a-spin :spinning="diffLoading">
        <template v-if="!diffLoading && diffData">
          <a-alert
            v-if="diffData.local_hash && diffData.remote_hash"
            :type="diffData.behind > 0 || diffData.has_uncommitted ? 'warning' : 'info'"
            show-icon
            class="mb-3"
          >
            <template #message>
              <div class="strong">版本对比</div>
              <div class="mt-1">
                本地：<a-tag color="blue">{{ diffData.local_hash }}</a-tag>
                <span v-if="diffData.behind > 0" class="text-danger ml-2">
                  落后 origin/main {{ diffData.behind }} 个提交
                </span>
                <span v-else-if="diffData.ahead > 0" class="text-success ml-2">
                  领先 origin/main {{ diffData.ahead }} 个提交
                </span>
                <span v-else class="text-success ml-2">与 origin/main 一致</span>
              </div>
              <div class="mt-1">
                远程：<a-tag color="blue">{{ diffData.remote_hash }}</a-tag>
              </div>
            </template>
          </a-alert>

          <a-tabs v-if="diffData.commits.length > 0 || diffData.has_uncommitted">
            <a-tab-pane v-if="diffData.commits.length > 0" key="commits" tab="缺失的提交">
              <div class="commits-list">
                <div
                  v-for="commit in diffData.commits"
                  :key="commit.hash"
                  class="commit-item"
                >
                  <div class="commit-header">
                    <a-tag color="blue">{{ commit.hash }}</a-tag>
                    <span class="commit-author">{{ commit.author }}</span>
                    <span class="commit-date">{{ commit.date }}</span>
                  </div>
                  <div class="commit-message">{{ commit.message }}</div>
                </div>
              </div>
            </a-tab-pane>

            <a-tab-pane
              v-if="diffData.has_uncommitted"
              key="uncommitted"
              tab="未提交的修改"
            >
              <div v-if="diffData.untracked_files.length > 0" class="mb-3">
                <div class="strong mb-2">未跟踪的文件：</div>
                <div class="untracked-files">
                  <div
                    v-for="file in diffData.untracked_files"
                    :key="file"
                    class="untracked-file"
                  >
                    {{ file }}
                  </div>
                </div>
              </div>
              <div v-if="diffData.uncommitted_diff">
                <div class="strong mb-2">差异：</div>
                <pre class="diff-content">{{ diffData.uncommitted_diff }}</pre>
                <a-alert
                  v-if="diffData.truncated"
                  type="warning"
                  show-icon
                  class="mt-2"
                  message="差异内容过大，已截断显示"
                />
              </div>
              <div v-else class="text-muted text-center">仅有未跟踪文件，无已跟踪文件的修改</div>
            </a-tab-pane>
          </a-tabs>

          <a-empty v-else description="无代码差异" />
        </template>
      </a-spin>
    </a-modal>
  </div>
</template>

<script lang="ts" setup>
  defineOptions({ name: 'DistributedMachines' });
  import { ref, reactive, computed, watch, onMounted, onUnmounted } from 'vue';
  import { useRouter } from 'vue-router';
  import { Empty, message, Modal } from 'ant-design-vue';
  import {
    BarsOutlined,
    CloudServerOutlined,
    CloudSyncOutlined,
    ExclamationCircleOutlined,
    MoreOutlined,
    PlusOutlined,
    ProfileOutlined,
    ReloadOutlined,
    SearchOutlined,
  } from '@ant-design/icons-vue';
  import {
    getMachinesList,
    addMachine,
    removeMachine,
    setMachineLabel,
    updateMachineIp,
    setMachineEnv,
    triggerUpdate,
    getUpdateStatus,
    getUpdateLog,
    getMachineDiff,
    isMachineOnline,
    machineName,
  } from '@/api/platform/distributed';
  import type { Machine } from '@/api/platform/distributed';
  import { useEnvStore } from '@/store/modules/env';
  import { reportMachines } from '../components/machineHealth';
  import SegTabs from '../components/SegTabs.vue';
  import type { SegOption } from '../components/SegTabs.vue';

  const router = useRouter();
  const envStore = useEnvStore();

  const machines = ref<Machine[]>([]);
  const loading = ref(false);
  const loaded = ref(false);
  const lastRefreshTime = ref('--');
  const remoteVersion = ref<any>(null);
  let timer: ReturnType<typeof setInterval> | null = null;

  /** 在线且没有运行中任务（在线口径统一用 isMachineOnline） */
  const isIdle = (m: Machine) => isMachineOnline(m) && !m.current_task;

  // ── 紧凑 / 详细 ───────────────────────────────────────────
  type Density = 'compact' | 'detail';
  const DENSITY_KEY = 'at-web.machines.view';
  const density = ref<Density>(localStorage.getItem(DENSITY_KEY) === 'compact' ? 'compact' : 'detail');
  watch(density, (v) => localStorage.setItem(DENSITY_KEY, v));
  const dense = computed(() => density.value === 'compact');
  const densityOptions: SegOption[] = [
    { value: 'detail', label: '详细', icon: ProfileOutlined },
    { value: 'compact', label: '紧凑', icon: BarsOutlined },
  ];

  const columns = computed(() => [
    { title: '状态', key: 'status', width: dense.value ? 130 : 150 },
    { title: '机器', key: 'machine', width: dense.value ? 230 : 170 },
    { title: '环境', key: 'env', width: 72 },
    { title: '代码版本', key: 'version', width: dense.value ? 130 : 200 },
    { title: '资源占用', key: 'resources', width: dense.value ? 230 : 240 },
    { title: '关键服务', key: 'services', width: dense.value ? 180 : 140 },
    { title: '操作', key: 'action', width: 170, fixed: 'right' as const },
  ]);

  // 汇总按前端统一口径本地计算（后端 summary 的 online 用的是 available）
  const summary = computed(() => {
    const list = machines.value;
    const online = list.filter(isMachineOnline);
    return {
      total: list.length,
      online: online.length,
      offline: list.length - online.length,
      idle: online.filter((m) => !m.current_task).length,
      busy: online.filter((m) => !!m.current_task).length,
    };
  });

  const remoteHash = computed(() => {
    const h = remoteVersion.value?.commit_hash;
    return h && h !== 'unknown' ? String(h) : '';
  });

  /** 在线且与 origin/main 不一致的机器（和表格里的红色感叹号同一判定） */
  const outdated = computed(() =>
    machines.value.filter((m) => isMachineOnline(m) && getVersionStatus(m) === 'mismatch'),
  );

  // 「代码版本」汇总与表格同口径：有远程版本时比 git_info.commit_hash 与 origin/main，
  // 拿不到远程版本时退回比较在线机器之间的 commit_hash
  const versionState = computed(() => {
    const online = machines.value.filter(isMachineOnline);
    const hashes = new Set(online.map((m) => m.git_info?.commit_hash).filter(Boolean));
    if (!hashes.size) return { cls: '', text: '未知', tip: '没有在线机器上报代码版本' };
    if (remoteHash.value) {
      const n = outdated.value.length;
      if (n) return { cls: 'bad', text: `${n} 台与远程不一致`, tip: '与 origin/main 不一致，可用「批量更新」逐台更新' };
      const u = online.filter((m) => getVersionStatus(m) === 'uncommitted').length;
      if (u) return { cls: 'warn', text: `一致，${u} 台有未提交修改`, tip: '提交号都与 origin/main 一致，但有本地未提交的改动' };
      return { cls: 'ok', text: '一致', tip: '在线机器都与 origin/main 一致' };
    }
    const tip = '远程版本获取失败，只比较了在线机器之间的版本';
    return hashes.size <= 1
      ? { cls: 'ok', text: '一致', tip }
      : { cls: 'warn', text: `${hashes.size} 个版本并存`, tip };
  });

  // ── 筛选 ──────────────────────────────────────────────────
  type StatusFilter = 'all' | 'online' | 'idle' | 'busy' | 'offline';
  const statusFilter = ref<StatusFilter>('all');
  const statusOptions = computed<SegOption[]>(() => [
    { value: 'all', label: '全部', count: summary.value.total },
    { value: 'online', label: '在线', count: summary.value.online, dot: 'ok' },
    { value: 'idle', label: '空闲', count: summary.value.idle },
    { value: 'busy', label: '运行中', count: summary.value.busy, dot: 'run' },
    { value: 'offline', label: '离线', count: summary.value.offline, dot: 'idle' },
  ]);
  const envFilter = ref<string | undefined>(undefined);
  const keyword = ref('');
  const UNKNOWN_ENV = '__unknown';

  const envFilterOptions = computed(() => {
    const envs = new Set<string>(envOptions.value);
    machines.value.forEach((m) => m.env && envs.add(m.env));
    return [...[...envs].map((e) => ({ label: e, value: e })), { label: '未知', value: UNKNOWN_ENV }];
  });

  const filterActive = computed(() => statusFilter.value !== 'all' || !!envFilter.value || !!keyword.value.trim());

  const filteredMachines = computed(() => {
    const kw = keyword.value.trim().toLowerCase();
    return machines.value.filter((m) => {
      const online = isMachineOnline(m);
      if (statusFilter.value === 'online' && !online) return false;
      if (statusFilter.value === 'idle' && !isIdle(m)) return false;
      if (statusFilter.value === 'busy' && !(online && m.current_task)) return false;
      if (statusFilter.value === 'offline' && online) return false;
      if (envFilter.value) {
        const env = online ? m.env || '' : '';
        if (envFilter.value === UNKNOWN_ENV ? env !== '' : env !== envFilter.value) return false;
      }
      if (kw) {
        const hay = [`${m.ip}:${m.port}`, m.label, m.hostname].join(' ').toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  });

  function clearFilters() {
    statusFilter.value = 'all';
    envFilter.value = undefined;
    keyword.value = '';
  }

  async function refreshMachines() {
    loading.value = true;
    try {
      const res = await getMachinesList();
      // 本机默认置顶显示在第一个（稳定排序，其余保持后端顺序）
      machines.value = (res.data.data || []).slice().sort(
        (a, b) => Number(b.is_local) - Number(a.is_local),
      );
      remoteVersion.value = res.data.summary?.remote_version || null;
      lastRefreshTime.value = new Date().toLocaleTimeString();
      reportMachines(machines.value);
    } catch (e: any) {
      message.error(`刷新失败: ${e?.response?.data?.error || e.message}`);
    } finally {
      loading.value = false;
      loaded.value = true;
    }
  }

  // ── 版本对比 ──────────────────────────────────────────────
  // 与远程 origin/main 的 commit_hash 比对：不一致优先标红，一致但有本地
  // 未提交改动标黄；远程版本拿不到时不做判定（避免误报一片红）。
  function getVersionStatus(m: Machine): 'ok' | 'mismatch' | 'uncommitted' | 'unknown' {
    const remoteHash = remoteVersion.value?.commit_hash;
    const localHash = m.git_info?.commit_hash;
    if (!remoteHash || remoteHash === 'unknown' || !localHash) return 'unknown';
    if (localHash !== remoteHash) return 'mismatch';
    return m.git_info?.has_uncommitted_changes ? 'uncommitted' : 'ok';
  }

  const diffVisible = ref(false);
  const diffLoading = ref(false);
  const diffTarget = ref<Machine | null>(null);
  const diffData = ref<any>(null);

  async function showDiffModal(m: Machine) {
    diffTarget.value = m;
    diffData.value = null;
    diffVisible.value = true;
    diffLoading.value = true;
    try {
      const res = await getMachineDiff({ ip: m.ip, port: m.port });
      diffData.value = res.data;
    } catch (e: any) {
      message.error(e?.response?.data?.error || '获取代码差异失败');
      diffVisible.value = false;
    } finally {
      diffLoading.value = false;
    }
  }

  // ── 备注标签行内编辑 ──────────────────────────────────────
  // 双击标签进入编辑；回车弹出二次确认（确认保存 / 取消丢弃），Esc 直接取消。
  // 与后端 MAX_LABEL_LEN 保持一致，输入框直接截断，不用等接口报 400
  const MAX_LABEL_LEN = 32;

  // ── 环境切换 ──────────────────────────────────────────────
  // 环境 tag 颜色（dev=绿 / prod=紫，未知走 default 灰）
  const ENV_COLORS: Record<string, string> = { dev: 'success', prod: 'purple' };

  // 可选环境与顶栏环境标签同源（/env/current 返回的 envs）
  const envOptions = computed(() => envStore.getEnvs);

  function envTagTitle(m: Machine) {
    if (m.current_task) return '运行中任务，暂不可切换环境';
    return `点击切换环境（当前 ${m.env || '未知'}）`;
  }

  const envPick = ref('');
  const envPickMachine = ref<Machine | null>(null);
  const envPicking = ref(false);

  /** 点击环境 tag：弹窗选目标环境，确认后下发到该机。只影响该机之后提交的任务 */
  function onEnvTagClick(m: Machine) {
    if (m.current_task) {
      message.warning('该机器有运行中任务，任务结束后再切换环境');
      return;
    }
    envPickMachine.value = m;
    // 预选一个与当前不同的环境，减少一次点击
    envPick.value = envOptions.value.find((e) => e !== m.env) || m.env || '';
    envPicking.value = true;
  }

  function cancelEnvPick() {
    envPicking.value = false;
    envPickMachine.value = null;
  }

  async function doSetEnv() {
    const m = envPickMachine.value;
    const next = envPick.value;
    if (!m || !next || next === m.env) {
      cancelEnvPick();
      return;
    }
    try {
      const { data } = await setMachineEnv({ ip: m.ip, port: m.port, env: next });
      if (data.success) {
        m.env = next;
        message.success(`已切换为 ${next}`);
      } else {
        message.error(data.error || '切换失败');
      }
    } catch (e: any) {
      message.error(e?.response?.data?.error || '切换失败');
    } finally {
      cancelEnvPick();
    }
  }

  const editingLabelId = ref<string | null>(null);
  const labelDraft = ref('');
  const savingLabel = ref(false);

  function startEditLabel(m: Machine) {
    editingLabelId.value = m.id;
    labelDraft.value = m.label || '';
  }

  function cancelLabel() {
    editingLabelId.value = null;
    labelDraft.value = '';
  }

  // 回车触发：二次确认/取消，避免误保存
  function confirmSaveLabel(m: Machine) {
    const next = labelDraft.value.trim();
    if (next === (m.label || '')) {
      // 内容无变化，直接退出编辑，不弹窗
      cancelLabel();
      return;
    }
    Modal.confirm({
      title: '确认修改备注',
      content: `将${m.label ? `「${m.label}」` : '（无备注）'}改为${next ? `「${next}」` : '（清除备注）'}？`,
      okText: '确认',
      cancelText: '取消',
      onOk: () => saveLabel(m),
      onCancel: () => cancelLabel(),
    });
  }

  async function saveLabel(m: Machine) {
    const next = labelDraft.value.trim();
    if (next === (m.label || '')) {
      cancelLabel();
      return;
    }
    savingLabel.value = true;
    try {
      await setMachineLabel({ ip: m.ip, port: m.port, label: next });
      // 就地更新，避免整表刷新把用户正在看的行抖掉
      m.label = next;
      message.success(next ? '备注已保存' : '备注已清除');
      cancelLabel();
    } catch (e: any) {
      message.error(e?.response?.data?.error || '保存备注失败');
    } finally {
      savingLabel.value = false;
    }
  }

  // ── IP 行内编辑 ───────────────────────────────────────────
  // 非本机条目可双击 IP 进入编辑；回车二次确认，Esc 取消。
  const editingIpId = ref<string | null>(null);
  const ipDraft = ref('');
  const savingIp = ref(false);

  function startEditIp(m: Machine) {
    if (m.is_local) return;
    editingIpId.value = m.id;
    ipDraft.value = m.ip;
  }

  function cancelIp() {
    editingIpId.value = null;
    ipDraft.value = '';
  }

  function confirmSaveIp(m: Machine) {
    const next = ipDraft.value.trim();
    if (next === m.ip) {
      cancelIp();
      return;
    }
    if (!next || !/^(\d{1,3}\.){3}\d{1,3}$/.test(next)) {
      message.error('请输入有效的 IP 地址');
      return;
    }
    Modal.confirm({
      title: '确认修改 IP',
      content: `将机器 IP 从 ${m.ip} 改为 ${next}？`,
      okText: '确认',
      cancelText: '取消',
      onOk: () => saveIp(m),
      onCancel: () => cancelIp(),
    });
  }

  async function saveIp(m: Machine) {
    const next = ipDraft.value.trim();
    if (next === m.ip) {
      cancelIp();
      return;
    }
    savingIp.value = true;
    try {
      await updateMachineIp({ old_ip: m.ip, port: m.port, new_ip: next });
      m.ip = next;
      m.id = `${next}:${m.port}`;
      message.success('IP 已更新');
      cancelIp();
    } catch (e: any) {
      message.error(e?.response?.data?.error || '更新 IP 失败');
    } finally {
      savingIp.value = false;
    }
  }

  // ── 添加 / 移除 ────────────────────────────────────────────

  const addVisible = ref(false);
  const addLoading = ref(false);
  const addForm = reactive({ ip: '', port: 5000, hostname: '', label: '' });

  function showAddModal() {
    Object.assign(addForm, { ip: '', port: 5000, hostname: '', label: '' });
    addVisible.value = true;
  }

  async function handleAdd() {
    if (!addForm.ip.trim()) {
      message.error('请输入 IP 地址');
      return;
    }
    addLoading.value = true;
    try {
      const res = await addMachine({ ...addForm, ip: addForm.ip.trim() });
      addVisible.value = false;
      if (res.data?.status === 'online') {
        message.success('添加成功，机器在线');
      } else {
        message.warning(
          `已添加，但探测到状态为 ${res.data?.status}：${res.data?.error || ''}`,
        );
      }
      await refreshMachines();
    } catch (e: any) {
      message.error(e?.response?.data?.error || '添加失败');
    } finally {
      addLoading.value = false;
    }
  }

  // ── 操作：主按钮 + 更多下拉 ────────────────────────────────
  // 「用它执行用例」常驻；更新服务/移除收进「⋯」下拉，按机器状态/属性显示可用项
  function handleActionMenu(key: string, m: Machine) {
    if (key === 'update') {
      showUpdateModal(m);
    } else if (key === 'remove') {
      Modal.confirm({
        title: '确定移除此机器？',
        content: `${m.hostname || m.ip}（${m.ip}:${m.port}）将从机器列表中移除。`,
        okText: '移除',
        okButtonProps: { danger: true },
        cancelText: '取消',
        onOk: () => handleRemove(m),
      });
    }
  }

  async function handleRemove(m: Machine) {
    try {
      await removeMachine({ ip: m.ip, port: m.port });
      message.success('已移除');
      await refreshMachines();
    } catch (e: any) {
      message.error(e?.response?.data?.error || '移除失败');
    }
  }

  // ── 服务更新 ──────────────────────────────────────────────

  const updateVisible = ref(false);
  const updateTarget = ref<Machine | null>(null);
  const updateStarting = ref(false);
  const updateStarted = ref(false);
  const updateId = ref('');
  const updateStatus = ref<'running' | 'success' | 'failed'>('running');
  const updateError = ref('');
  const updatePrivilegeOk = ref(true);
  const updateLogLines = ref<string[]>([]);
  const updateLogOffset = ref(0);
  const updateLogLoading = ref(false);
  let updatePollTimer: ReturnType<typeof setInterval> | null = null;

  function showUpdateModal(m: Machine) {
    updateTarget.value = m;
    updateStarted.value = false;
    updateId.value = '';
    updateStatus.value = 'running';
    updateError.value = '';
    updatePrivilegeOk.value = true;
    updateLogLines.value = [];
    updateLogOffset.value = 0;
    updateVisible.value = true;
  }

  async function handleUpdate() {
    if (!updateTarget.value) return;

    updateStarting.value = true;
    try {
      const target = updateTarget.value.is_local ? 'local' : updateTarget.value.ip;
      const res = await triggerUpdate({
        target,
        port: updateTarget.value.port,
      });

      if (!res.data.success) {
        // 权限不足等错误
        if (res.data.code === 403) {
          updatePrivilegeOk.value = false;
          message.error(res.data.error || '服务未以管理员权限运行');
        } else {
          message.error(res.data.error || '启动更新失败');
        }
        return;
      }

      updateId.value = res.data.update_id!;
      updateStarted.value = true;
      message.success('更新已启动，请等待...');

      // 开始轮询状态和日志
      startUpdatePolling();
    } catch (e: any) {
      message.error(e?.response?.data?.error || '启动更新失败');
    } finally {
      updateStarting.value = false;
    }
  }

  function startUpdatePolling() {
    // 立即拉一次
    fetchUpdateStatus();
    fetchUpdateLog();

    // 每 2 秒轮询
    updatePollTimer = setInterval(() => {
      fetchUpdateStatus();
      fetchUpdateLog();
    }, 2000);
  }

  function stopUpdatePolling() {
    if (updatePollTimer) {
      clearInterval(updatePollTimer);
      updatePollTimer = null;
    }
  }

  async function fetchUpdateStatus() {
    if (!updateId.value) return;
    try {
      const res = await getUpdateStatus(updateId.value);
      updateStatus.value = res.data.status;
      updateError.value = res.data.error || '';

      // 终态则停止轮询
      if (res.data.status === 'success' || res.data.status === 'failed') {
        stopUpdatePolling();
        // 更新完成后刷新机器列表（特别是本机，IP 可能变了）
        if (res.data.status === 'success') {
          setTimeout(() => refreshMachines(), 3000);
        }
      }
    } catch (e: any) {
      // 忽略轮询失败（更新期间服务会短暂不可达）
      console.warn('fetchUpdateStatus error:', e);
    }
  }

  async function fetchUpdateLog() {
    if (!updateId.value || updateLogLoading.value) return;
    updateLogLoading.value = true;
    try {
      const res = await getUpdateLog(updateId.value, updateLogOffset.value, 500);
      if (res.data.lines.length > 0) {
        updateLogLines.value.push(...res.data.lines);
        updateLogOffset.value = res.data.offset;
      }
      // 日志读完且已终态，停止轮询
      if (res.data.finished) {
        stopUpdatePolling();
      }
    } catch (e: any) {
      console.warn('fetchUpdateLog error:', e);
    } finally {
      updateLogLoading.value = false;
    }
  }

  // ── 批量更新 ──────────────────────────────────────────────
  // 逐台调用同一个更新接口；远程机器的 update_id 在目标机上，Master 这边查不到进度，
  // 所以每台只记录「是否下发成功」，最终版本靠刷新列表确认。

  type BatchState = 'pending' | 'running' | 'ok' | 'warn' | 'failed';
  interface BatchItem {
    id: string;
    name: string;
    addr: string;
    ip: string;
    port: number;
    isLocal: boolean;
    state: BatchState;
    text: string;
  }

  const BATCH_DOT: Record<BatchState, string> = { pending: '', running: 'warn', ok: 'ok', warn: 'warn', failed: 'bad' };
  const BATCH_TEXT_CLS: Record<BatchState, string> = {
    pending: 'text-muted',
    running: 'text-primary',
    ok: 'text-success',
    warn: 'warn-text',
    failed: 'text-danger',
  };

  const batchVisible = ref(false);
  const batchPhase = ref<'confirm' | 'run'>('confirm');
  const batchPicked = ref<string[]>([]);
  const batchRunning = ref(false);
  const batchItems = ref<BatchItem[]>([]);

  /** 本机放最后：更新本机会重启控制台服务，之后的请求发不出去 */
  const batchCandidates = computed(() =>
    [...outdated.value].sort((a, b) => Number(a.is_local) - Number(b.is_local)),
  );
  const batchPickedIdle = computed(() =>
    batchCandidates.value.filter((m) => isIdle(m) && batchPicked.value.includes(m.id)),
  );
  const batchDone = computed(
    () => batchItems.value.filter((i) => i.state !== 'pending' && i.state !== 'running').length,
  );
  const batchPercent = computed(() =>
    batchItems.value.length ? Math.round((batchDone.value / batchItems.value.length) * 100) : 0,
  );
  const batchFailed = computed(() => batchItems.value.some((i) => i.state === 'failed'));

  function openBatch() {
    batchPhase.value = 'confirm';
    batchItems.value = [];
    batchPicked.value = batchCandidates.value.filter(isIdle).map((m) => m.id);
    batchVisible.value = true;
  }

  async function runBatch() {
    const picked = batchPickedIdle.value;
    if (!picked.length) return;
    batchItems.value = picked.map((m) => ({
      id: m.id,
      name: machineName(m),
      addr: `${m.ip}:${m.port}`,
      ip: m.ip,
      port: m.port,
      isLocal: m.is_local,
      state: 'pending',
      text: '等待',
    }));
    batchPhase.value = 'run';
    batchRunning.value = true;

    for (const item of batchItems.value) {
      item.state = 'running';
      item.text = '正在下发更新…';
      try {
        const res = await triggerUpdate({ target: item.isLocal ? 'local' : item.ip, port: item.port });
        if (res.data.success) {
          item.state = 'ok';
          item.text = `已开始更新${res.data.update_id ? `（${res.data.update_id}）` : ''}`;
        } else {
          item.state = 'failed';
          item.text = res.data.error || '启动更新失败';
        }
      } catch (e: any) {
        const data = e?.response?.data;
        // 502：目标机更新第一步就重启服务，连接可能在响应前断开；本机同理会直接断网
        if (data?.code === 502 || (item.isLocal && !e?.response)) {
          item.state = 'warn';
          item.text = data?.error || '连接在响应前断开，更新可能已经开始，请稍后刷新确认';
        } else {
          item.state = 'failed';
          item.text = data?.error || e?.message || '启动更新失败';
        }
      }
    }

    batchRunning.value = false;
    const ok = batchItems.value.filter((i) => i.state === 'ok').length;
    const failed = batchItems.value.filter((i) => i.state === 'failed').length;
    if (failed) message.warning(`已下发 ${ok} 台，${failed} 台失败`);
    else message.success(`已向 ${batchItems.value.length} 台机器下发更新`);
  }

  function onBatchClosed() {
    if (batchPhase.value === 'run') refreshMachines();
    batchPhase.value = 'confirm';
    batchItems.value = [];
  }

  // ── 跳转 ──────────────────────────────────────────────────

  function gotoSubmit(m: Machine) {
    // 执行入口已统一到「测试执行 → 执行用例」，带机器预选（页面内切到远程作用域）
    router.push({ path: '/test/cases', query: { machine: m.ip } });
  }

  function gotoMonitor(taskId: string) {
    router.push(`/test/monitor/${taskId}`);
  }

  // ── 展示辅助 ──────────────────────────────────────────────

  function statusColor(status: string) {
    return (
      { online: 'success', offline: 'default', timeout: 'warning', error: 'error' }[
        status
      ] || 'default'
    );
  }

  function statusText(status: string) {
    return (
      { online: '在线', offline: '离线', timeout: '超时', error: '异常' }[status] ||
      status
    );
  }

  /** 合并后的状态列：在线时看有没有任务，离线时显示具体原因 */
  function stateText(m: Machine) {
    if (!isMachineOnline(m)) return statusText(m.status);
    return m.current_task ? '运行中' : '空闲';
  }

  function stateColor(m: Machine) {
    if (!isMachineOnline(m)) return statusColor(m.status);
    return m.current_task ? 'processing' : 'success';
  }

  function stateTip(m: Machine) {
    if (!isMachineOnline(m)) return m.error || statusText(m.status);
    return m.current_task ? `在线，正在执行：${m.current_task.name || m.current_task.task_id}` : '在线，没有运行中的任务';
  }

  function progressColor(percent: number) {
    if (percent < 60) return 'var(--hue-green)';
    if (percent < 80) return 'var(--hue-orange)';
    return 'var(--hue-red)';
  }

  function levelClass(percent?: number) {
    if (percent === undefined || percent === null) return 'text-muted';
    if (percent < 60) return 'text-success';
    if (percent < 80) return 'text-warning';
    return 'text-danger';
  }

  function resourceTip(m: Machine) {
    const parts = [
      m.cpu_cores ? `${m.cpu_cores} 核` : '- 核',
      `内存 ${m.memory_total_gb || '-'} GB`,
      `磁盘 ${m.disk_total_gb || '-'} GB`,
    ];
    if (m.cpu_model) parts.push(m.cpu_model);
    return parts.join(' · ');
  }

  onMounted(() => {
    refreshMachines();
    envStore.loadEnv();
    // 编辑备注 / IP 期间跳过自动刷新：刷新会整体替换 machines，把正在编辑的行连同
    // 输入内容一起换掉。添加机器、切换环境弹窗开着时同理（避免表格在身后跳动）。
    // 更新服务弹窗开着时也跳过（避免干扰日志查看）。
    // 代码差异、批量更新弹窗开着时也跳过。
    timer = setInterval(() => {
      if (
        editingLabelId.value ||
        editingIpId.value ||
        envPicking.value ||
        addVisible.value ||
        updateVisible.value ||
        diffVisible.value ||
        batchVisible.value
      )
        return;
      refreshMachines();
    }, 60_000);
  });

  onUnmounted(() => {
    if (timer) clearInterval(timer);
    stopUpdatePolling();
  });
</script>

<style lang="less" scoped>
  @import '../settings/layout.less';

  .page {
    padding: 16px;
  }

  .theme-card {
    margin-bottom: 16px;
  }

  .status-bar {
    margin-bottom: 12px;
  }

  .hint {
    font-size: var(--vben-font-size-sm);
    color: var(--text-secondary);
  }

  .filter-bar {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 12px;
    align-items: center;
    margin-bottom: 12px;

    .grow {
      flex: 1;
    }
  }

  .env-filter {
    width: 120px;
  }

  .kw-input {
    width: 220px;
  }

  .link-btn {
    height: auto;
    padding: 0 4px;
  }

  .cell-flex {
    display: flex;
    gap: 6px;
    align-items: center;

    &.wrap {
      flex-wrap: wrap;
      gap: 4px 10px;
    }
  }

  .machine-cell {
    display: flex;
    flex-direction: column;
    gap: 4px;
    align-items: flex-start;

    &.inline {
      flex-flow: row wrap;
      gap: 2px 8px;
      align-items: center;
    }
  }

  .task-line {
    display: flex;
    gap: 4px;
    align-items: center;
    min-width: 0;
    margin-top: 4px;
  }

  .ellipsis {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .res-inline {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 10px;
    color: var(--text-secondary);
    font-size: var(--vben-font-size-sm);
    font-variant-numeric: tabular-nums;
  }

  .batch-list {
    display: flex;
    flex-direction: column;
    width: 100%;
    max-height: 360px;
    overflow: auto;
    border: 1px solid var(--border-color);
    border-radius: 6px;
  }

  .batch-row {
    display: flex;
    gap: 8px;
    align-items: center;
    padding: 8px 12px;
    border-bottom: 1px solid var(--border-light);

    &:last-child {
      border-bottom: none;
    }

    .grow {
      flex: 1;
    }
  }

  .batch-state {
    flex: 1;
    min-width: 0;
    text-align: right;
    font-size: var(--vben-font-size-sm);
    word-break: break-all;
  }

  .action-row {
    display: flex;
    gap: 6px;
    align-items: center;
  }

  .label-row {
    display: flex;
    flex-wrap: wrap;
    gap: 2px;
    align-items: center;
  }

  .label-input {
    width: 120px;
  }

  .ip-input {
    width: 130px;
  }

  .ip-editable {
    cursor: text;

    &:hover {
      text-decoration: underline dashed;
    }
  }

  .label-tag,
  .label-empty {
    cursor: pointer;
  }

  /* 本机的 IP 与备注共用同一抹红，避免两处色值飘开 */
  @local-red: var(--hue-red);

  .local-red {
    color: @local-red;
  }

  .local-label {
    color: @local-red;
    background-color: var(--hue-red-soft);
    border-color: rgba(var(--hue-red-rgb), 0.3);
  }

  .env-pick {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .env-pick-note {
    margin: 10px 0 0;
  }

  .strong {
    font-weight: 500;
  }

  .status-dot,
  .service-dot {
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 50%;
  }

  .dot-online,
  .dot-ok {
    background: var(--success-color);
    animation: pulse 2s infinite;
  }

  .dot-offline,
  .dot-off {
    background: var(--border-color);
  }

  .dot-timeout {
    background: var(--hue-orange);
  }

  .dot-error {
    background: var(--error-color);
  }

  .resource-row {
    display: flex;
    gap: 6px;
    align-items: center;
  }

  .resource-label {
    width: 32px;
    font-size: var(--vben-font-size-sm);
    color: var(--text-secondary);
  }

  .resource-overview {
    margin-bottom: 6px;
    color: var(--text-secondary);
    font-size: var(--vben-font-size-sm);
  }

  .text-xs {
    font-size: var(--vben-font-size-sm);
  }

  .text-muted {
    color: var(--text-secondary);
  }

  .text-danger {
    color: var(--hue-red-text);
  }

  .text-success {
    color: var(--hue-green-text);
  }

  .text-primary {
    color: var(--hue-blue-text);
  }

  .mt-1 {
    margin-top: 4px;
  }

  .mt-3 {
    margin-top: 12px;
  }

  .mb-3 {
    margin-bottom: 12px;
  }

  .ml-4 {
    margin-left: 16px;
  }

  .update-log-container {
    border: 1px solid var(--border-color);
    border-radius: 4px;
    overflow: hidden;
  }

  .log-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 8px 12px;
    background: var(--component-background);
    border-bottom: 1px solid var(--border-color);
  }

  .log-content {
    max-height: 400px;
    padding: 12px;
    overflow-y: auto;
    background: var(--component-background);
    font-family: 'Consolas', 'Monaco', monospace;
    font-size: 12px;
    line-height: 1.5;

    pre {
      margin: 0;
      white-space: pre-wrap;
      word-break: break-all;
    }
  }

  .text-center {
    text-align: center;
  }

  .text-warning {
    color: var(--hue-orange-text);
  }

  .ml-2 {
    margin-left: 8px;
  }

  .mb-2 {
    margin-bottom: 8px;
  }

  .version-icon {
    font-size: 14px;
  }

  .clickable {
    cursor: pointer;
  }

  .commits-list {
    max-height: 420px;
    overflow-y: auto;
  }

  .commit-item {
    padding: 8px 0;
    border-bottom: 1px solid var(--border-color);

    &:last-child {
      border-bottom: none;
    }
  }

  .commit-header {
    display: flex;
    gap: 8px;
    align-items: center;
    font-size: var(--vben-font-size-sm);
    color: var(--text-secondary);
  }

  .commit-message {
    margin-top: 4px;
  }

  .untracked-files,
  .diff-content {
    max-height: 360px;
    padding: 12px;
    overflow: auto;
    background: var(--component-background);
    border: 1px solid var(--border-color);
    border-radius: 4px;
    font-family: 'Consolas', 'Monaco', monospace;
    font-size: 12px;
    line-height: 1.5;
  }

  .diff-content {
    margin: 0;
    white-space: pre;
  }

  @keyframes pulse {
    0%,
    100% {
      opacity: 1;
    }

    50% {
      opacity: 0.45;
    }
  }
</style>
