/**
 * 配置模板（预设方案）
 */

export interface ConfigTemplate {
  id: string;
  name: string;
  description: string;
  config: Record<string, any>;
}

/**
 * 预设模板列表
 */
export const TEMPLATES: ConfigTemplate[] = [
  {
    id: 'quick-smoke',
    name: '快速冒烟',
    description: '仅执行 P0 核心用例，快速验证主流程',
    config: {
      devices: {
        defaultDevice: '1',
        devices: [
          { id: '1', name: '冒烟测试机', address: '192.168.1.100:5555', type: 'android', enabled: true },
        ],
        services: {
          testService: 'http://test.example.com:8080',
          mockService: 'http://mock.example.com:3000',
          database: 'postgres://db.example.com:5432/testdb',
          storage: 'http://storage.example.com:9000',
        },
      },
      trigger: {
        enabled: true,
        triggers: ['new_build'],
        scheduleExpression: '',
        checkInterval: 5,
        caseFilterMode: 'tags',
        includeTags: [],
        excludeTags: ['skip', 'slow'],
        priorities: ['p0'],
        filterExpression: '',
        machineStrategy: 'fixed',
        fixedMachines: ['1'],
        machinePriority: ['1'],
        retryTimes: 1,
        timeout: 30,
      },
      notify: {
        consoleUrl: 'https://test-console.example.com',
        webhooks: [],
        attachReport: true,
        retentionDays: 7,
      },
      publish: {
        enabled: false,
        conditions: ['all_pass'],
        targetEnv: 'staging',
        strategy: 'immediate',
        canaryPercent: 10,
        keepVersions: 5,
        autoRollback: false,
        rollbackCheckMinutes: 5,
        preDeployHook: '',
        postDeployHook: '',
      },
    },
  },
  {
    id: 'release-gate',
    name: '发版门禁',
    description: '完整回归测试 + 自动发布，适合发版前验证',
    config: {
      devices: {
        defaultDevice: '1',
        devices: [
          { id: '1', name: '测试机 1', address: '192.168.1.100:5555', type: 'android', enabled: true },
          { id: '2', name: '测试机 2', address: '192.168.1.101:5555', type: 'android', enabled: true },
          { id: '3', name: 'iOS 模拟器', address: 'localhost:8100', type: 'simulator', enabled: true },
        ],
        services: {
          testService: 'http://test.example.com:8080',
          mockService: 'http://mock.example.com:3000',
          database: 'postgres://db.example.com:5432/testdb',
          storage: 'http://storage.example.com:9000',
        },
      },
      trigger: {
        enabled: true,
        triggers: ['new_build', 'schedule'],
        scheduleExpression: '0 2 * * *',
        checkInterval: 10,
        caseFilterMode: 'tags',
        includeTags: [],
        excludeTags: ['skip', 'wip'],
        priorities: ['p0', 'p1', 'p2'],
        filterExpression: '',
        machineStrategy: 'load_balance',
        fixedMachines: [],
        machinePriority: ['1', '2', '3'],
        retryTimes: 2,
        timeout: 120,
      },
      notify: {
        consoleUrl: 'https://test-console.example.com',
        webhooks: [
          {
            id: '1',
            type: 'dingtalk',
            name: '测试通知群',
            url: 'https://oapi.dingtalk.com/robot/send?access_token=example',
            events: ['test_fail', 'test_error', 'test_pass'],
            enabled: true,
            atMobiles: [],
            atAll: false,
          },
        ],
        attachReport: true,
        retentionDays: 30,
      },
      publish: {
        enabled: true,
        conditions: ['all_pass', 'manual_approve'],
        targetEnv: 'production',
        strategy: 'blue_green',
        canaryPercent: 10,
        keepVersions: 10,
        autoRollback: true,
        rollbackCheckMinutes: 15,
        preDeployHook: '',
        postDeployHook: '',
      },
    },
  },
  {
    id: 'full-regression',
    name: '全量回归',
    description: '执行所有用例，全面验证功能',
    config: {
      devices: {
        defaultDevice: '1',
        devices: [
          { id: '1', name: '测试机 1', address: '192.168.1.100:5555', type: 'android', enabled: true },
          { id: '2', name: '测试机 2', address: '192.168.1.101:5555', type: 'android', enabled: true },
          { id: '3', name: '测试机 3', address: '192.168.1.102:5555', type: 'android', enabled: true },
        ],
        services: {
          testService: 'http://test.example.com:8080',
          mockService: 'http://mock.example.com:3000',
          database: 'postgres://db.example.com:5432/testdb',
          storage: 'http://storage.example.com:9000',
        },
      },
      trigger: {
        enabled: true,
        triggers: ['schedule'],
        scheduleExpression: '0 1 * * 0',
        checkInterval: 60,
        caseFilterMode: 'all',
        includeTags: [],
        excludeTags: [],
        priorities: ['p0', 'p1', 'p2', 'p3'],
        filterExpression: '',
        machineStrategy: 'priority',
        fixedMachines: [],
        machinePriority: ['1', '2', '3'],
        retryTimes: 3,
        timeout: 240,
      },
      notify: {
        consoleUrl: 'https://test-console.example.com',
        webhooks: [
          {
            id: '1',
            type: 'teams',
            name: 'QA Team',
            url: 'https://example.webhook.office.com/webhookb2/example',
            events: ['test_fail', 'test_error'],
            enabled: true,
            format: 'adaptive_card',
          },
        ],
        attachReport: true,
        retentionDays: 90,
      },
      publish: {
        enabled: false,
        conditions: ['all_pass'],
        targetEnv: 'staging',
        strategy: 'immediate',
        canaryPercent: 10,
        keepVersions: 10,
        autoRollback: false,
        rollbackCheckMinutes: 10,
        preDeployHook: '',
        postDeployHook: '',
      },
    },
  },
];

/**
 * 根据 ID 获取模板
 */
export function getTemplate(id: string): ConfigTemplate | undefined {
  return TEMPLATES.find((t) => t.id === id);
}

/**
 * 应用模板到当前配置
 */
export function applyTemplate(templateId: string): boolean {
  const template = getTemplate(templateId);
  if (!template) return false;

  const { config } = template;
  
  // 保存到 localStorage
  for (const [section, data] of Object.entries(config)) {
    const key = `at_web_${section}_settings`;
    localStorage.setItem(key, JSON.stringify(data));
  }

  return true;
}
