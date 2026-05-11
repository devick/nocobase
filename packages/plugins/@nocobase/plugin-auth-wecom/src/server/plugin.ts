/**
 * PluginAuthWecomServer — 企业微信认证与用户同步插件（服务端入口）
 *
 * 核心职责：
 * 1. 注册 WecomAuth 认证类型到 AuthManager
 * 2. 定义数据库 Collections
 * 3. 注册回调/同步 API Actions
 * 4. 配置 ACL 权限
 * 5. 可选：接入 user-data-sync 同步框架
 */

import { Cache } from '@nocobase/cache';
import { InstallOptions, Plugin } from '@nocobase/server';
import { tval } from '@nocobase/utils';
import { AUTH_TYPE_WECOM, namespace } from '../constants';
import { WecomAuth } from './wecom-auth';
import { callback } from './actions/wecom-callback';
import { sync } from './actions/wecom-sync';
import wecomIdMappings from './collections/wecom-id-mappings';
import wecomDepartments from './collections/wecom-departments';
import wecomSyncLogs from './collections/wecom-sync-logs';

export class PluginAuthWecomServer extends Plugin {
  private syncTimer: NodeJS.Timeout | null = null;

  afterAdd() {}

  async beforeLoad() {}

  async load() {
    // 1. 注册 WecomAuth 认证类型
    this.app.authManager.registerTypes(AUTH_TYPE_WECOM, {
      auth: WecomAuth,
      title: tval('WeCom', { ns: namespace }),
      getPublicOptions: (options) => {
        // 仅返回 public 配置，敏感字段不暴露
        return options?.public || {};
      },
    });

    // 2. 定义数据库 Collections
    this.db.collection(wecomIdMappings);
    this.db.collection(wecomDepartments);
    this.db.collection(wecomSyncLogs);

    // 3. 注册 API Actions
    this.app.resourceManager.define({
      name: 'wecom',
      actions: {
        callback,
        sync,
      },
    });

    // 4. ACL 配置
    // 回调接口需要公开访问（企微服务器调用，无 NocoBase token）
    this.app.acl.allow('wecom', 'callback', 'public');
    // 同步接口需要登录后访问
    this.app.acl.allow('wecom', 'sync', 'loggedIn');

    // 认证相关 ACL
    this.app.acl.allow('auth', ['signIn', 'signUp']);

    // 5. 注册插件设置片段
    this.app.acl.registerSnippet({
      name: `pm.${this.name}`,
      actions: [`wecom:*`, `authenticators:*`],
    });

    // 6. 可选：接入 user-data-sync 同步框架
    const syncPlugin = this.app.getPlugin('user-data-sync');
    if (syncPlugin) {
      const { WecomSyncSource } = await import('./wecom-sync-source');
      syncPlugin.syncSourceManager.registerSource('wecom', WecomSyncSource);
      this.app.logger.info('[wecom] registered as user-data-sync source');
    }

    // 7. 定时同步（如果配置了自动同步）
    this.app.on('afterStart', async () => {
      await this.setupAutoSync();
    });
  }

  /**
   * 设置自动同步定时任务
   */
  private async setupAutoSync() {
    // 清除之前的定时器
    if (this.syncTimer) {
      clearInterval(this.syncTimer);
      this.syncTimer = null;
    }

    // 查找已启用的企微认证器
    try {
      const authRepo = this.db.getRepository('authenticators');
      const authenticators = await authRepo.find({
        filter: { authType: AUTH_TYPE_WECOM, enabled: true },
      });

      if (!authenticators || authenticators.length === 0) {
        return;
      }

      // 取第一个认证器的同步间隔配置
      const authenticator = authenticators[0];
      const options = authenticator.options || {};
      const publicOptions = options.public || {};

      if (!publicOptions.autoSync) {
        return;
      }

      const interval = (publicOptions.syncInterval || 3600) * 1000; // 默认1小时

      this.syncTimer = setInterval(async () => {
        try {
          const { WecomSDK } = await import('./wecom-sdk');
          const { WecomSyncService } = await import('./wecom-sync-service');
          const { AuthModel } = await import('@nocobase/plugin-auth');

          const cache = await this.app.cacheManager.createCache({
            name: 'wecom-sync',
            prefix: 'wecom-sync',
          });

          const sdk = new WecomSDK({
            corpid: publicOptions.corpid,
            secret: options.secret || publicOptions.secret,
            agentid: publicOptions.agentid,
            cache,
          });

          const syncService = new WecomSyncService({
            db: this.db,
            cache,
            sdk,
            authenticator: authenticator as any,
          });

          const result = await syncService.fullSync();
          this.app.logger.info('[wecom] auto sync completed', {
            totalUsers: result.totalUsers,
            createdUsers: result.createdUsers,
            updatedUsers: result.updatedUsers,
            errors: result.errors.length,
          });
        } catch (err) {
          this.app.logger.error('[wecom] auto sync failed', { error: err.message });
        }
      }, interval);

      this.app.logger.info('[wecom] auto sync enabled', { interval: `${interval / 1000}s` });
    } catch (err) {
      this.app.logger.warn('[wecom] setupAutoSync failed', { error: err.message });
    }
  }

  async install(options?: InstallOptions) {
    // 创建默认的企微认证器
    const authRepo = this.db.getRepository('authenticators');
    const exist = await authRepo.findOne({ filter: { name: 'wecom' } });

    if (!exist) {
      await authRepo.create({
        values: {
          name: 'wecom',
          authType: AUTH_TYPE_WECOM,
          description: 'Sign in with WeCom (Enterprise WeChat)',
          enabled: true,
          options: {
            public: {
              corpid: '',
              agentid: '',
              allowSignUp: true,
              autoSync: false,
              syncInterval: 3600,
            },
            secret: '',
            callback: {
              token: '',
              encodingAesKey: '',
            },
            fieldMapping: {
              nickname: 'name',
              phone: 'mobile',
              email: 'email',
            },
          },
        },
      });
    }
  }

  async afterEnable() {}

  async afterDisable() {
    // 停止定时同步
    if (this.syncTimer) {
      clearInterval(this.syncTimer);
      this.syncTimer = null;
    }
  }

  async beforeRemove() {}

  async afterRemove() {}
}

export default PluginAuthWecomServer;
