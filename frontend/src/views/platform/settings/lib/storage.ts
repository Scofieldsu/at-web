/**
 * 系统配置统一存储管理
 * 所有设置页面的 localStorage 键名、导入导出、模板加载统一在此管理
 */

export const SETTINGS_KEYS = {
  devices: 'at_web_device_settings',
  trigger: 'at_web_trigger_settings',
  notify: 'at_web_notify_settings',
  publish: 'at_web_publish_settings',
} as const;

export type SettingSection = keyof typeof SETTINGS_KEYS;

/**
 * 加载指定配置段
 */
export function loadSection<T = any>(section: SettingSection): T | null {
  const key = SETTINGS_KEYS[section];
  const stored = localStorage.getItem(key);
  if (!stored) return null;
  try {
    return JSON.parse(stored) as T;
  } catch (e) {
    console.warn(`[settings] 解析 ${section} 失败:`, e);
    return null;
  }
}

/**
 * 保存指定配置段
 */
export function saveSection(section: SettingSection, data: any): void {
  const key = SETTINGS_KEYS[section];
  localStorage.setItem(key, JSON.stringify(data));
}

/**
 * 导出所有配置为 JSON 文件
 */
export function exportAll(): void {
  const allSettings: Record<string, any> = {};
  
  for (const [section, key] of Object.entries(SETTINGS_KEYS)) {
    const stored = localStorage.getItem(key);
    if (stored) {
      try {
        allSettings[section] = JSON.parse(stored);
      } catch (e) {
        console.warn(`导出 ${section} 失败，跳过`);
      }
    }
  }

  const blob = new Blob([JSON.stringify(allSettings, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `at-web-settings-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * 从 JSON 文件导入所有配置
 */
export async function importAll(file: File): Promise<{ success: boolean; message: string; imported: string[] }> {
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    
    if (typeof data !== 'object' || data === null) {
      return { success: false, message: '配置文件格式不正确', imported: [] };
    }

    const imported: string[] = [];
    
    for (const section of Object.keys(SETTINGS_KEYS) as SettingSection[]) {
      if (data[section]) {
        saveSection(section, data[section]);
        imported.push(section);
      }
    }

    if (imported.length === 0) {
      return { success: false, message: '文件中没有找到有效的配置段', imported: [] };
    }

    return {
      success: true,
      message: `成功导入 ${imported.length} 个配置段`,
      imported,
    };
  } catch (e) {
    return {
      success: false,
      message: e instanceof Error ? e.message : '导入失败',
      imported: [],
    };
  }
}

/**
 * 清除所有配置
 */
export function clearAll(): void {
  for (const key of Object.values(SETTINGS_KEYS)) {
    localStorage.removeItem(key);
  }
}
