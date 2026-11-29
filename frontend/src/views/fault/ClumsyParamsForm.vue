<template>
  <div class="clumsy-params">
    <a-form-item v-if="showFilter" class="filter-item">
      <template #label>
        过滤规则（WinDivert 语法）
        <a-popover title="常用过滤规则" trigger="click" placement="bottomLeft">
          <template #content>
            <div class="syntax-list">
              <div v-for="s in FILTER_SAMPLES" :key="s.rule" class="syntax-row">
                <span class="syntax-desc">{{ s.desc }}</span>
                <code>{{ s.rule }}</code>
              </div>
            </div>
          </template>
          <QuestionCircleOutlined class="syntax-help" title="过滤规则语法" @click.prevent />
        </a-popover>
      </template>
      <a-textarea
        v-model:value="model.filter_rule"
        :auto-size="{ minRows: 1, maxRows: 4 }"
        placeholder="tcp.DstPort == 8765 or tcp.SrcPort == 8765"
      />
      <div class="hint">仅影响匹配规则的流量；平台网段可用「采集 IP 段」生成</div>
    </a-form-item>

    <div v-for="m in MODULES" :key="m.key" class="module-row">
      <a-checkbox
        class="module-switch"
        :checked="model[enabledKey(m.key)]"
        @update:checked="(v: boolean) => toggle(m, v)"
      >
        {{ m.label }}
      </a-checkbox>

      <div class="module-fields">
        <template v-for="f in m.fields" :key="f.prop">
          <a-input-number
            :value="f.pct ? toPct(model[f.prop]) : model[f.prop]"
            :min="f.min ?? 0"
            :max="f.pct ? 100 : f.max"
            :step="f.pct ? 1 : f.step ?? 1"
            :precision="f.pct ? 2 : 0"
            :disabled="!model[enabledKey(m.key)]"
            :addon-after="f.pct ? '%' : f.unit"
            size="small"
            class="field-input"
            @update:value="(v: number | null) => setField(f, v)"
          />
        </template>
        <a-checkbox
          v-if="m.key === 'tamper'"
          v-model:checked="model.tamper_checksum"
          :disabled="!model.tamper_enabled"
        >
          重算校验和
        </a-checkbox>
      </div>

      <div class="module-dirs">
        <a-checkbox v-model:checked="model[`${m.key}_inbound`]" :disabled="!model[enabledKey(m.key)]">
          下行
        </a-checkbox>
        <a-checkbox v-model:checked="model[`${m.key}_outbound`]" :disabled="!model[enabledKey(m.key)]">
          上行
        </a-checkbox>
      </div>

      <div class="module-tip">{{ m.tip }}</div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { QuestionCircleOutlined } from '@ant-design/icons-vue';
  import type { ClumsyConfig } from '@/api/fault/clumsy';

  interface FieldDef {
    prop: string;
    /** 概率字段：模型存 0-1，界面按百分数填 */
    pct?: boolean;
    unit?: string;
    min?: number;
    max?: number;
    step?: number;
    /** 勾选模块时若当前值为 0，自动填入的起始值（值为 0 后端视为不启用） */
    start: number;
  }

  interface ModuleDef {
    key: string;
    label: string;
    tip: string;
    fields: FieldDef[];
  }

  withDefaults(defineProps<{ showFilter?: boolean }>(), { showFilter: true });
  const model = defineModel<ClumsyConfig & Record<string, any>>({ required: true });

  const FILTER_SAMPLES = [
    { desc: '只影响 Mock 服务流量（推荐，演示端口 8765）', rule: 'tcp.DstPort == 8765 or tcp.SrcPort == 8765' },
    { desc: '只影响某个网段', rule: '(ip.DstAddr >= 10.0.1.0 and ip.DstAddr <= 10.0.1.255)' },
    { desc: '只影响出站流量', rule: 'outbound and tcp.DstPort == 8765' },
  ];

  const MODULES: ModuleDef[] = [
    {
      key: 'lag',
      label: '延迟（Lag）',
      tip: '每个包固定延迟，最可控',
      fields: [{ prop: 'lag_time', unit: 'ms', max: 10000, step: 100, start: 500 }],
    },
    {
      key: 'drop',
      label: '丢包（Drop）',
      tip: '靠 TCP 重传造成卡顿；>10% 长连接易断',
      fields: [{ prop: 'drop_chance', pct: true, start: 0.1 }],
    },
    {
      key: 'throttle',
      label: '节流（Throttle）',
      tip: '时间窗内扣住再一次放出，制造抖动',
      fields: [
        { prop: 'throttle_timeframe', unit: 'ms', max: 5000, step: 50, start: 200 },
        { prop: 'throttle_chance', pct: true, start: 0.9 },
      ],
    },
    {
      key: 'bandwidth',
      label: '限带宽（Bandwidth）',
      tip: '图片、卡片类消息多时效果明显',
      fields: [{ prop: 'bandwidth_limit', unit: 'KB/s', max: 99999, step: 10, start: 50 }],
    },
    {
      key: 'dup',
      label: '重复（Duplicate）',
      tip: '同一个包发多份',
      fields: [
        { prop: 'dup_count', unit: '份', min: 2, max: 50, start: 2 },
        { prop: 'dup_chance', pct: true, start: 0.05 },
      ],
    },
    {
      key: 'out_of_order',
      label: '乱序（Out of order）',
      tip: '打乱包的到达顺序',
      fields: [{ prop: 'out_of_order_chance', pct: true, start: 0.05 }],
    },
    {
      key: 'tamper',
      label: '篡改（Tamper）',
      tip: '随机改包内容；不重算校验和会被直接丢弃',
      fields: [{ prop: 'tamper_chance', pct: true, start: 0.02 }],
    },
    {
      key: 'reset',
      label: 'TCP RST（Set TCP RST）',
      tip: '给 TCP 包置 RST，连接会被断开',
      fields: [{ prop: 'reset_chance', pct: true, start: 0.02 }],
    },
  ];

  function enabledKey(key: string) {
    return `${key}_enabled`;
  }

  function toPct(chance: number) {
    return Math.round((chance || 0) * 10000) / 100;
  }

  function setField(f: FieldDef, v: number | null) {
    const val = v ?? 0;
    model.value[f.prop] = f.pct ? Math.round(val * 100) / 10000 : val;
  }

  function toggle(m: ModuleDef, on: boolean) {
    model.value[enabledKey(m.key)] = on;
    if (!on) return;
    for (const f of m.fields) {
      if (!model.value[f.prop]) model.value[f.prop] = f.start;
    }
    if (!model.value[`${m.key}_inbound`] && !model.value[`${m.key}_outbound`]) {
      model.value[`${m.key}_inbound`] = true;
      model.value[`${m.key}_outbound`] = true;
    }
  }
