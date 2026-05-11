/**
 * DepartmentMapper — 企微部门 → NocoBase 角色映射
 *
 * 提供部门与角色之间的映射逻辑，支持：
 * 1. 按名称匹配自动映射
 * 2. 手动配置映射规则
 * 3. 自动创建不存在的角色
 */

import { Database, Model } from '@nocobase/database';
import { WecomDept } from './wecom-sdk';

export interface DeptRoleMapping {
  wecomDeptId: number;
  wecomDeptName: string;
  nocoRoleId?: number;
  nocoRoleName?: string;
}

export class DepartmentMapper {
  private db: Database;

  constructor(db: Database) {
    this.db = db;
  }

  /**
   * 同步企微部门到 NocoBase 角色体系
   *
   * 策略：
   * - 如果 wecom_departments 表中已有映射 → 使用已有映射
   * - 如果 NocoBase 角色表中存在同名角色 → 自动关联
   * - 如果都不存在 → 创建新角色并建立映射
   */
  async syncDepartmentsToRoles(
    departments: WecomDept[],
  ): Promise<DeptRoleMapping[]> {
    const results: DeptRoleMapping[] = [];
    const deptRepo = this.db.getRepository('wecom_departments');
    const roleRepo = this.db.getRepository('roles');

    for (const dept of departments) {
      // 1. 查找已有映射
      const existingMapping = await deptRepo.findOne({
        filter: { wecom_dept_id: dept.id },
      });

      if (existingMapping && existingMapping.noco_role_id) {
        results.push({
          wecomDeptId: dept.id,
          wecomDeptName: dept.name,
          nocoRoleId: existingMapping.noco_role_id,
        });
        // 更新部门名称
        await deptRepo.update({
          filterByTk: existingMapping.id,
          values: { name: dept.name, parentid: dept.parentid, raw_data: dept },
        });
        continue;
      }

      // 2. 尝试按名称匹配 NocoBase 角色
      const existingRole = await roleRepo.findOne({
        filter: { title: dept.name },
      });

      if (existingRole) {
        // 建立映射
        await this.upsertDeptMapping(dept, existingRole.id);
        results.push({
          wecomDeptId: dept.id,
          wecomDeptName: dept.name,
          nocoRoleId: existingRole.id,
          nocoRoleName: existingRole.title,
        });
        continue;
      }

      // 3. 创建新角色
      const newRole = await roleRepo.create({
        values: {
          title: dept.name,
          name: `wecom_dept_${dept.id}`,
          // 自定义策略：只读角色
          strategy: {
            actions: ['view', 'update:own'],
          },
        },
      });

      await this.upsertDeptMapping(dept, newRole.id);
      results.push({
        wecomDeptId: dept.id,
        wecomDeptName: dept.name,
        nocoRoleId: newRole.id,
        nocoRoleName: newRole.title,
      });
    }

    return results;
  }

  /**
   * 获取用户在企微中所属的部门对应的 NocoBase 角色 ID 列表
   */
  async getRoleIdsForDepartments(wecomDeptIds: number[]): Promise<number[]> {
    if (!wecomDeptIds || wecomDeptIds.length === 0) {
      return [];
    }

    const deptRepo = this.db.getRepository('wecom_departments');
    const mappings = await deptRepo.find({
      filter: {
        wecom_dept_id: {
          $in: wecomDeptIds,
        },
      },
    });

    return mappings
      .filter((m: Model) => m.noco_role_id)
      .map((m: Model) => m.noco_role_id);
  }

  /**
   * 为用户设置角色（基于企微部门）
   */
  async setUserRoles(userId: number, wecomDeptIds: number[]): Promise<void> {
    const roleIds = await this.getRoleIdsForDepartments(wecomDeptIds);
    if (roleIds.length === 0) {
      return;
    }

    const rolesRepo = this.db.getRepository('roles');
    const user = await this.db.getRepository('users').findOne({
      filterByTk: userId,
      appends: ['roles'],
    });

    if (!user) {
      return;
    }

    // 获取用户当前角色
    const currentRoles = await user.getRoles();
    const currentRoleIds = currentRoles.map((r: Model) => r.id);

    // 合并新旧角色（不覆盖已有角色）
    const allRoleIds = [...new Set([...currentRoleIds, ...roleIds])];

    // 设置用户角色
    const roles = await rolesRepo.find({
      filter: { id: { $in: allRoleIds } },
    });

    await user.setRoles(roles);
  }

  /**
   * 创建或更新部门映射记录
   */
  private async upsertDeptMapping(dept: WecomDept, roleId: number): Promise<void> {
    const deptRepo = this.db.getRepository('wecom_departments');
    const existing = await deptRepo.findOne({
      filter: { wecom_dept_id: dept.id },
    });

    if (existing) {
      await deptRepo.update({
        filterByTk: existing.id,
        values: {
          name: dept.name,
          parentid: dept.parentid,
          noco_role_id: roleId,
          raw_data: dept,
        },
      });
    } else {
      await deptRepo.create({
        values: {
          wecom_dept_id: dept.id,
          name: dept.name,
          parentid: dept.parentid,
          noco_role_id: roleId,
          raw_data: dept,
        },
      });
    }
  }
}
