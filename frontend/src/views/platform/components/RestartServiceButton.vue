<template>
  <a-button :size="size" danger :loading="restarting" @click="confirmRestart">
    <template #icon><ReloadOutlined /></template>
    {{ text }}
  </a-button>
</template>

<script lang="ts" setup>
  import { h, ref } from 'vue';
  import { message, Modal } from 'ant-design-vue';
  import { ReloadOutlined } from '@ant-design/icons-vue';
  import http from '@/api/platform/http';

  /** 重启本机服务让配置改动生效（纯重启：不拉代码 / 不构建），统一先确认 */
  const props = withDefaults(
    defineProps<{
      size?: 'small' | 'middle' | 'large';
      text?: string;
      /** 页面上还有未保存的修改：确认框里提示重启不会保存 */
      unsaved?: boolean;
      /** 确认框里额外的一行说明，如「这些改动重启后生效：…」 */
      note?: string;
    }>(),
    { size: 'small', text: '重启服务', unsaved: false, note: '' },
  );
  const emit = defineEmits<{ triggered: [] }>();

  const restarting = ref(false);

  function confirmRestart() {
    const lines = [
      props.unsaved
        ? h(
            'div',
            { style: { color: 'var(--hue-orange-text)', marginBottom: '6px' } },
            '当前页面还有未保存的修改，重启不会触发保存，未保存的修改将丢失。',
          )
        : null,
      props.note ? h('div', { style: { marginBottom: '6px' } }, props.note) : null,
      h('div', '将停止并重新拉起本机服务，使已保存的配置生效。'),
      h('div', '服务重启约需数秒，期间页面会短暂断连，恢复后请刷新页面。'),
    ];
    Modal.confirm({
      title: '重启服务？',
      content: h('div', lines),
      okText: '重启',
      okButtonProps: { danger: true },
      cancelText: '取消',
      onOk: restart,
    });
  }

  async function restart() {
    restarting.value = true;
    try {
      const { data } = await http.post('/machines/restart');
      if (data.success) {
        Modal.success({
          title: '重启已触发',
          content: data.note || '服务将在数秒内自动恢复，恢复后请刷新页面确认新配置已生效。',
        });
        emit('triggered');
      } else {
        message.error(data.error || '重启失败');
      }
    } catch (e: any) {
      message.error(e?.response?.data?.error || '重启失败（请确认服务以管理员权限运行）');
    } finally {
      restarting.value = false;
    }
  }
</script>
