/**
 * 权限控制
 * 演示模式：超级管理员（admin 账号）拥有所有权限；普通用户（demo 账号）只读。
 */
import { computed } from 'vue';
import { useUserStore } from '@/store/modules/user';
import { RoleEnum } from '@/enums/roleEnum';

export type SettingsPermission = 'view' | 'edit' | 'import' | 'manage';

const ROLE_PERMISSIONS: Record<RoleEnum, SettingsPermission[]> = {
  [RoleEnum.SUPER]: ['view', 'edit', 'import', 'manage'],
  [RoleEnum.TEST]: ['view'],
};

export function useSettingsPermission() {
  const userStore = useUserStore();

  const roleList = computed(() => userStore.getRoleList);

  function hasPermission(perm: SettingsPermission): boolean {
    for (const role of roleList.value) {
      if (ROLE_PERMISSIONS[role]?.includes(perm)) return true;
    }
    return false;
  }

  const canEdit = computed(() => hasPermission('edit'));
  const canImport = computed(() => hasPermission('import'));
  const canManage = computed(() => hasPermission('manage'));
  const isReadOnly = computed(() => !canEdit.value);

  const permissionTag = computed((): { label: string; color: string } => {
    if (hasPermission('manage')) return { label: '管理员', color: 'purple' };
    if (hasPermission('edit')) return { label: '编辑', color: 'blue' };
    return { label: '只读', color: 'default' };
  });

  return { canEdit, canImport, canManage, isReadOnly, permissionTag };
}
