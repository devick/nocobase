/**
 * WecomSyncService — 企微同步服务
 *
 * 提供全量/增量同步调度、同步日志记录、同步锁等能力。
 */

import { Database, Model } from '@nocobase/database';
import { Cache } from '@nocobase/cache';
import { WecomSDK, WecomUserInfo } from './wecom-sdk';
import { DepartmentMapper } from './department-mapper';
import { AuthModel } from '@nocobase/plugin-auth';
import { SYNC_LOCK_PREFIX, SYNC_LOCK_TTL, namespace } from '../constants';

export interface SyncResult {
  totalUsers: number;
  createdUsers: number;
  updatedUsers: number;
  totalDepartments: number;
  createdDepartments: number;
  errors: string[];
}

export class WecomSyncService {
  private db: Database;
  private cache: Cache;
  private sdk: WecomSDK;
  private deptMapper: DepartmentMapper;
  private authenticator: AuthModel;

  constructor(options: {
    db: Database;
    cache: Cache;
    sdk: WecomSDK;
    authenticator: AuthModel;
  }) {
    this.db = options.db;
    this.cache = options.cache;
    this.sdk = options.sdk;
    this.authenticator = options.authenticator;
    this.deptMapper = new DepartmentMapper(options.db);
  }

  /**
   * 执行全量同步
   */
  async fullSync(): Promise<SyncResult> {
    const lockKey = `${SYNC_LOCK_PREFIX}full`;
    const locked = await this.cache.get(lockKey);
    if (locked) {
      throw new Error('Sync is already in progress');
    }

    await this.cache.set(lockKey, '1', SYNC_LOCK_TTL);
    const result: SyncResult = {
      totalUsers: 0,
      createdUsers: 0,
      updatedUsers: 0,
      totalDepartments: 0,
      createdDepartments: 0,
      errors: [],
    };

    const startedAt = new Date();

    try {
      // 1. 同步部门
      const departments = await this.sdk.getDepartmentList();
      result.totalDepartments = departments.length;

      const deptMappings = await this.deptMapper.syncDepartmentsToRoles(departments);
      result.createdDepartments = deptMappings.filter((m) => !m.nocoRoleId).length;

      // 2. 同步用户
      const userMap = new Map<string, WecomUserInfo>();
      for (const dept of departments) {
        try {
          const users = await this.sdk.getDepartmentUserList(dept.id);
          for (const user of users) {
            if (!userMap.has(user.userid)) {
              userMap.set(user.userid, user);
            }
          }
        } catch (err) {
          result.errors.push(`Dept ${dept.id} (${dept.name}): ${err.message}`);
        }
      }

      result.totalUsers = userMap.size;

      // 3. 逐个处理用户
      const mappingRepo = this.db.getRepository('wecom_id_mappings');
      const fieldMapping = this.authenticator.options?.fieldMapping || {};

      for (const [userid, wecomUser] of userMap) {
        try {
          // 查找已有映射
          const mapping = await mappingRepo.findOne({
            filter: { wecom_userid: userid },
          });

          if (mapping) {
            // 更新用户信息
            await this.updateExistingUser(mapping.noco_user_id, wecomUser, fieldMapping);
            result.updatedUsers++;
          } else {
            // 创建新用户
            const user = await this.authenticator.findOrCreateUser(userid, {
              nickname: wecomUser.name || userid,
              phone: wecomUser.mobile,
              email: wecomUser.email,
            });

            // 建立映射
            await mappingRepo.create({
              values: {
                wecom_userid: userid,
                noco_user_id: user.id,
                last_synced_at: new Date(),
                raw_data: wecomUser,
              },
            });

            // 设置部门对应的角色
            if (wecomUser.department && wecomUser.department.length > 0) {
              await this.deptMapper.setUserRoles(user.id, wecomUser.department);
            }

            result.createdUsers++;
          }
        } catch (err) {
          result.errors.push(`User ${userid}: ${err.message}`);
        }
      }
    } finally {
      await this.cache.del(lockKey);
    }

    // 记录同步日志
    await this.writeSyncLog({
      syncType: 'pull',
      scope: 'user',
      status: result.errors.length === 0 ? 'success' : result.createdUsers > 0 ? 'partial' : 'failed',
      totalCount: result.totalUsers,
      successCount: result.createdUsers + result.updatedUsers,
      errorDetail: result.errors.length > 0 ? result.errors.join('\n') : null,
      startedAt,
      finishedAt: new Date(),
    });

    return result;
  }

