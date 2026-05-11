/**
 * WecomCallbackService — 企业微信回调处理服务
 *
 * 处理企业微信通讯录变更回调，包括：
 * - 回调 URL 验证（GET）
 * - 事件接收与路由（POST）
 * - 签名验证与消息解密
 */

import { Database } from '@nocobase/database';
import { WecomSDK, CallbackMessage } from './wecom-sdk';
import { WecomSyncService } from './wecom-sync-service';
import { DepartmentMapper } from './department-mapper';
import { AuthModel } from '@nocobase/plugin-auth';

export class WecomCallbackService {
  private db: Database;
  private sdk: WecomSDK;
  private syncService: WecomSyncService;
  private deptMapper: DepartmentMapper;
  private authenticator: AuthModel;

  constructor(options: {
    db: Database;
    sdk: WecomSDK;
    syncService: WecomSyncService;
    authenticator: AuthModel;
  }) {
    this.db = options.db;
    this.sdk = options.sdk;
    this.syncService = options.syncService;
    this.authenticator = options.authenticator;
    this.deptMapper = new DepartmentMapper(options.db);
  }

  /**
   * 验证回调 URL
   * 企微配置回调时，会发送 GET 请求验证 URL 可达性
   */
  verifyURL(msgSignature: string, timestamp: string, nonce: string, echostr: string): string {
    return this.sdk.verifyCallbackURL(msgSignature, timestamp, nonce, echostr);
  }

  /**
   * 处理回调事件
   */
  async handleEvent(message: CallbackMessage): Promise<void> {
    const { Event, ChangeType } = message;

    this.db.getLogger().info('[wecom] received callback event', {
      event: Event,
      changeType: ChangeType,
    });

    try {
      // 通讯录变更事件
      if (Event === 'change_contact') {
        switch (ChangeType) {
          case 'create_user':
            await this.handleCreateUser(message);
            break;
          case 'update_user':
            await this.handleUpdateUser(message);
            break;
          case 'delete_user':
            await this.handleDeleteUser(message);
            break;
          case 'create_party':
            await this.handleCreateParty(message);
            break;
          case 'update_party':
            await this.handleUpdateParty(message);
            break;
          case 'delete_party':
            await this.handleDeleteParty(message);
            break;
          default:
            this.db.getLogger().warn('[wecom] unhandled change type', { changeType: ChangeType });
        }
      }
      // 其他事件类型可在此扩展
    } catch (err) {
      this.db.getLogger().error('[wecom] handleEvent failed', {
        error: err.message,
        event: Event,
        changeType: ChangeType,
      });
      throw err;
    }
  }

  /**
   * 处理新增成员事件
   */
  private async handleCreateUser(message: CallbackMessage): Promise<void> {
    const userId = message.UserID || message.userid;
    if (!userId) return;

    await this.syncService.syncUserByCallback(userId, 'create_user');
  }

  /**
   * 处理更新成员事件
   */
  private async handleUpdateUser(message: CallbackMessage): Promise<void> {
    const userId = message.UserID || message.userid;
    if (!userId) return;

    await this.syncService.syncUserByCallback(userId, 'update_user');
  }

  /**
   * 处理删除成员事件
   */
  private async handleDeleteUser(message: CallbackMessage): Promise<void> {
    const userId = message.UserID || message.userid;
    if (!userId) return;

    await this.syncService.syncUserByCallback(userId, 'delete_user');
  }

  /**
   * 处理新增部门事件
   */
  private async handleCreateParty(message: CallbackMessage): Promise<void> {
    const deptId = message.Id || message.id;
    const deptName = message.Name || message.name;
    const parentId = message.ParentId || message.parentid || 0;

    if (!deptId) return;

    try {
      // 从企微获取最新部门列表并同步
      const departments = await this.sdk.getDepartmentList();
      await this.deptMapper.syncDepartmentsToRoles(departments);
    } catch (err) {
      this.db.getLogger().error('[wecom] handleCreateParty failed', {
        error: err.message,
        deptId,
      });
    }
  }

  /**
   * 处理更新部门事件
   */
  private async handleUpdateParty(message: CallbackMessage): Promise<void> {
    const deptId = message.Id || message.id;

    if (!deptId) return;

    try {
      const departments = await this.sdk.getDepartmentList();
      await this.deptMapper.syncDepartmentsToRoles(departments);
    } catch (err) {
      this.db.getLogger().error('[wecom] handleUpdateParty failed', {
        error: err.message,
        deptId,
      });
    }
  }

  /**
   * 处理删除部门事件
   */
  private async handleDeleteParty(message: CallbackMessage): Promise<void> {
    const deptId = message.Id || message.id;

    if (!deptId) return;

    try {
      // 标记部门为已删除
      const deptRepo = this.db.getRepository('wecom_departments');
      const mapping = await deptRepo.findOne({
        filter: { wecom_dept_id: deptId },
      });

      if (mapping) {
        await deptRepo.destroy({
          filterByTk: mapping.id,
        });
      }
    } catch (err) {
      this.db.getLogger().error('[wecom] handleDeleteParty failed', {
        error: err.message,
        deptId,
      });
    }
  }
}
