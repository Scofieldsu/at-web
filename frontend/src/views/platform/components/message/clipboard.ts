import { message } from 'ant-design-vue';

/** 对象转格式化 JSON，字符串原样 */
export function toText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value === undefined || value === null) return '';
  return JSON.stringify(value, null, 2);
}

/** 复制文本；剪贴板 API 不可用（非安全上下文）时降级为隐藏 textarea + execCommand */
export async function copyText(text: string, okText = '已复制') {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
  }
  message.success(okText);
}