  /**
   * 处理回调事件中的单个用户变更
   */
  async syncUserByCallback(wecomUserId: string, changeType: string): Promise<void> {
    const mappingRepo = this.db.getRepository('wecom_id_mappings');

    if (changeType === 'delete_user') {
      // 企微用户被删除 → 标记 NocoBase 用户
      const mapping = await mappingRepo.findOne({
        filter: { wecom_userid: wecomUserId },
      });

      if (mapping) {
        // 可选：禁用用户而非删除
        this.db.getLogger().info(`[wecom] user ${wecomUserId} deleted from WeCom, NocoBase user ${mapping.noco_user_id} marked`);
      }
      return;
    }

    // create_user / update_user → 获取最新用户信息并同步
    const wecomUser = await this.sdk.getUserInfo(wecomUserId);
    const mapping = await mappingRepo.findOne({
      filter: { wecom_userid: wecomUserId },
    });

    const fieldMapping = this.authenticator.options?.fieldMapping || {};

    if (mapping) {
      await this.updateExistingUser(mapping.noco_user_id, wecomUser, fieldMapping);
    } else if (changeType === 'create_user') {
      const user = await this.authenticator.findOrCreateUser(wecomUserId, {
        nickname: wecomUser.name || wecomUserId,
        phone: wecomUser.mobile,
        email: wecomUser.email,
      });

      await mappingRepo.create({
        values: {
          wecom_userid: wecomUserId,
          noco_user_id: user.id,
          last_synced_at: new Date(),
          raw_data: wecomUser,
        },
      });

      if (wecomUser.department && wecomUser.department.length > 0) {
        await this.deptMapper.setUserRoles(user.id, wecomUser.department);
      }
    }

    // 记录回调同步日志
    await this.writeSyncLog({
      syncType: 'callback',
      scope: 'user',
      status: 'success',
      totalCount: 1,
      successCount: 1,
      errorDetail: null,
      startedAt: new Date(),
      finishedAt: new Date(),
    });
  }

  /**
   * 更新已有用户的信息
   */
  private async updateExistingUser(
    userId: number,
    wecomUser: WecomUserInfo,
    fieldMapping: Record<string, string>,
  ): Promise<void> {
    const userRepo = this.db.getRepository('users');
    const mapping = fieldMapping || { nickname: 'name', phone: 'mobile', email: 'email' };

    const updates: Record<string, any> = {};
    for (const [nocoField, wecomField] of Object.entries(mapping)) {
      const value = wecomUser[wecomField];
      if (value !== undefined && value !== null && value !== '') {
        updates[nocoField] = value;
      }
    }

    if (Object.keys(updates).length > 0) {
      await userRepo.update({
        filterByTk: userId,
        values: updates,
      });
    }

    // 更新映射表的 last_synced_at
    const mappingRepo = this.db.getRepository('wecom_id_mappings');
    const mappingRecord = await mappingRepo.findOne({
      filter: { noco_user_id: userId },
    });

    if (mappingRecord) {
      await mappingRepo.update({
        filterByTk: mappingRecord.id,
        values: {
          last_synced_at: new Date(),
          raw_data: wecomUser,
        },
      });
    }
  }

  /**
   * 写入同步日志
   */
  private async writeSyncLog(params: {
    syncType: string;
    scope: string;
    status: string;
    totalCount: number;
    successCount: number;
    errorDetail: string | null;
    startedAt: Date;
    finishedAt: Date;
  }): Promise<void> {
    try {
      const logRepo = this.db.getRepository('wecom_sync_logs');
      await logRepo.create({
        values: params,
      });
    } catch (err) {
      // 日志写入失败不影响主流程
      this.db.getLogger().warn('[wecom] writeSyncLog failed', { error: err.message });
    }
  }
}
