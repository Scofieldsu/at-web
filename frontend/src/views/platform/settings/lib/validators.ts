/**
 * 配置验证规则
 */

export interface ValidationError {
  field: string;
  message: string;
}

/**
 * 验证 URL 格式
 */
export function isValidUrl(url: string, allowRelative = false): boolean {
  if (!url) return false;
  if (allowRelative && url.startsWith('/')) return true;
  try {
    new URL(url);
    return true;
  } catch {
    return false;
  }
}

/**
 * 验证设备配置
 */
export function validateDevices(data: any): ValidationError[] {
  const errors: ValidationError[] = [];

  if (!data.devices || !Array.isArray(data.devices)) {
    errors.push({ field: 'devices', message: '设备列表不能为空' });
    return errors;
  }

  if (data.devices.length === 0) {
    errors.push({ field: 'devices', message: '至少需要添加一个测试设备' });
  }

  data.devices.forEach((dev: any, idx: number) => {
    if (!dev.name) {
      errors.push({ field: `devices[${idx}].name`, message: '设备名称不能为空' });
    }
    if (!dev.address) {
      errors.push({ field: `devices[${idx}].address`, message: '设备地址不能为空' });
    }
  });

  if (data.services) {
    if (data.services.testService && !isValidUrl(data.services.testService)) {
      errors.push({ field: 'services.testService', message: '测试服务地址格式不正确' });
    }
    if (data.services.mockService && !isValidUrl(data.services.mockService)) {
      errors.push({ field: 'services.mockService', message: 'Mock 服务地址格式不正确' });
    }
  }

  return errors;
}

/**
 * 验证触发配置
 */
export function validateTrigger(data: any): ValidationError[] {
  const errors: ValidationError[] = [];

  if (data.enabled) {
    if (!data.triggers || data.triggers.length === 0) {
      errors.push({ field: 'triggers', message: '启用自动触发时至少选择一个触发条件' });
    }

    if (data.triggers?.includes('schedule') && !data.scheduleExpression) {
      errors.push({ field: 'scheduleExpression', message: '定时触发需要填写 Cron 表达式' });
    }

    if (data.machineStrategy === 'fixed' && (!data.fixedMachines || data.fixedMachines.length === 0)) {
      errors.push({ field: 'fixedMachines', message: '固定机器策略需要选择至少一台机器' });
    }
  }

  return errors;
}

/**
 * 验证通知配置
 */
export function validateNotify(data: any): ValidationError[] {
  const errors: ValidationError[] = [];

  if (data.consoleUrl && !isValidUrl(data.consoleUrl)) {
    errors.push({ field: 'consoleUrl', message: '控制台地址格式不正确' });
  }

  if (data.webhooks && Array.isArray(data.webhooks)) {
    data.webhooks.forEach((wh: any, idx: number) => {
      if (wh.enabled) {
        if (!wh.name) {
          errors.push({ field: `webhooks[${idx}].name`, message: '通道名称不能为空' });
        }
        if (!wh.url) {
          errors.push({ field: `webhooks[${idx}].url`, message: 'Webhook URL 不能为空' });
        } else if (!isValidUrl(wh.url)) {
          errors.push({ field: `webhooks[${idx}].url`, message: 'Webhook URL 格式不正确' });
        }
        if (!wh.events || wh.events.length === 0) {
          errors.push({ field: `webhooks[${idx}].events`, message: '至少选择一个通知事件' });
        }
      }
    });
  }

  return errors;
}

/**
 * 验证发布配置
 */
export function validatePublish(data: any): ValidationError[] {
  const errors: ValidationError[] = [];

  if (data.enabled) {
    if (!data.conditions || data.conditions.length === 0) {
      errors.push({ field: 'conditions', message: '启用自动发布时至少选择一个发布条件' });
    }

    if (data.strategy === 'scheduled' && !data.scheduledTime) {
      errors.push({ field: 'scheduledTime', message: '定时发布需要选择发布时间' });
    }
  }

  if (data.preDeployHook && !isValidUrl(data.preDeployHook)) {
    errors.push({ field: 'preDeployHook', message: '发布前钩子 URL 格式不正确' });
  }

  if (data.postDeployHook && !isValidUrl(data.postDeployHook)) {
    errors.push({ field: 'postDeployHook', message: '发布后钩子 URL 格式不正确' });
  }

  return errors;
}

/**
 * 验证所有配置段
 */
export function validateAll(settings: Record<string, any>): Record<string, ValidationError[]> {
  const result: Record<string, ValidationError[]> = {};

  if (settings.devices) {
    const errors = validateDevices(settings.devices);
    if (errors.length > 0) result.devices = errors;
  }

  if (settings.trigger) {
    const errors = validateTrigger(settings.trigger);
    if (errors.length > 0) result.trigger = errors;
  }

  if (settings.notify) {
    const errors = validateNotify(settings.notify);
    if (errors.length > 0) result.notify = errors;
  }

  if (settings.publish) {
    const errors = validatePublish(settings.publish);
    if (errors.length > 0) result.publish = errors;
  }

  return result;
}
