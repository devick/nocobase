/**
 * WecomSyncSource — 企业微信用户数据同步源
 *
 * 继承 plugin-user-data-sync 的 SyncSource 抽象类，
 * 实现 pull() 方法从企微通讯录拉取全量用户数据。
 */

import { Context } from '@nocobase/actions';
import { SyncSource, SyncSourceConfig } from '@nocobase/plugin-user-data-sync';
import { SyncSourceModel } from '@nocobase/plugin-user-data-sync/dist/server/models/sync-source';
import { WecomSDK, WecomUserInfo } from '../wecom-sdk';

export class WecomSyncSource extends SyncSource {
  private sdk: WecomSDK;

  constructor(config: SyncSourceConfig) {
    super(config);
    // 从 options 中读取企微配置
    const { corpid, secret, agentid } = this.options;
    this.sdk = new WecomSDK({
      corpid,
      secret,
      agentid,
      cache: config.ctx.cache,
    });
  }

  /**
   * 从企微通讯录拉取全量用户数据
   */
  async pull() {
    // 1. 获取所有部门列表
    const departments = await this.sdk.getDepartmentList();

    // 2. 遍历部门获取所有用户
    const userMap = new Map<string, WecomUserInfo>();
    for (const dept of departments) {
      try {
        const users = await this.sdk.getDepartmentUserList(dept.id);
        for (const user of users) {
          // 按 userid 去重
          if (!userMap.has(user.userid)) {
            userMap.set(user.userid, user);
          }
        }
      } catch (err) {
        // 某个部门获取失败不影响其他部门
        this.ctx.logger.warn(`[wecom] getDepartmentUserList failed for dept ${dept.id}`, {
          error: err.message,
        });
      }
    }

    // 3. 转换为 UserData 格式
    return Array.from(userMap.values()).map((user) => this.mapToUserData(user));
  }

  /**
   * 将企微用户信息映射为 UserData 格式
   */
  private mapToUserData(wecomUser: WecomUserInfo) {
    const fieldMapping = this.options.fieldMapping || {};
    const defaultMapping: Record<string, string> = {
      nickname: 'name',
      phone: 'mobile',
      email: 'email',
    };
    const mapping = Object.keys(fieldMapping).length > 0 ? fieldMapping : defaultMapping;

    const data: Record<string, any> = { meta: {} };
    for (const [nocoField, wecomField] of Object.entries(mapping)) {
      const value = wecomUser[wecomField];
      if (value !== undefined && value !== null && value !== '') {
        data[nocoField] = value;
      }
    }

    // 确保必填字段
    if (!data.nickname) {
      data.nickname = wecomUser.name || wecomUser.userid;
    }

    // 存储企微原始数据
    data.meta.wecom_userid = wecomUser.userid;
    data.meta.wecom_departments = wecomUser.department || [];
    data.meta.wecom_raw = wecomUser;

    return data;
  }
}