</script>

<style scoped lang="less">
  .clumsy-params {
    .filter-item {
      margin-bottom: 12px;
    }

    .hint {
      margin-top: 4px;
      font-size: 12px;
      color: var(--text-secondary);
    }

    .syntax-help {
      margin-left: 6px;
      color: var(--text-muted);
      cursor: pointer;

      &:hover {
        color: var(--accent);
      }
    }
  }

  .syntax-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
    max-width: 480px;
    font-size: 12px;

    .syntax-row {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .syntax-desc {
      color: var(--text-secondary);
    }

    code {
      word-break: break-all;
    }
  }

  /* 一行一个模块：开关 | 参数 | 方向 | 说明；参数列封顶，宽屏下不把输入框和说明拉开 */
  .module-row {
    display: grid;
    grid-template-columns: 180px minmax(240px, 360px) 120px minmax(160px, 1fr);
    gap: 8px 12px;
    align-items: center;
    padding: 6px 0;
    border-bottom: 1px dashed var(--border-light);

    &:last-child {
      border-bottom: none;
    }

    .module-fields {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
    }

    .field-input {
      width: 140px;
    }

    .module-tip {
      font-size: 12px;
      color: var(--text-muted);
    }
  }

  @media (max-width: 900px) {
    .module-row {
      grid-template-columns: 1fr;
    }
  }
</style>
