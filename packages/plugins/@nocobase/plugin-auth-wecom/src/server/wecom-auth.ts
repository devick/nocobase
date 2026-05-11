/**
 * WecomAuth — 企业微信认证类
 *
 * 继承 BaseAuth，实现 validate() 方法处理：
 * 1. 扫码登录（外部浏览器 OAuth2）
 * 2. H5 免登（企微内置浏览器 jsapi）
 *
 * 两种场景都通过 code 换取企微用户身份，
 * 然后通过 AuthModel.findOrCreateUser() 关联/创建 NocoBase 用户。
 */

import { AuthConfig, BaseAuth } from '@nocobase/auth';
import { Model } from '@nocobase/database';
import { AuthModel } from '@nocobase/plugin-auth';
import { WecomSDK, WecomUserInfo } from './wecom-sdk';
import { namespace } from '../constants';

export class WecomAuth extends BaseAuth {
  constructor(config: AuthConfig) {
    const { ctx } = config;
    super({
      ...config,
      userCollection: ctx.db.getCollection('users'),
    });
  }

  /**
   * 核心认证方法 — 验证企微用户身份并返回 NocoBase 用户
   */
  async validate(): Promise<Model> {
    const ctx = this.ctx;
    const { code } = ctx.action.params.values || {};

    if (!code) {
      ctx.throw(400, ctx.t('Missing authorization code', { ns: namespace }));
    }

    // 1. 获取认证器配置
    const options = this.authenticator.options || {};
    const { corpid, secret, agentid } = options.public || {};
    const configuredSecret = options.secret || secret;

    if (!corpid || !configuredSecret) {
      ctx.throw(500, ctx.t('WeCom is not configured properly', { ns: namespace }));
    }

    // 2. 创建 WecomSDK 实例
    const sdk = new WecomSDK({
      corpid,
      secret: configuredSecret,
      agentid,
      cache: ctx.cache,
    });

    // 3. 通过 code 换取企微用户身份
    let wecomUserId: string;
    let wecomUser: WecomUserInfo;

    try {
      const identity = await sdk.getUserIdByCode(code);
      wecomUserId = identity.UserId;

      if (!wecomUserId) {
        // H5 免登场景可能返回 user_ticket 而非 UserId
        if (identity.user_ticket) {
          const detail = await sdk.getUserDetailByTicket(identity.user_ticket);
          wecomUserId = detail.userid;
        } else {
          ctx.throw(401, ctx.t('Failed to get WeCom user identity', { ns: namespace }));
        }
      }
    } catch (err) {
      ctx.logger.error('[wecom] getUserIdByCode failed', { error: err.message, code });
      ctx.throw(401, ctx.t('WeCom authentication failed', { ns: namespace }));
    }

    // 4. 获取企微用户详细信息
    try {
      wecomUser = await sdk.getUserInfo(wecomUserId);
    } catch (err) {
      ctx.logger.error('[wecom] getUserInfo failed', { error: err.message, wecomUserId });
      ctx.throw(401, ctx.t('Failed to get WeCom user info', { ns: namespace }));
    }

    // 5. 通过 uuid 在 authenticator 中查找已关联用户
    const authenticator = this.authenticator as AuthModel;
    let user = await authenticator.findUser(wecomUserId);

    if (user) {
      // 已关联 → 更新用户信息（可选）
      await this.updateUserInfo(user, wecomUser, options);
      return user;
    }

    // 6. 未关联 → 检查是否允许自动注册
    if (!options.public?.allowSignUp) {
      ctx.throw(403, ctx.t('Auto sign-up is not allowed, please contact administrator', { ns: namespace }));
    }

    // 7. 通过字段映射创建用户并关联
    const userValues = this.mapWecomUserToNocoBase(wecomUser, options.fieldMapping);
    user = await authenticator.findOrCreateUser(wecomUserId, userValues);

    return user;
  }

  /**
   * 将企微用户信息映射为 NocoBase 用户字段
   */
  private mapWecomUserToNocoBase(
    wecomUser: WecomUserInfo,
    fieldMapping?: Record<string, string>,
  ): Record<string, any> {
    // 默认映射：企微字段 → NocoBase 字段
    const defaultMapping: Record<string, string> = {
      nickname: 'name',
      phone: 'mobile',
      email: 'email',
    };

    const mapping = fieldMapping || defaultMapping;

    const values: Record<string, any> = {};
    for (const [nocoField, wecomField] of Object.entries(mapping)) {
      const value = wecomUser[wecomField];
      if (value !== undefined && value !== null && value !== '') {
        values[nocoField] = value;
      }
    }

    // 确保 nickname 有值（必填字段）
    if (!values.nickname) {
      values.nickname = wecomUser.name || wecomUser.userid;
    }

    return values;
  }

  /**
   * 更新已关联用户的信息
   */
  private async updateUserInfo(
    user: Model,
    wecomUser: WecomUserInfo,
    options: any,
  ): Promise<void> {
    try {
      const userValues = this.mapWecomUserToNocoBase(wecomUser, options.fieldMapping);
      // 仅更新非空字段
      const updates: Record<string, any> = {};
      for (const [key, value] of Object.entries(userValues)) {
        if (value && user[key] !== value) {
          updates[key] = value;
        }
      }

      if (Object.keys(updates).length > 0) {
        await this.userRepository.update({
          filterByTk: user.id,
          values: updates,
        });
      }
    } catch (err) {
      // 更新失败不影响登录
      this.ctx.logger.warn('[wecom] updateUserInfo failed', {
        error: err.message,
        userId: user.id,
      });
    }
  }
}
